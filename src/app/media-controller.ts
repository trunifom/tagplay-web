import { cacheKeyFor } from '../adapters/opfs-cache';
import type { OpfsCache } from '../adapters/opfs-cache';
import {
  pickMediaDirectory,
  readFile,
  resolveDirectory,
  resolveFileHandle,
  scanDirectory,
} from '../adapters/fsa-adapter';
import type { DirectoryHandleLike, DirectoryPicker, FileHandleLike } from '../adapters/fsa-adapter';
import type { PlayerTrack, PositionReport, RepeatMode } from '../adapters/media-player';
import { playbackOptionsOf, resolveShuffle } from '../domain/actions/playback-options';
import type { ActionExecutorRegistry, ExecutionContext } from '../domain/actions/registry';
import type {
  LocalAudioAction,
  LocalFolderPlaylistAction,
  LocalVideoAction,
} from '../domain/actions/tag-action';
import type { PlaybackState, TagMapping } from '../domain/backup/types';
import type { EffectiveConfig } from '../domain/config/types';
import { mapDomError } from '../domain/error-mapper';
import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import { mimeTypeFor, sortByName } from '../domain/media/library';
import { pickCoverFileName } from '../domain/covers/cover';
import { baseName } from '../domain/media/path';
import { ensureAccess, queryAccess } from '../domain/media/permission';
import type { AccessState } from '../domain/media/permission';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { MediaHandleRow } from '../storage/db';

/** Live settings of the media feature (pwa.media.*). */
export type MediaSettings = EffectiveConfig['pwa']['media'];

/** What the controller needs from the player (satisfied by MediaPlayer). */
export interface PlayerPort {
  playQueue(
    tracks: readonly PlayerTrack[],
    startIndex?: number,
    startPositionMs?: number,
    shuffle?: boolean,
    repeatMode?: RepeatMode | null,
  ): Promise<Result<void>>;
  togglePause(): Promise<Result<void>>;
  pause(): Promise<Result<void>>;
  stop(): void;
  next(): Promise<Result<void>>;
  isActive(): boolean;
}

export interface MediaControllerDeps {
  roots: {
    add(input: {
      label: string;
      kind: 'directory' | 'file';
      handle: unknown;
    }): Promise<Result<MediaHandleRow>>;
    list(): Promise<Result<MediaHandleRow[]>>;
    remove(id: string): Promise<Result<boolean>>;
  };
  mappings: {
    getByTagKey(tagKey: string): Promise<Result<TagMapping | null>>;
    savePlaybackState(id: string, state: PlaybackState | null): Promise<Result<TagMapping>>;
    saveFolderResume(
      id: string,
      trackIndex: number,
      positionMs: number,
    ): Promise<Result<TagMapping>>;
  };
  /** Creates the player and wires its resume reports to the controller (avoids a construction cycle). */
  createPlayer(hooks: { onPosition: (report: PositionReport) => void }): PlayerPort;
  picker: DirectoryPicker | undefined;
  cache: Pick<OpfsCache, 'get' | 'put'>;
  getSettings: () => MediaSettings;
  now: () => Date;
  /** [0, 1) random source for shuffle; injectable for deterministic tests. */
  random: () => number;
  /** Diagnostic hook for non-fatal problems (cache and resume-saving failures). */
  onIssue?: (issue: TagPlayError) => void;
}

/** A remembered media folder together with the current permission state (for the UI). */
export interface RootInfo {
  id: string;
  label: string;
  access: AccessState;
}

/** A media file or folder the user can link to a tag (assign dialog). */
export interface MediaChoice {
  rootId: string;
  rootLabel: string;
  /** Folders that contain at least one audio file (`''` is the media folder itself). */
  folders: string[];
  files: Array<{ relativePath: string; name: string; kind: 'audio' | 'video' }>;
  /** The scan stopped at `pwa.media.folderScanMaxFiles`: the list is incomplete. */
  truncated: boolean;
}

/** What the player is currently playing, so position reports can be stored in the right place. */
type Current =
  | { type: 'file'; mapping: TagMapping | null }
  | { type: 'folder'; mapping: TagMapping | null; trackCount: number }
  | null;

/** A resolved, readable file plus where it came from. */
interface OpenedFile {
  file: File;
  rootId: string;
}

/** `sortMode: "default"` in an action means "use pwa.media.defaultSortMode". */
const DEFAULT_SORT_MODE = 'default';

/**
 * Orchestrates local media playback: remembered media folders (File System Access, read-only), resolving
 * `relativePath`s against them, the optional OPFS cache, the player and resume positions.
 *
 * It exposes the executors for the `local_audio`, `local_video` and `local_folder_playlist` actions
 * (`registerExecutors`). Every executor re-checks the read permission right before reading, because
 * permissions can be revoked at any time, and returns typed errors instead of throwing.
 */
export class MediaController {
  private readonly deps: MediaControllerDeps;
  private readonly player: PlayerPort;
  private current: Current = null;

  constructor(deps: MediaControllerDeps) {
    this.deps = deps;
    this.player = deps.createPlayer({ onPosition: (report) => void this.savePosition(report) });
  }

  // --- media folders -------------------------------------------------------------------------------

  isPickerSupported(): boolean {
    return this.deps.picker !== undefined;
  }

  /** Lets the user choose a folder (read-only) and remembers it. Resolves to `null` when cancelled. */
  async addRoot(): Promise<Result<MediaHandleRow | null>> {
    const picked = await pickMediaDirectory(this.deps.picker);
    if (!picked.ok) return picked;
    if (picked.value === null) return ok(null); // dialog closed: nothing to remember
    return this.deps.roots.add({
      label: picked.value.name,
      kind: 'directory',
      handle: picked.value,
    });
  }

  /** The remembered folders (newest first) with their current permission state. */
  async listRoots(): Promise<Result<RootInfo[]>> {
    const rows = await this.deps.roots.list();
    if (!rows.ok) return rows;
    const infos: RootInfo[] = [];
    for (const row of [...rows.value].reverse()) {
      const access = await queryAccess(row.handle as DirectoryHandleLike);
      infos.push({ id: row.id, label: row.label, access: access.ok ? access.value : 'denied' });
    }
    return ok(infos);
  }

  removeRoot(id: string): Promise<Result<boolean>> {
    return this.deps.roots.remove(id);
  }

  /** "Renew access": must be called from a click (the browser only prompts inside a user gesture). */
  async renewAccess(id: string): Promise<Result<void>> {
    const rows = await this.deps.roots.list();
    if (!rows.ok) return rows;
    const row = rows.value.find((candidate) => candidate.id === id);
    if (row === undefined)
      return err(createError('ERR_MEDIA_FILE_NOT_FOUND', 'unknown media folder'));
    return ensureAccess(row.handle as DirectoryHandleLike, { requestIfNeeded: true });
  }

  // --- browsing (assign dialog) --------------------------------------------------------------------

  /**
   * Lists the playable files and folders of every remembered media folder. Must be called from a click
   * (a folder may need its permission renewed). Folders that cannot be read are skipped; only when none
   * can be read the first (most actionable) error is returned. Without any media folder the list is simply
   * empty (the assign dialog then explains how to add one) - it is not a "file not found" error.
   */
  async browse(): Promise<Result<MediaChoice[]>> {
    const rows = await this.deps.roots.list();
    if (!rows.ok) return rows;
    if (rows.value.length === 0) return ok([]);
    const settings = this.deps.getSettings();
    const choices: MediaChoice[] = [];
    let firstError: TagPlayError | null = null;
    for (const row of [...rows.value].reverse()) {
      const root = row.handle as DirectoryHandleLike;
      const access = await ensureAccess(root, { requestIfNeeded: true });
      const scanned = access.ok ? await scanDirectory(root, '', settings) : access;
      if (!scanned.ok) {
        firstError ??= scanned.error;
        continue;
      }
      const folders = new Set<string>();
      for (const entry of scanned.value.entries) {
        if (entry.kind !== 'audio') continue;
        folders.add(entry.relativePath.slice(0, Math.max(0, entry.relativePath.lastIndexOf('/'))));
      }
      choices.push({
        rootId: row.id,
        rootLabel: row.label,
        folders: [...folders].sort(),
        files: scanned.value.entries.map((entry) => ({
          relativePath: entry.relativePath,
          name: entry.name,
          kind: entry.kind,
        })),
        truncated: scanned.value.truncated,
      });
    }
    if (choices.length === 0 && firstError !== null) return err(firstError);
    return ok(choices);
  }

  /** Builds the TagAction for one file (reads the size and type from the file itself). */
  async fileAction(
    relativePath: string,
    kind: 'audio' | 'video',
  ): Promise<Result<LocalAudioAction | LocalVideoAction>> {
    const opened = await this.openFile(relativePath);
    if (!opened.ok) return opened;
    const { file } = opened.value;
    const mimeType = mimeTypeFor(file.name, file.type, kind);
    const base = {
      relativePath,
      fileName: file.name,
      fileSizeBytes: file.size,
      mimeType,
      resumePlayback: true,
    };
    return ok(
      kind === 'audio'
        ? { type: 'local_audio', ...base }
        : { type: 'local_video', ...base, preferredPiP: false },
    );
  }

  /** Builds the TagAction for a folder playlist (the folder must contain audio files). */
  folderAction(relativeFolderPath: string): LocalFolderPlaylistAction {
    return {
      type: 'local_folder_playlist',
      relativeFolderPath,
      sortMode: DEFAULT_SORT_MODE,
      shuffle: false,
      resumeTrackIndex: 0,
      resumePositionMs: 0,
    };
  }

  /**
   * Looks for a cover image next to the media ("cover.jpg", "folder.png", ...) in a folder of the remembered
   * media folders. Best effort and silent for the user: no permission prompt (folders without permission are
   * skipped), unreadable folders are skipped, and unexpected failures only go to the diagnostic hook.
   */
  async findCover(relativeFolderPath: string): Promise<File | null> {
    const rows = await this.deps.roots.list();
    if (!rows.ok) {
      this.deps.onIssue?.(rows.error);
      return null;
    }
    for (const row of [...rows.value].reverse()) {
      const root = row.handle as DirectoryHandleLike;
      const access = await queryAccess(root);
      if (!access.ok || access.value !== 'granted') continue;
      const directory = await resolveDirectory(root, relativeFolderPath);
      if (!directory.ok) continue;
      try {
        const files = new Map<string, FileHandleLike>();
        for await (const entry of directory.value.values()) {
          if (entry.kind === 'file') files.set(entry.name, entry);
        }
        const name = pickCoverFileName([...files.keys()]);
        const handle = name === null ? undefined : files.get(name);
        if (handle === undefined) continue;
        const file = await readFile(handle);
        if (file.ok) return file.value;
        this.deps.onIssue?.(file.error);
      } catch (error) {
        this.deps.onIssue?.(mapDomError(error, 'media'));
      }
    }
    return null;
  }

  // --- playback ------------------------------------------------------------------------------------

  /** Registers the three local-media executors. Returns the first registration error, if any. */
  registerExecutors(registry: ActionExecutorRegistry): Result<void> {
    const results = [
      registry.register('local_audio', (action, context) => this.playFile(action, context)),
      registry.register('local_video', (action, context) => this.playFile(action, context)),
      registry.register('local_folder_playlist', (action, context) =>
        this.playFolder(action, context),
      ),
    ];
    const failed = results.find((result) => !result.ok);
    return failed ?? ok(undefined);
  }

  /** True while something is loaded and not finished; the scan pipeline uses it to decide start vs. toggle. */
  isActive(): boolean {
    return this.player.isActive();
  }

  togglePause(): Promise<Result<void>> {
    return this.player.togglePause();
  }

  pause(): Promise<Result<void>> {
    return this.player.pause();
  }

  /** Stops the playback (repeated scan with the per-tag mode "stop"); the position is reported for resume. */
  stop(): Promise<Result<void>> {
    this.player.stop();
    return Promise.resolve(ok(undefined));
  }

  /** Skips to the next track (repeated scan with the per-tag mode "next"). */
  next(): Promise<Result<void>> {
    return this.player.next();
  }

  /** Plays one audio or video file, resuming at the stored position when the action asks for it. */
  async playFile(
    action: LocalAudioAction | LocalVideoAction,
    context: ExecutionContext,
  ): Promise<Result<void>> {
    const opened = await this.openFile(action.relativePath);
    if (!opened.ok) return opened;

    const mapping = await this.findMapping(context.tagKey);
    // A fresh start (same tag scanned again with "start over") ignores the saved position.
    const startMs =
      action.resumePlayback && context.fresh !== true
        ? (mapping?.playbackState?.lastPositionMs ?? 0)
        : 0;
    const track: PlayerTrack = {
      title: action.fileName,
      subtitle: baseName(
        action.relativePath.slice(0, Math.max(0, action.relativePath.lastIndexOf('/'))),
      ),
      kind: action.type === 'local_video' ? 'video' : 'audio',
      loadFile: () => Promise.resolve(ok(opened.value.file)),
    };
    const repeat = playbackOptionsOf(action)?.repeat ?? null;
    return this.startQueue({ type: 'file', mapping }, [track], 0, startMs, false, repeat);
  }

  /** Plays all audio files of a folder in order (or shuffled) and continues where the listener stopped. */
  async playFolder(
    action: LocalFolderPlaylistAction,
    context: ExecutionContext,
  ): Promise<Result<void>> {
    const settings = this.deps.getSettings();
    const found = await this.findFolder(action.relativeFolderPath);
    if (!found.ok) return found;
    const { root, rootId } = found.value;

    const scanned = await scanDirectory(root, action.relativeFolderPath, settings);
    if (!scanned.ok) return scanned;
    const audio = scanned.value.entries.filter((entry) => entry.kind === 'audio');
    if (audio.length === 0) {
      return err(createError('ERR_MEDIA_FILE_NOT_FOUND', 'no playable audio files in the folder'));
    }

    const sortMode =
      action.sortMode === DEFAULT_SORT_MODE ? settings.defaultSortMode : action.sortMode;
    const ordered = sortByName(audio, sortMode);
    const folderName = baseName(action.relativeFolderPath) || root.name;
    const tracks: PlayerTrack[] = ordered.map((entry) => ({
      title: entry.name,
      subtitle: folderName,
      kind: 'audio',
      loadFile: async () => {
        const read = await readFile(entry.handle);
        return read.ok ? ok(await this.cached(rootId, entry.relativePath, read.value)) : read;
      },
    }));

    // Random order (the tag's own flag or the setting) is different every time, so a stored index/position
    // would point at a random track: a shuffled queue starts at a random track and is not resumed.
    const shuffle = resolveShuffle(action, settings.shuffle);
    // A fresh start ("start over") begins at the first track, a shuffled one at a random track.
    const fresh = context.fresh === true;
    const startIndex = shuffle
      ? Math.min(Math.floor(this.deps.random() * tracks.length), tracks.length - 1)
      : fresh
        ? 0
        : Math.min(Math.max(action.resumeTrackIndex, 0), tracks.length - 1);
    const startMs = shuffle || fresh ? 0 : action.resumePositionMs;

    const next: Current = {
      type: 'folder',
      mapping: await this.findMapping(context.tagKey),
      trackCount: tracks.length,
    };
    const repeat = playbackOptionsOf(action)?.repeat ?? null;
    return this.startQueue(next, tracks, startIndex, startMs, shuffle, repeat);
  }

  // --- internals -----------------------------------------------------------------------------------

  /**
   * Starts a queue and only then switches `current` to its mapping. playQueue() first reports the position of
   * the track that is being replaced; that report must still be stored on the OLD mapping. (savePosition reads
   * `current` synchronously, so the order of these two statements is what makes the attribution correct.)
   */
  private startQueue(
    next: Current,
    tracks: readonly PlayerTrack[],
    startIndex: number,
    startMs: number,
    shuffle = false,
    repeat: RepeatMode | null = null,
  ): Promise<Result<void>> {
    const started = this.player.playQueue(tracks, startIndex, startMs, shuffle, repeat);
    this.current = next;
    return started;
  }

  private async findMapping(tagKey: string): Promise<TagMapping | null> {
    const found = await this.deps.mappings.getByTagKey(tagKey);
    if (!found.ok) {
      this.deps.onIssue?.(found.error);
      return null;
    }
    return found.value;
  }

  /** Walks the remembered folders (newest first) and returns the first one that contains `relativePath`. */
  private async openFile(relativePath: string): Promise<Result<OpenedFile>> {
    const rows = await this.deps.roots.list();
    if (!rows.ok) return rows;
    if (rows.value.length === 0) {
      return err(createError('ERR_MEDIA_FILE_NOT_FOUND', 'no media folder has been chosen yet'));
    }
    let blocked: TagPlayError | null = null;
    for (const row of [...rows.value].reverse()) {
      const root = row.handle as DirectoryHandleLike;
      const access = await ensureAccess(root, { requestIfNeeded: true });
      if (!access.ok) {
        blocked ??= access.error;
        continue;
      }
      const handle = await resolveFileHandle(root, relativePath);
      if (!handle.ok) continue;
      const file = await readFile(handle.value);
      if (file.ok)
        return ok({ file: await this.cached(row.id, relativePath, file.value), rootId: row.id });
    }
    // Prefer the more actionable message: access problems can be fixed by the user, a missing file cannot.
    return err(
      blocked ?? createError('ERR_MEDIA_FILE_NOT_FOUND', 'file not found in any media folder'),
    );
  }

  private async findFolder(
    relativeFolderPath: string,
  ): Promise<Result<{ root: DirectoryHandleLike; rootId: string }>> {
    const rows = await this.deps.roots.list();
    if (!rows.ok) return rows;
    if (rows.value.length === 0) {
      return err(createError('ERR_MEDIA_FILE_NOT_FOUND', 'no media folder has been chosen yet'));
    }
    let blocked: TagPlayError | null = null;
    for (const row of [...rows.value].reverse()) {
      const root = row.handle as DirectoryHandleLike;
      const access = await ensureAccess(root, { requestIfNeeded: true });
      if (!access.ok) {
        blocked ??= access.error;
        continue;
      }
      if ((await resolveDirectory(root, relativeFolderPath)).ok)
        return ok({ root, rootId: row.id });
    }
    return err(
      blocked ?? createError('ERR_MEDIA_FILE_NOT_FOUND', 'folder not found in any media folder'),
    );
  }

  /** Returns the OPFS copy when possible; the cache is best effort and never blocks playback. */
  private async cached(rootId: string, relativePath: string, file: File): Promise<File> {
    const key = cacheKeyFor(rootId, relativePath, file.size, file.lastModified);
    const hit = await this.deps.cache.get(key);
    if (!hit.ok) {
      this.deps.onIssue?.(hit.error);
      return file;
    }
    // An entry whose size differs from the source is a leftover of a failed write: treat it as a miss.
    if (hit.value !== null && hit.value.size === file.size) return hit.value;
    const stored = await this.deps.cache.put(key, file);
    if (!stored.ok) {
      this.deps.onIssue?.(stored.error);
      return file;
    }
    return stored.value ?? file;
  }

  /** Stores resume positions reported by the player. Failures never interrupt playback. */
  private async savePosition(report: PositionReport): Promise<void> {
    const current = this.current;
    const mapping = current?.mapping;
    if (current === null || mapping === null || mapping === undefined) return;

    let saved: Result<TagMapping> | null = null;
    if (current.type === 'file') {
      saved = await this.deps.mappings.savePlaybackState(mapping.id, {
        lastPositionMs: report.finished ? 0 : report.positionMs,
        lastPlayedAt: this.deps.now().toISOString(),
      });
    } else if (report.shuffled !== true) {
      // A finished track resumes at the start of the next one; after the last track the album starts over.
      const nextIndex = report.trackIndex + 1 < current.trackCount ? report.trackIndex + 1 : 0;
      saved = report.finished
        ? await this.deps.mappings.saveFolderResume(mapping.id, nextIndex, 0)
        : await this.deps.mappings.saveFolderResume(
            mapping.id,
            report.trackIndex,
            report.positionMs,
          );
    }
    if (saved !== null && !saved.ok) this.deps.onIssue?.(saved.error);
  }
}
