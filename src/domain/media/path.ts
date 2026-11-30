import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';

/** Separator used in stored relative paths (identical to the JSON v1 `relativePath` of both apps). */
export const PATH_SEPARATOR = '/';

/**
 * Builds a child path by plain concatenation: `parentPath + "/" + entry.name`.
 * This is deliberately NOT `FileSystemDirectoryHandle.resolve()`: on Android that call returns opaque
 * content-URI based results, while our own recursion gives stable, portable paths (Pflichtenheft 8.1).
 */
export function joinRelativePath(parent: string, name: string): string {
  return parent === '' ? name : `${parent}${PATH_SEPARATOR}${name}`;
}

/** Characters that never appear in a safe path segment (NUL and the Windows separator). */
const FORBIDDEN_SEGMENT_CHARS = /[\\\0]/;

/**
 * Splits a stored relative path into its segments and rejects anything that could escape the media folder
 * (`..`, `.`, empty segments, absolute paths, backslashes). Paths come from backups and other devices, so
 * they are treated as untrusted input. Failure: ERR_MEDIA_FILE_NOT_FOUND.
 */
export function splitRelativePath(path: string): Result<string[]> {
  if (path === '') return ok([]); // the media root itself
  const segments = path.split(PATH_SEPARATOR);
  const unsafe = segments.some(
    (segment) =>
      segment === '' ||
      segment === '.' ||
      segment === '..' ||
      FORBIDDEN_SEGMENT_CHARS.test(segment),
  );
  return unsafe
    ? err(createError('ERR_MEDIA_FILE_NOT_FOUND', 'invalid relative path'))
    : ok(segments);
}

/** Last segment of a path ("a/b/c.mp3" -> "c.mp3"). */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf(PATH_SEPARATOR) + 1);
}

/** Lower-case extension without the dot; "" for no extension and for dot-files like ".hidden". */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot <= 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}
