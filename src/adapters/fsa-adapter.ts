import { mapDomError } from '../domain/error-mapper';
import { createError } from '../domain/errors';
import { classifyFile } from '../domain/media/library';
import type { MediaKind, MediaTypeSettings } from '../domain/media/library';
import { joinRelativePath, splitRelativePath } from '../domain/media/path';
import type { PermissionHandle } from '../domain/media/permission';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** The part of a FileSystemFileHandle that is used. */
export interface FileHandleLike {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File>;
}

/** The part of a FileSystemDirectoryHandle that is used. Note: `resolve()` is intentionally absent. */
export interface DirectoryHandleLike extends PermissionHandle {
  readonly kind: 'directory';
  readonly name: string;
  values(): AsyncIterable<FileHandleLike | DirectoryHandleLike>;
  getDirectoryHandle(name: string): Promise<DirectoryHandleLike>;
  getFileHandle(name: string): Promise<FileHandleLike>;
}

/** `window.showDirectoryPicker` (Chromium). Only ever called with `mode: 'read'`. */
export type DirectoryPicker = (options: { mode: 'read' }) => Promise<DirectoryHandleLike>;

/** A media file found while scanning a folder. */
export interface MediaFileEntry {
  /** Path relative to the media root, built segment by segment (`parent + "/" + name`). */
  relativePath: string;
  name: string;
  kind: MediaKind;
  handle: FileHandleLike;
}

/** Live settings (pwa.media.*). */
export interface ScanSettings extends MediaTypeSettings {
  folderScanMaxDepth: number;
  folderScanMaxFiles: number;
}

export interface ScanResult {
  entries: MediaFileEntry[];
  /** True when the scan stopped at `folderScanMaxFiles`; the list is incomplete then. */
  truncated: boolean;
}

/**
 * Lets the user choose a media folder with read-only access (Least Privilege: TagPlay never writes media).
 * - Closing the dialog (AbortError) is a normal outcome and resolves to `null`, not to an error.
 * - A browser without the picker yields an error so the UI can hide the button.
 */
export async function pickMediaDirectory(
  picker: DirectoryPicker | undefined,
): Promise<Result<DirectoryHandleLike | null>> {
  if (picker === undefined) {
    return err(createError('ERR_MEDIA_PICKER_ABORTED', 'showDirectoryPicker is not available'));
  }
  try {
    return ok(await picker({ mode: 'read' }));
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      (error as { name?: unknown }).name === 'AbortError'
    ) {
      return ok(null);
    }
    return err(mapDomError(error, 'media'));
  }
}

/** Walks from `root` to the directory at `relativePath` ("" = the root itself). */
export async function resolveDirectory(
  root: DirectoryHandleLike,
  relativePath: string,
): Promise<Result<DirectoryHandleLike>> {
  const segments = splitRelativePath(relativePath);
  if (!segments.ok) return segments;
  try {
    let current = root;
    for (const segment of segments.value) current = await current.getDirectoryHandle(segment);
    return ok(current);
  } catch (error) {
    return err(mapDomError(error, 'media'));
  }
}

/** Walks from `root` to the file at `relativePath` (directories first, then the file handle). */
export async function resolveFileHandle(
  root: DirectoryHandleLike,
  relativePath: string,
): Promise<Result<FileHandleLike>> {
  const segments = splitRelativePath(relativePath);
  if (!segments.ok) return segments;
  const fileName = segments.value.at(-1);
  if (fileName === undefined) {
    return err(
      createError('ERR_MEDIA_FILE_NOT_FOUND', 'path points to the media folder, not a file'),
    );
  }
  try {
    let directory = root;
    for (const segment of segments.value.slice(0, -1)) {
      directory = await directory.getDirectoryHandle(segment);
    }
    return ok(await directory.getFileHandle(fileName));
  } catch (error) {
    return err(mapDomError(error, 'media'));
  }
}

/** Reads the current File of a handle (the file may have been deleted or changed since it was scanned). */
export async function readFile(handle: FileHandleLike): Promise<Result<File>> {
  try {
    return ok(await handle.getFile());
  } catch (error) {
    return err(mapDomError(error, 'media'));
  }
}

/**
 * Recursively lists the media files below `startPath`. Paths are built by concatenation while walking,
 * never with `FileSystemDirectoryHandle.resolve()`. Depth and file count are limited by configuration so
 * a huge or cyclic tree can never freeze the app.
 */
export async function scanDirectory(
  root: DirectoryHandleLike,
  startPath: string,
  settings: ScanSettings,
): Promise<Result<ScanResult>> {
  const start = await resolveDirectory(root, startPath);
  if (!start.ok) return start;

  const entries: MediaFileEntry[] = [];
  let truncated = false;

  const walk = async (
    directory: DirectoryHandleLike,
    path: string,
    depth: number,
  ): Promise<void> => {
    for await (const child of directory.values()) {
      if (truncated) return;
      const childPath = joinRelativePath(path, child.name);
      if (child.kind === 'directory') {
        if (depth < settings.folderScanMaxDepth) await walk(child, childPath, depth + 1);
        continue;
      }
      const kind = classifyFile(child.name, '', settings);
      if (kind === null) continue;
      if (entries.length >= settings.folderScanMaxFiles) {
        truncated = true;
        return;
      }
      entries.push({ relativePath: childPath, name: child.name, kind, handle: child });
    }
  };

  try {
    await walk(start.value, startPath, 1);
    return ok({ entries, truncated });
  } catch (error) {
    return err(mapDomError(error, 'media'));
  }
}
