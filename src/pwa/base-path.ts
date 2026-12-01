/**
 * The URL path the app is served under. On a user domain or a local server that is "/", on GitHub project
 * pages it is "/<repository>/". Dependency-free: vite.config.ts imports it with the native config loader.
 */

/**
 * Normalises a configured base path to the form Vite and the manifest need: a leading and a trailing slash,
 * nothing else ("tagplay-web", "/tagplay-web" and "/tagplay-web/" all become "/tagplay-web/").
 * Empty or missing means the root. Anything that is not a plain path (query, hash, scheme, spaces, "..") is
 * rejected with an Error so a typo fails the build instead of producing a broken deployment.
 */
export function normalizeBasePath(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '' || trimmed === '/') return '/';
  const inner = trimmed.replace(/^\/+|\/+$/g, '');
  if (inner === '') return '/';
  if (!/^[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/.test(inner) || inner.split('/').includes('..')) {
    throw new Error(`Invalid BASE_PATH "${raw}": use a plain path such as "/tagplay-web/".`);
  }
  return `/${inner}/`;
}
