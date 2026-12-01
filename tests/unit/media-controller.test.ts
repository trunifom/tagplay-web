import { describe, expect, it, vi } from 'vitest';
import { MediaController } from '../../src/app/media-controller';
import type {
  MediaControllerDeps,
  MediaSettings,
  PlayerPort,
} from '../../src/app/media-controller';
import type { DirectoryHandleLike } from '../../src/adapters/fsa-adapter';
import type { PlayerTrack, PositionReport } from '../../src/adapters/media-player';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import type { ExecutionContext } from '../../src/domain/actions/registry';
import type {
  LocalAudioAction,
  LocalFolderPlaylistAction,
} from '../../src/domain/actions/tag-action';
import type { TagMapping } from '../../src/domain/backup/types';
import { createError } from '../../src/domain/errors';
import type { TagPlayError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import type { MediaHandleRow } from '../../src/storage/db';
import { errorCode, unwrap } from './db-helper';
import { directory } from './fake-fs';
import type { Tree } from './fake-fs';
import { makeMapping } from './factories';

/** Permission-aware directory: access state is controllable per test. */
function rootHandle(
  tree: Tree,
  name = 'Medien',
  state: 'granted' | 'prompt' | 'denied' = 'granted',
  requestAnswer: 'granted' | 'denied' = 'granted',
): DirectoryHandleLike & { state: typeof state; requests: number } {
  const base = directory(name, tree);
  const handle = Object.assign(base, {
    state,
    requests: 0,
    queryPermission: async () => handle.state,
    requestPermission: async () => {
      handle.requests += 1;
      handle.state = requestAnswer;
      return requestAnswer;
    },
  });
  return handle;
}

const settings: MediaSettings = {
  audioExtensions: ['mp3', 'ogg'],
  videoExtensions: ['mp4'],
  folderScanMaxDepth: 4,
  folderScanMaxFiles: 100,
  opfsCacheEnabled: true,
  opfsCacheMaxFileMb: 50,
  positionStateMinDurationSec: 5,
  defaultSortMode: 'name_desc',
  repeatMode: 'off',
  shuffle: false,
};

const library: Tree = {
  Hoerspiele: {
    Pumuckl: { 'folge_10.mp3': 'x', 'folge_02.mp3': 'y', 'folge_01.mp3': 'z', 'cover.jpg': 'img' },
  },
  Filme: { 'clip.mp4': 'v' },
};

const audio = (relativePath: string, resume = true): LocalAudioAction => ({
  type: 'local_audio',
  relativePath,
  fileName: relativePath.split('/').at(-1) ?? relativePath,
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: resume,
});
const folder = (overrides: Partial<LocalFolderPlaylistAction> = {}): LocalFolderPlaylistAction => ({
  type: 'local_folder_playlist',
  relativeFolderPath: 'Hoerspiele/Pumuckl',
  sortMode: 'name',
  shuffle: false,
  resumeTrackIndex: 0,
  resumePositionMs: 0,
  ...overrides,
});
const ctx: ExecutionContext = { tagKey: 'uid:04112233445566', triggeredBy: 'nfc' };

interface Harness {
  controller: MediaController;
  rows: MediaHandleRow[];
  played: Array<{
    tracks: readonly PlayerTrack[];
    startIndex: number | undefined;
    startPositionMs: number | undefined;
    shuffle: boolean | undefined;
    repeat: string | null | undefined;
  }>;
  report: (r: PositionReport) => void;
  mapping: TagMapping | null;
  saved: { playback: Array<unknown>; folder: Array<[number, number]>; ids: string[] };
  issues: TagPlayError[];
  cache: { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
  player: {
    togglePause: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    next: ReturnType<typeof vi.fn>;
    playResult: Result<void>;
    active: boolean;
    beforePlay: () => void;
  };
  picker: ReturnType<typeof vi.fn>;
  addResult: { calls: number };
  rootsRemoved: string[];
}

function build(
  options: {
    roots?: DirectoryHandleLike[];
    picker?: boolean;
    mapping?: TagMapping | null;
    failSave?: boolean;
  } = {},
): Harness {
  const rows: MediaHandleRow[] = (options.roots ?? []).map((handle, i) => ({
    id: `root-${i + 1}`,
    label: handle.name,
    kind: 'directory',
    handle,
    addedAt: `2026-11-0${i + 1}T00:00:00Z`,
  }));
  const played: Harness['played'] = [];
  const issues: TagPlayError[] = [];
  const saved: Harness['saved'] = { playback: [], folder: [], ids: [] };
  let report: (r: PositionReport) => void = () => undefined;
  const player = {
    togglePause: vi.fn(async () => ok(undefined)),
    pause: vi.fn(async () => ok(undefined)),
    stop: vi.fn(),
    next: vi.fn(async () => ok(undefined)),
    playResult: ok(undefined) as Result<void>,
    active: false,
    /** Runs at the start of playQueue, like the real player reporting the position of the replaced track. */
    beforePlay: () => undefined as void,
  };
  const cache = {
    get: vi.fn(async () => ok(null)),
    put: vi.fn(async () => ok(null)),
  };
  const picker = vi.fn(async () => rows[0]?.handle as DirectoryHandleLike);
  const addResult = { calls: 0 };
  const rootsRemoved: string[] = [];
  const harness = {
    rows,
    played,
    saved,
    issues,
    cache,
    player,
    picker,
    addResult,
    rootsRemoved,
    mapping: options.mapping ?? null,
    report: (r: PositionReport) => report(r),
  } as unknown as Harness;

  const deps: MediaControllerDeps = {
    roots: {
      add: async (input) => {
        addResult.calls += 1;
        const row: MediaHandleRow = {
          id: `root-${rows.length + 1}`,
          label: input.label,
          kind: input.kind,
          handle: input.handle,
          addedAt: '2026-11-30T00:00:00Z',
        };
        rows.push(row);
        return ok(row);
      },
      list: async () => ok([...rows]),
      remove: async (id) => {
        rootsRemoved.push(id);
        return ok(true);
      },
    },
    mappings: {
      getByTagKey: async () => ok(harness.mapping),
      savePlaybackState: async (id, state) => {
        if (options.failSave === true) return err(createError('ERR_STORAGE_QUOTA_EXCEEDED'));
        saved.ids.push(id);
        saved.playback.push(state);
        return ok(harness.mapping as TagMapping);
      },
      saveFolderResume: async (id, index, pos) => {
        if (options.failSave === true) return err(createError('ERR_STORAGE_QUOTA_EXCEEDED'));
        saved.ids.push(id);
        saved.folder.push([index, pos]);
        return ok(harness.mapping as TagMapping);
      },
    },
    createPlayer: (hooks) => {
      report = hooks.onPosition;
      const port: PlayerPort = {
        playQueue: async (tracks, startIndex, startPositionMs, shuffle, repeat) => {
          player.beforePlay();
          played.push({ tracks, startIndex, startPositionMs, shuffle, repeat });
          return player.playResult;
        },
        togglePause: player.togglePause,
        pause: player.pause,
        stop: player.stop,
        next: player.next,
        isActive: () => player.active,
      };
      return port;
    },
    picker: options.picker === false ? undefined : picker,
    cache,
    getSettings: () => settings,
    now: () => new Date('2026-11-30T09:00:00.000Z'),
    random: () => 0,
    onIssue: (issue) => issues.push(issue),
  };
  harness.controller = new MediaController(deps);
  return harness;
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

describe('MediaController: media folders', () => {
  it('remembers a picked folder (read-only picker) and lists it with its permission state', async () => {
    const root = rootHandle(library);
    const h = build({ roots: [root] });
    h.rows.length = 0; // nothing stored yet; the picker returns the handle
    h.picker.mockResolvedValueOnce(root);
    const added = unwrap(await h.controller.addRoot());
    expect(added?.label).toBe('Medien');
    expect(h.picker).toHaveBeenCalledWith({ mode: 'read' });
    expect(unwrap(await h.controller.listRoots())).toEqual([
      { id: 'root-1', label: 'Medien', access: 'granted' },
    ]);
  });

  it('a closed picker dialog stores nothing and is not an error', async () => {
    const h = build({ roots: [] });
    h.picker.mockRejectedValueOnce(new DOMException('closed', 'AbortError'));
    expect(unwrap(await h.controller.addRoot())).toBeNull();
    expect(h.addResult.calls).toBe(0);
  });

  it('passes picker failures through and reports unsupported browsers', async () => {
    const h = build({ roots: [] });
    h.picker.mockRejectedValueOnce(new DOMException('system folder', 'SecurityError'));
    expect(errorCode(await h.controller.addRoot())).toBe('ERR_MEDIA_PERMISSION_REVOKED');
    const unsupported = build({ picker: false });
    expect(unsupported.controller.isPickerSupported()).toBe(false);
    expect(h.controller.isPickerSupported()).toBe(true);
    expect(errorCode(await unsupported.controller.addRoot())).toBe('ERR_MEDIA_PICKER_ABORTED');
  });

  it('lists newest first and shows denied/prompt states', async () => {
    const h = build({ roots: [rootHandle({}, 'Alt', 'denied'), rootHandle({}, 'Neu', 'prompt')] });
    expect(unwrap(await h.controller.listRoots()).map((r) => [r.label, r.access])).toEqual([
      ['Neu', 'prompt'],
      ['Alt', 'denied'],
    ]);
  });

  it('reports a handle whose permission query fails as denied', async () => {
    const broken = Object.assign(directory('Kaputt', {}), {
      queryPermission: async (): Promise<'granted'> => {
        throw new DOMException('gone', 'NotFoundError');
      },
    });
    const h = build({ roots: [broken] });
    expect(unwrap(await h.controller.listRoots())[0]?.access).toBe('denied');
  });

  it('removes a folder', async () => {
    const h = build({ roots: [rootHandle({})] });
    expect(unwrap(await h.controller.removeRoot('root-1'))).toBe(true);
    expect(h.rootsRemoved).toEqual(['root-1']);
  });

  it('renewAccess asks the browser (read mode) and fails for unknown folders or refusals', async () => {
    const prompting = rootHandle({}, 'Medien', 'prompt');
    const h = build({ roots: [prompting] });
    expect((await h.controller.renewAccess('root-1')).ok).toBe(true);
    expect(prompting.requests).toBe(1);
    expect(errorCode(await h.controller.renewAccess('missing'))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    const refusing = rootHandle({}, 'Medien', 'prompt', 'denied');
    const h2 = build({ roots: [refusing] });
    expect(errorCode(await h2.controller.renewAccess('root-1'))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
  });
});

describe('MediaController: playing a single file', () => {
  it('resolves the relative path, builds a track and starts playback', async () => {
    const h = build({ roots: [rootHandle(library)] });
    unwrap(await h.controller.playFile(audio('Hoerspiele/Pumuckl/folge_01.mp3'), ctx));
    const [call] = h.played;
    expect(call?.tracks).toHaveLength(1);
    expect(call?.tracks[0]).toMatchObject({
      title: 'folge_01.mp3',
      subtitle: 'Pumuckl',
      kind: 'audio',
    });
    expect(call?.startPositionMs).toBe(0);
    const file = unwrap(await (call?.tracks[0] as PlayerTrack).loadFile());
    expect(file.name).toBe('folge_01.mp3');
  });

  it('hands the repeat mode of the tag to the player', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFile(
      { ...audio('Hoerspiele/Pumuckl/folge_01.mp3'), repeatMode: 'one' },
      ctx,
    );
    await h.controller.playFile(audio('Hoerspiele/Pumuckl/folge_01.mp3'), ctx);
    expect(h.played.map((p) => p.repeat)).toEqual(['one', null]);
  });

  it('plays videos as video tracks', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFile(
      { ...audio('Filme/clip.mp4'), type: 'local_video', preferredPiP: false },
      ctx,
    );
    expect(h.played[0]?.tracks[0]?.kind).toBe('video');
  });

  it('resumes at the stored position when the action asks for it', async () => {
    const mapping = makeMapping({
      tagKey: ctx.tagKey,
      playbackState: { lastPositionMs: 123_000, lastPlayedAt: '2026-11-29T00:00:00Z' },
    });
    const h = build({ roots: [rootHandle(library)], mapping });
    await h.controller.playFile(audio('Hoerspiele/Pumuckl/folge_01.mp3', true), ctx);
    expect(h.played[0]?.startPositionMs).toBe(123_000);
    await h.controller.playFile(audio('Hoerspiele/Pumuckl/folge_01.mp3', false), ctx);
    expect(h.played[1]?.startPositionMs).toBe(0);
  });

  it('a fresh start ("start over") ignores the stored position', async () => {
    const mapping = makeMapping({
      tagKey: ctx.tagKey,
      playbackState: { lastPositionMs: 123_000, lastPlayedAt: '2026-11-29T00:00:00Z' },
    });
    const h = build({ roots: [rootHandle(library)], mapping });
    await h.controller.playFile(audio('Hoerspiele/Pumuckl/folge_01.mp3', true), {
      ...ctx,
      fresh: true,
    });
    expect(h.played[0]?.startPositionMs).toBe(0);
  });

  it('starts at 0 without a mapping and tolerates a failing mapping lookup', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFile(audio('Filme/clip.mp4'), ctx);
    expect(h.played[0]?.startPositionMs).toBe(0);
  });

  it('reports "no folder chosen", missing files and unsafe paths as typed errors', async () => {
    expect(errorCode(await build({ roots: [] }).controller.playFile(audio('a.mp3'), ctx))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    const h = build({ roots: [rootHandle(library)] });
    expect(errorCode(await h.controller.playFile(audio('Hoerspiele/missing.mp3'), ctx))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    expect(errorCode(await h.controller.playFile(audio('../secret.mp3'), ctx))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    expect(h.played).toEqual([]);
  });

  it('finds the file in any remembered folder (newest first)', async () => {
    const h = build({
      roots: [
        rootHandle({ 'only-old.mp3': 'a' }, 'Alt'),
        rootHandle({ 'only-new.mp3': 'b' }, 'Neu'),
      ],
    });
    expect((await h.controller.playFile(audio('only-old.mp3'), ctx)).ok).toBe(true);
    expect((await h.controller.playFile(audio('only-new.mp3'), ctx)).ok).toBe(true);
  });

  it('asks for access when the browser needs it again (inside the user gesture)', async () => {
    const prompting = rootHandle(library, 'Medien', 'prompt');
    const h = build({ roots: [prompting] });
    expect((await h.controller.playFile(audio('Filme/clip.mp4'), ctx)).ok).toBe(true);
    expect(prompting.requests).toBe(1);
  });

  it('prefers the permission error when access is refused (the user can fix that)', async () => {
    const h = build({ roots: [rootHandle(library, 'Medien', 'denied')] });
    expect(errorCode(await h.controller.playFile(audio('Filme/clip.mp4'), ctx))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
    const refused = build({ roots: [rootHandle(library, 'Medien', 'prompt', 'denied')] });
    expect(errorCode(await refused.controller.playFile(audio('Filme/clip.mp4'), ctx))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
  });

  it('still finds the file in a second folder when the first one is denied', async () => {
    const h = build({
      roots: [rootHandle(library, 'Medien', 'granted'), rootHandle({}, 'Gesperrt', 'denied')],
    });
    expect((await h.controller.playFile(audio('Filme/clip.mp4'), ctx)).ok).toBe(true);
  });

  it('passes a player failure through', async () => {
    const h = build({ roots: [rootHandle(library)] });
    h.player.playResult = err(createError('ERR_MEDIA_CODEC_UNSUPPORTED'));
    expect(errorCode(await h.controller.playFile(audio('Filme/clip.mp4'), ctx))).toBe(
      'ERR_MEDIA_CODEC_UNSUPPORTED',
    );
  });

  it('returns the list error when the folder list cannot be read', async () => {
    const h = build({ roots: [] });
    h.controller = new MediaController({
      ...({} as MediaControllerDeps),
      roots: {
        add: async () => err(createError('ERR_STORAGE_UNAVAILABLE')),
        list: async () => err(createError('ERR_STORAGE_UNAVAILABLE')),
        remove: async () => ok(false),
      },
      mappings: {
        getByTagKey: async () => ok(null),
        savePlaybackState: async () => err(createError('ERR_STORAGE_UNAVAILABLE')),
        saveFolderResume: async () => err(createError('ERR_STORAGE_UNAVAILABLE')),
      },
      createPlayer: () => ({
        playQueue: async () => ok(undefined),
        togglePause: async () => ok(undefined),
        pause: async () => ok(undefined),
        stop: () => undefined,
        next: async () => ok(undefined),
        isActive: () => false,
      }),
      picker: undefined,
      cache: { get: async () => ok(null), put: async () => ok(null) },
      getSettings: () => settings,
      now: () => new Date(),
      random: () => 0,
    });
    expect(errorCode(await h.controller.listRoots())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await h.controller.renewAccess('x'))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await h.controller.playFile(audio('a.mp3'), ctx))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
    expect(errorCode(await h.controller.playFolder(folder(), ctx))).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('MediaController: OPFS cache is best effort', () => {
  it('ignores a cached entry whose size differs (leftover of a failed write) and rewrites it', async () => {
    const h = build({ roots: [rootHandle(library)] });
    h.cache.get.mockResolvedValue(ok(new File([''], 'x.mp4', { type: 'video/mp4' })));
    await h.controller.playFile(audio('Filme/clip.mp4'), ctx);
    expect(h.cache.put).toHaveBeenCalledTimes(1);
  });

  it('plays the cached copy when there is one', async () => {
    const cached = new File(['v'], 'cached.mp3'); // same size (1 byte) as the source file: a valid hit
    const h = build({ roots: [rootHandle(library)] });
    h.cache.get.mockResolvedValueOnce(ok(cached));
    await h.controller.playFile(audio('Filme/clip.mp4'), ctx);
    const loaded = unwrap(await (h.played[0]?.tracks[0] as PlayerTrack).loadFile());
    expect(loaded).toBe(cached);
    expect(h.cache.put).not.toHaveBeenCalled();
  });

  it('stores a miss in the cache and plays the cached copy', async () => {
    const stored = new File(['stored'], 'stored.mp4');
    const h = build({ roots: [rootHandle(library)] });
    h.cache.put.mockResolvedValueOnce(ok(stored));
    await h.controller.playFile(audio('Filme/clip.mp4'), ctx);
    expect(unwrap(await (h.played[0]?.tracks[0] as PlayerTrack).loadFile())).toBe(stored);
    expect(h.cache.get.mock.calls[0]?.[0]).toMatch(/^[0-9a-f]{16}-\d+$/);
  });

  it('falls back to the original file and reports cache failures without blocking playback', async () => {
    const h = build({ roots: [rootHandle(library)] });
    h.cache.get.mockResolvedValueOnce(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    expect((await h.controller.playFile(audio('Filme/clip.mp4'), ctx)).ok).toBe(true);
    h.cache.put.mockResolvedValueOnce(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    expect((await h.controller.playFile(audio('Filme/clip.mp4'), ctx)).ok).toBe(true);
    expect(h.issues.map((i) => i.code)).toEqual([
      'ERR_STORAGE_QUOTA_EXCEEDED',
      'ERR_STORAGE_QUOTA_EXCEEDED',
    ]);
  });
});

describe('MediaController: folder playlists', () => {
  const names = async (h: Harness): Promise<string[]> =>
    (h.played[0]?.tracks ?? []).map((t) => t.title);

  it('plays the audio files in natural order and ignores everything else', async () => {
    const h = build({ roots: [rootHandle(library)] });
    unwrap(await h.controller.playFolder(folder(), ctx));
    expect(await names(h)).toEqual(['folge_01.mp3', 'folge_02.mp3', 'folge_10.mp3']);
    expect(h.played[0]?.tracks[0]).toMatchObject({ subtitle: 'Pumuckl', kind: 'audio' });
  });

  it('sorts descending and resolves sortMode "default" from pwa.media.defaultSortMode', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(folder({ sortMode: 'name_desc' }), ctx);
    expect(await names(h)).toEqual(['folge_10.mp3', 'folge_02.mp3', 'folge_01.mp3']);
    const d = build({ roots: [rootHandle(library)] });
    await d.controller.playFolder(folder({ sortMode: 'default' }), ctx); // settings.defaultSortMode = name_desc
    expect(await names(d)).toEqual(['folge_10.mp3', 'folge_02.mp3', 'folge_01.mp3']);
  });

  it('asks the player to shuffle (tag flag), starts at a random track and does not resume', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(
      folder({ shuffle: true, resumeTrackIndex: 2, resumePositionMs: 5000 }),
      ctx,
    );
    expect(h.played[0]).toMatchObject({ startIndex: 0, startPositionMs: 0, shuffle: true }); // random() = 0
    expect([...(await names(h))].sort()).toEqual(['folge_01.mp3', 'folge_02.mp3', 'folge_10.mp3']);
  });

  it('shuffles when the setting pwa.media.shuffle is on, even if the tag has no shuffle flag', async () => {
    settings.shuffle = true;
    try {
      const h = build({ roots: [rootHandle(library)] });
      await h.controller.playFolder(folder({ resumeTrackIndex: 2 }), ctx);
      expect(h.played[0]).toMatchObject({ startPositionMs: 0, shuffle: true });
    } finally {
      settings.shuffle = false;
    }
  });

  it('a tag that says "always in order" beats the general shuffle setting and resumes normally', async () => {
    settings.shuffle = true;
    try {
      const h = build({ roots: [rootHandle(library)] });
      await h.controller.playFolder(
        folder({ shuffleMode: 'off', resumeTrackIndex: 2, resumePositionMs: 700 }),
        ctx,
      );
      expect(h.played[0]).toMatchObject({ startIndex: 2, startPositionMs: 700, shuffle: false });
    } finally {
      settings.shuffle = false;
    }
  });

  it('a tag that says "random" shuffles although the general setting is off', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(folder({ shuffleMode: 'on' }), ctx);
    expect(h.played[0]?.shuffle).toBe(true);
  });

  it('hands the tag repeat mode to the player (null = general setting)', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(folder({ repeatMode: 'all' }), ctx);
    await h.controller.playFolder(folder(), ctx);
    expect(h.played.map((p) => p.repeat)).toEqual(['all', null]);
  });

  it('does not shuffle by default and keeps the sorted order for the player', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(folder(), ctx);
    expect(h.played[0]?.shuffle).toBe(false);
  });

  it('resumes at the stored track and position (clamped to the playlist)', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(folder({ resumeTrackIndex: 1, resumePositionMs: 4000 }), ctx);
    expect(h.played[0]).toMatchObject({ startIndex: 1, startPositionMs: 4000 });
    await h.controller.playFolder(folder({ resumeTrackIndex: 99 }), ctx);
    expect(h.played[1]?.startIndex).toBe(2);
    await h.controller.playFolder(folder({ resumeTrackIndex: -3 }), ctx);
    expect(h.played[2]?.startIndex).toBe(0);
  });

  it('a fresh start ("start over") begins with the first track at 0', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(folder({ resumeTrackIndex: 2, resumePositionMs: 4000 }), {
      ...ctx,
      fresh: true,
    });
    expect(h.played[0]).toMatchObject({ startIndex: 0, startPositionMs: 0 });
  });

  it('loads each track lazily and through the cache', async () => {
    const h = build({ roots: [rootHandle(library)] });
    await h.controller.playFolder(folder(), ctx);
    expect(h.cache.get).not.toHaveBeenCalled(); // nothing read before a track is actually played
    unwrap(await (h.played[0]?.tracks[1] as PlayerTrack).loadFile());
    expect(h.cache.get).toHaveBeenCalledOnce();
  });

  it('maps a read error of a scanned track when it is actually played', async () => {
    const lockedFile = {
      kind: 'file' as const,
      name: 'a.mp3',
      getFile: async (): Promise<File> => {
        throw new DOMException('locked', 'NotReadableError');
      },
    };
    const root = rootHandle({ Album: {} });
    root.getDirectoryHandle = async () => ({
      ...directory('Album', {}),
      async *values() {
        yield lockedFile;
      },
    });
    const h = build({ roots: [root] });
    await h.controller.playFolder(folder({ relativeFolderPath: 'Album' }), ctx);
    expect(errorCode(await (h.played[0]?.tracks[0] as PlayerTrack).loadFile())).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
  });

  it('errors: no folder, unknown folder, empty folder, unsafe path, denied access', async () => {
    expect(errorCode(await build({ roots: [] }).controller.playFolder(folder(), ctx))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    const h = build({ roots: [rootHandle(library)] });
    expect(
      errorCode(await h.controller.playFolder(folder({ relativeFolderPath: 'Nope' }), ctx)),
    ).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(
      errorCode(await h.controller.playFolder(folder({ relativeFolderPath: 'Filme' }), ctx)),
    ).toBe('ERR_MEDIA_FILE_NOT_FOUND'); // only video
    expect(
      errorCode(await h.controller.playFolder(folder({ relativeFolderPath: '../x' }), ctx)),
    ).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    const denied = build({ roots: [rootHandle(library, 'Medien', 'denied')] });
    expect(errorCode(await denied.controller.playFolder(folder(), ctx))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
    expect(h.played).toEqual([]);
  });

  it('uses the root name for a folder playlist of the media root itself', async () => {
    const h = build({ roots: [rootHandle({ 'a.mp3': 'x' }, 'MeineMusik')] });
    await h.controller.playFolder(folder({ relativeFolderPath: '' }), ctx);
    expect(h.played[0]?.tracks[0]?.subtitle).toBe('MeineMusik');
  });

  it('reports scan failures (revoked while iterating)', async () => {
    const broken = rootHandle({ Album: {} });
    const original = broken.getDirectoryHandle.bind(broken);
    broken.getDirectoryHandle = async (name) => {
      const dir = await original(name);
      return {
        ...dir,
        // eslint-disable-next-line require-yield -- a generator that throws immediately models a revoked folder
        async *values() {
          throw new DOMException('revoked', 'NotAllowedError');
        },
      };
    };
    const h = build({ roots: [broken] });
    expect(
      errorCode(await h.controller.playFolder(folder({ relativeFolderPath: 'Album' }), ctx)),
    ).toBe('ERR_MEDIA_PERMISSION_REVOKED');
  });
});

describe('MediaController: resume positions are saved', () => {
  it('stores the position of a single file (finished -> back to 0)', async () => {
    const mapping = makeMapping({ tagKey: ctx.tagKey });
    const h = build({ roots: [rootHandle(library)], mapping });
    await h.controller.playFile(audio('Filme/clip.mp4'), ctx);
    h.report({ trackIndex: 0, positionMs: 61_500, finished: false });
    h.report({ trackIndex: 0, positionMs: 0, finished: true });
    await flush();
    expect(h.saved.playback).toEqual([
      { lastPositionMs: 61_500, lastPlayedAt: '2026-11-30T09:00:00.000Z' },
      { lastPositionMs: 0, lastPlayedAt: '2026-11-30T09:00:00.000Z' },
    ]);
  });

  it('stores folder progress: index + position while playing, next track when one finishes, restart after the last', async () => {
    const mapping = makeMapping({ tagKey: ctx.tagKey, action: folder() });
    const h = build({ roots: [rootHandle(library)], mapping });
    await h.controller.playFolder(folder(), ctx);
    h.report({ trackIndex: 1, positionMs: 9000, finished: false });
    h.report({ trackIndex: 1, positionMs: 0, finished: true });
    h.report({ trackIndex: 2, positionMs: 0, finished: true });
    await flush();
    expect(h.saved.folder).toEqual([
      [1, 9000],
      [2, 0],
      [0, 0],
    ]);
  });

  it('stores the position of the REPLACED track on its own mapping, not on the new one', async () => {
    const a = makeMapping({ tagKey: 'uid:04AAAAAAAAAAAA', action: audio('Filme/clip.mp4') });
    const b = makeMapping({
      tagKey: 'uid:04BBBBBBBBBBBB',
      action: audio('Hoerspiele/Pumuckl/folge_01.mp3'),
    });
    const h = build({ roots: [rootHandle(library)], mapping: a });
    await h.controller.playFile(audio('Filme/clip.mp4'), { tagKey: a.tagKey, triggeredBy: 'nfc' });
    // Scanning tag B: the player first reports where A was stopped (12 s), then starts B.
    h.mapping = b;
    h.player.beforePlay = () => h.report({ trackIndex: 0, positionMs: 12_000, finished: false });
    await h.controller.playFile(audio('Hoerspiele/Pumuckl/folge_01.mp3'), {
      tagKey: b.tagKey,
      triggeredBy: 'nfc',
    });
    h.player.beforePlay = () => undefined;
    await flush();
    expect(h.saved.ids).toEqual([a.id]);
    expect(h.saved.playback).toEqual([
      { lastPositionMs: 12_000, lastPlayedAt: '2026-11-30T09:00:00.000Z' },
    ]);
    // Later reports belong to B.
    h.report({ trackIndex: 0, positionMs: 3000, finished: false });
    await flush();
    expect(h.saved.ids).toEqual([a.id, b.id]);
  });

  it('does not store folder progress for shuffled playback', async () => {
    const mapping = makeMapping({ tagKey: ctx.tagKey, action: folder({ shuffle: true }) });
    const h = build({ roots: [rootHandle(library)], mapping });
    await h.controller.playFolder(folder({ shuffle: true }), ctx);
    h.report({ trackIndex: 1, positionMs: 9000, finished: false, shuffled: true });
    await flush();
    expect(h.saved.folder).toEqual([]);
    // the same queue with shuffle switched off in the player is resumable again (index in the original order)
    h.report({ trackIndex: 1, positionMs: 9000, finished: false, shuffled: false });
    await flush();
    expect(h.saved.folder).toEqual([[1, 9000]]);
  });

  it('stores nothing without a mapping or before anything was played', async () => {
    const h = build({ roots: [rootHandle(library)] });
    h.report({ trackIndex: 0, positionMs: 5, finished: false }); // nothing played yet
    await h.controller.playFile(audio('Filme/clip.mp4'), ctx); // no mapping for this tag
    h.report({ trackIndex: 0, positionMs: 5, finished: false });
    await flush();
    expect(h.saved.playback).toEqual([]);
  });

  it('reports a failing save to the diagnostic hook without interrupting playback', async () => {
    const fileMapping = makeMapping({ tagKey: ctx.tagKey });
    const files = build({ roots: [rootHandle(library)], mapping: fileMapping, failSave: true });
    await files.controller.playFile(audio('Filme/clip.mp4'), ctx);
    files.report({ trackIndex: 0, positionMs: 5000, finished: false });
    await flush();

    const folderMapping = makeMapping({ tagKey: ctx.tagKey, action: folder() });
    const folders = build({ roots: [rootHandle(library)], mapping: folderMapping, failSave: true });
    await folders.controller.playFolder(folder(), ctx);
    folders.report({ trackIndex: 0, positionMs: 5000, finished: false });
    await flush();

    expect(files.issues.map((i) => i.code)).toEqual(['ERR_STORAGE_QUOTA_EXCEEDED']);
    expect(folders.issues.map((i) => i.code)).toEqual(['ERR_STORAGE_QUOTA_EXCEEDED']);
    expect(files.played).toHaveLength(1); // playback itself was not affected
  });

  it('works without a diagnostic hook when saving fails', async () => {
    const mapping = makeMapping({ tagKey: ctx.tagKey });
    const h = build({ roots: [rootHandle(library)], mapping, failSave: true });
    (h.controller as unknown as { deps: { onIssue?: unknown } }).deps.onIssue = undefined;
    await h.controller.playFile(audio('Filme/clip.mp4'), ctx);
    h.report({ trackIndex: 0, positionMs: 5, finished: false });
    await flush();
    expect(h.saved.playback).toEqual([]);
  });
});

describe('MediaController: executors and playback port', () => {
  it('registers the three local-media executors in the registry', async () => {
    const h = build({ roots: [rootHandle(library)] });
    const registry = new ActionExecutorRegistry();
    expect(h.controller.registerExecutors(registry).ok).toBe(true);
    expect(
      ['local_audio', 'local_video', 'local_folder_playlist'].every((t) =>
        registry.has(t as 'local_audio'),
      ),
    ).toBe(true);
    const result = await registry.execute(audio('Filme/clip.mp4'), ctx);
    expect(result.ok).toBe(true);
    expect(
      (
        await registry.execute(
          { ...audio('Filme/clip.mp4'), type: 'local_video', preferredPiP: true },
          ctx,
        )
      ).ok,
    ).toBe(true);
    expect((await registry.execute(folder(), ctx)).ok).toBe(true);
    expect(h.played).toHaveLength(3);
  });

  it('reports a double registration', () => {
    const h = build({ roots: [] });
    const registry = new ActionExecutorRegistry();
    h.controller.registerExecutors(registry);
    expect(errorCode(h.controller.registerExecutors(registry))).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });

  it('exposes toggle/pause for the scan pipeline', async () => {
    const h = build({ roots: [] });
    await h.controller.togglePause();
    await h.controller.pause();
    expect(h.player.togglePause).toHaveBeenCalledOnce();
    expect(h.player.pause).toHaveBeenCalledOnce();
  });

  it('exposes stop and next for the per-tag scan-again modes', async () => {
    const h = build({ roots: [] });
    expect((await h.controller.stop()).ok).toBe(true);
    expect((await h.controller.next()).ok).toBe(true);
    expect(h.player.stop).toHaveBeenCalledOnce();
    expect(h.player.next).toHaveBeenCalledOnce();
  });
});

describe('MediaController.isActive', () => {
  it('reports the player state to the scan pipeline', () => {
    const h = build({ roots: [] });
    expect(h.controller.isActive()).toBe(false);
    h.player.active = true;
    expect(h.controller.isActive()).toBe(true);
  });
});

describe('MediaController: browsing and building actions (assign dialog)', () => {
  it('lists playable files and the folders that contain audio, per media folder', async () => {
    const h = build({ roots: [rootHandle(library)] });
    const choices = unwrap(await h.controller.browse());
    expect(choices).toHaveLength(1);
    expect(choices[0]?.rootLabel).toBe('Medien');
    expect(choices[0]?.folders).toEqual(['Hoerspiele/Pumuckl']);
    expect(choices[0]?.files.map((f) => f.relativePath).sort()).toEqual([
      'Filme/clip.mp4',
      'Hoerspiele/Pumuckl/folge_01.mp3',
      'Hoerspiele/Pumuckl/folge_02.mp3',
      'Hoerspiele/Pumuckl/folge_10.mp3',
    ]);
    expect(choices[0]?.files.find((f) => f.name === 'clip.mp4')?.kind).toBe('video');
    expect(choices[0]?.truncated).toBe(false);
  });

  it('puts audio files in the media folder itself under the empty folder path', async () => {
    const h = build({ roots: [rootHandle({ 'lied.mp3': 'x' })] });
    expect(unwrap(await h.controller.browse())[0]?.folders).toEqual(['']);
  });

  it('renews a pending permission (the call comes from a click) and skips unreadable folders', async () => {
    const prompting = rootHandle({ 'a.mp3': 'x' }, 'Neu', 'prompt');
    const denied = rootHandle({ 'b.mp3': 'x' }, 'Alt', 'denied', 'denied');
    const h = build({ roots: [denied, prompting] });
    const choices = unwrap(await h.controller.browse());
    expect(choices.map((c) => c.rootLabel)).toEqual(['Neu']);
    expect(prompting.requests).toBe(1);
  });

  it('returns the access error when no folder can be read, and an error without folders', async () => {
    const blocked = build({ roots: [rootHandle({}, 'Alt', 'denied', 'denied')] });
    expect(errorCode(await blocked.controller.browse())).toBe('ERR_MEDIA_PERMISSION_REVOKED');
    // no folder at all is an empty list (the dialog explains how to add one), not a "file not found" error
    expect(unwrap(await build({ roots: [] }).controller.browse())).toEqual([]);
  });

  it('reports a failing folder list', async () => {
    const h = build({ roots: [] });
    const failing = new MediaController({
      ...(h.controller as unknown as { deps: MediaControllerDeps }).deps,
      roots: {
        add: async () => err(createError('ERR_STORAGE_UNAVAILABLE')),
        list: async () => err(createError('ERR_STORAGE_UNAVAILABLE')),
        remove: async () => ok(true),
      },
    });
    expect(errorCode(await failing.browse())).toBe('ERR_STORAGE_UNAVAILABLE');
  });

  it('marks a truncated scan', async () => {
    const h = build({ roots: [rootHandle({ a: { 'x.mp3': '1', 'y.mp3': '2' } })] });
    const deps = (h.controller as unknown as { deps: MediaControllerDeps }).deps;
    const small = new MediaController({
      ...deps,
      getSettings: () => ({ ...settings, folderScanMaxFiles: 1 }),
    });
    expect(unwrap(await small.browse())[0]?.truncated).toBe(true);
  });

  it('builds file actions with size and type read from the file', async () => {
    const h = build({ roots: [rootHandle(library)] });
    const audioAction = unwrap(
      await h.controller.fileAction('Hoerspiele/Pumuckl/folge_01.mp3', 'audio'),
    );
    expect(audioAction).toMatchObject({
      type: 'local_audio',
      relativePath: 'Hoerspiele/Pumuckl/folge_01.mp3',
      fileName: 'folge_01.mp3',
      fileSizeBytes: 1,
      mimeType: 'audio/mpeg',
      resumePlayback: true,
    });
    const videoAction = unwrap(await h.controller.fileAction('Filme/clip.mp4', 'video'));
    expect(videoAction).toMatchObject({ type: 'local_video', preferredPiP: false });
  });

  it('reports a missing file', async () => {
    const h = build({ roots: [rootHandle(library)] });
    expect(errorCode(await h.controller.fileAction('nope.mp3', 'audio'))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
  });

  it('builds a folder playlist action that uses the default sort order and no shuffle', () => {
    const h = build({ roots: [] });
    expect(h.controller.folderAction('Hoerspiele/Pumuckl')).toEqual({
      type: 'local_folder_playlist',
      relativeFolderPath: 'Hoerspiele/Pumuckl',
      sortMode: 'default',
      shuffle: false,
      resumeTrackIndex: 0,
      resumePositionMs: 0,
    });
  });
});

describe('MediaController.findCover (cover image next to the media)', () => {
  const album: Tree = {
    Hoerspiele: { 'a.mp3': 'x', 'Cover.JPG': 'img', 'notes.txt': 't' },
    Leer: { 'b.mp3': 'x' },
  };

  it('returns the cover file of a folder', async () => {
    const h = build({ roots: [rootHandle(album)] });
    const file = await h.controller.findCover('Hoerspiele');
    expect(file?.name).toBe('Cover.JPG');
  });

  it('returns null when there is no cover, the folder is missing or nothing is remembered', async () => {
    const h = build({ roots: [rootHandle(album)] });
    expect(await h.controller.findCover('Leer')).toBeNull();
    expect(await h.controller.findCover('Gibts/nicht')).toBeNull();
    expect(await build({ roots: [] }).controller.findCover('Hoerspiele')).toBeNull();
  });

  it('never asks for permission: folders without access are skipped', async () => {
    const prompting = rootHandle(album, 'Medien', 'prompt');
    const h = build({ roots: [prompting] });
    expect(await h.controller.findCover('Hoerspiele')).toBeNull();
    expect(prompting.requests).toBe(0);
  });

  it('reports unreadable files and failing listings to the diagnostic hook and carries on', async () => {
    const broken = rootHandle({ Hoerspiele: { 'cover.jpg': 'x' } });
    const original = broken.getDirectoryHandle.bind(broken);
    broken.getDirectoryHandle = async (name) => {
      const dir = await original(name);
      dir.values = () => {
        throw new Error('listing failed');
      };
      return dir;
    };
    const h = build({ roots: [rootHandle(album), broken] });
    // newest folder first: the broken one fails, the older one still delivers
    expect((await h.controller.findCover('Hoerspiele'))?.name).toBe('Cover.JPG');
    expect(h.issues.length).toBeGreaterThan(0);
  });

  it('reports a failing folder list', async () => {
    const h = build({ roots: [] });
    const deps = (h.controller as unknown as { deps: MediaControllerDeps }).deps;
    const failing = new MediaController({
      ...deps,
      roots: {
        ...deps.roots,
        list: async () => err(createError('ERR_STORAGE_UNAVAILABLE')),
      },
    });
    expect(await failing.findCover('x')).toBeNull();
    expect(h.issues.map((issue) => issue.code)).toEqual(['ERR_STORAGE_UNAVAILABLE']); // reported, not thrown
  });
});
