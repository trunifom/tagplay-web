/**
 * Content Security Policy of the production build. TagPlay is local-first: everything is served from its own
 * origin, the only external content is the (optional, visible) YouTube player. Injected into index.html by the
 * Vite config for builds only; the dev server needs inline scripts for hot reload.
 *
 * - No `unsafe-eval`, no inline scripts: injected markup could never run code.
 * - `style-src 'unsafe-inline'` is needed because the UI sets element styles (theme variables, progress bars).
 * - `media-src blob:` / `img-src blob:` allow playing local files through object URLs.
 * - `frame-src` lists the two YouTube embed hosts (see pwa.youtube.embedPrivacyMode).
 */
export const CONTENT_SECURITY_POLICY: Readonly<Record<string, readonly string[]>> = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:', 'https://i.ytimg.com'],
  'media-src': ["'self'", 'blob:'],
  'connect-src': ["'self'", 'https://www.youtube.com'],
  'frame-src': ['https://www.youtube-nocookie.com', 'https://www.youtube.com'],
  'worker-src': ["'self'"],
  'manifest-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
};

/** The policy as the string for a `<meta http-equiv="Content-Security-Policy">` tag. */
export function cspString(
  policy: Readonly<Record<string, readonly string[]>> = CONTENT_SECURITY_POLICY,
): string {
  return Object.entries(policy)
    .map(([directive, sources]) => `${directive} ${sources.join(' ')}`)
    .join('; ');
}
