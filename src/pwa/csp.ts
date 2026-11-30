/**
 * Content Security Policy of the production build. TagPlay is local-first: everything is served from its own
 * origin, the only external content is the (optional, visible) YouTube player. Injected into index.html by the
 * Vite config for builds only; the dev server needs inline scripts for hot reload.
 *
 * - No `unsafe-eval`, no inline scripts: injected markup could never run code.
 * - `style-src 'unsafe-inline'` is needed because the UI sets element styles (theme variables, progress bars).
 * - `media-src blob:` / `img-src blob:` allow playing local files through object URLs.
 * - `frame-src` lists the two YouTube embed hosts (see pwa.youtube.embedPrivacyMode).
 * - `connect-src` allows any HTTPS host because a webhook tag may call a user chosen server (home automation).
 *   This is a deliberate trade-off: the feature is off by default, calls are confirmed, can be limited to a host
 *   list (pwa.webhooks.allowedHosts) and carry no cookies; scripts and inline code stay locked down (see
 *   docs/architecture/10-erweiterter-modus.md and the risk register).
 */
export const CONTENT_SECURITY_POLICY: Readonly<Record<string, readonly string[]>> = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:', 'https://i.ytimg.com'],
  'media-src': ["'self'", 'blob:'],
  'connect-src': ["'self'", 'https://www.youtube.com', 'https:'],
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
