import { mapDomError } from '../domain/error-mapper';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** Minimal shape of a FileSystemWritableFileStream. */
export interface WritableLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
  /** Discards the pending write and releases the file lock (FileSystemWritableFileStream.abort). */
  abort?(): Promise<void>;
}

export interface SaveFileHandleLike {
  createWritable(): Promise<WritableLike>;
}

export interface SaveFilePickerOptions {
  suggestedName: string;
  types: Array<{ description: string; accept: Record<string, string[]> }>;
}

/** Browser capabilities, injected so the saver can be tested without a real browser. */
export interface SaveFileEnv {
  /** `window.showSaveFilePicker` (Chromium). Absent in Firefox/Safari -> anchor download fallback. */
  showSaveFilePicker?: (options: SaveFilePickerOptions) => Promise<SaveFileHandleLike>;
  document: Document;
  url: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;
  /** Runs `task` after the current call stack (revoking the blob URL right after click() can abort the download). */
  defer?: (task: () => void) => void;
}

export type SaveOutcome = 'saved' | 'cancelled';

/**
 * True for the AbortError a browser throws when the user closes a file dialog. Checked structurally
 * (not with instanceof Error) because DOMException does not inherit from Error in every environment.
 */
function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

const defaultDefer = (task: () => void): void => {
  setTimeout(task, 0);
};

/** Writes through a save-dialog handle; on any failure the stream is aborted so the file lock and swap file are released. */
async function writeWithPicker(
  handle: SaveFileHandleLike,
  content: string,
): Promise<Result<SaveOutcome>> {
  const writable = await handle.createWritable();
  try {
    await writable.write(content);
    await writable.close(); // mandatory flush to disk
    return ok('saved');
  } catch (error) {
    // Best effort: a failed abort must not hide the original write error.
    await writable.abort?.().catch(() => undefined);
    return err(mapDomError(error, 'storage'));
  }
}

/** Classic download through a temporary link (works everywhere, no dialog). */
function downloadWithAnchor(
  fileName: string,
  content: string,
  mimeType: string,
  env: SaveFileEnv,
): Result<SaveOutcome> {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = env.url.createObjectURL(blob);
  const link = env.document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  env.document.body.append(link);
  link.click();
  link.remove();
  (env.defer ?? defaultDefer)(() => {
    env.url.revokeObjectURL(objectUrl);
  });
  return ok('saved');
}

/**
 * Saves text as a file. Prefers the File System Access save dialog; falls back to a download link.
 * - The writable stream is ALWAYS closed after writing (only `close()` flushes the data to disk); when writing fails it
 *   is aborted instead, so the file stays unlocked for a retry.
 * - Cancelling the dialog is not an error (`'cancelled'`).
 * - If the dialog itself cannot be opened (e.g. SecurityError because the user gesture expired while the export was
 *   prepared) the download link is used instead, so the export does not fail needlessly.
 * - Every other failure is returned as a typed error; the function never throws.
 */
export async function saveTextFile(
  fileName: string,
  content: string,
  mimeType: string,
  env: SaveFileEnv,
): Promise<Result<SaveOutcome>> {
  try {
    if (env.showSaveFilePicker !== undefined) {
      let handle: SaveFileHandleLike | null = null;
      try {
        handle = await env.showSaveFilePicker({
          suggestedName: fileName,
          types: [{ description: 'TagPlay', accept: { [mimeType]: ['.json'] } }],
        });
      } catch (error) {
        if (isAbortError(error)) return ok('cancelled');
        // Dialog unavailable: fall through to the download link below.
      }
      if (handle !== null) return await writeWithPicker(handle, content);
    }
    return downloadWithAnchor(fileName, content, mimeType, env);
  } catch (error) {
    // The user closing the save dialog throws AbortError - that is a normal outcome, not a failure.
    if (isAbortError(error)) return ok('cancelled');
    return err(mapDomError(error, 'storage'));
  }
}
