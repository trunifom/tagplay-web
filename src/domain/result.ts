import type { TagPlayError } from './errors';

/** Ergebnis jeder fehlbaren Operation. Keine ungefangenen Exceptions, keine stummen catch-Bloecke. */
export type Result<T, E = TagPlayError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E = TagPlayError>(error: E): Result<never, E> {
  return { ok: false, error };
}
