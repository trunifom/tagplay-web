/**
 * Web app manifest. Kept in its own dependency-free module so vite.config.ts can import it with the native
 * config loader and a unit test can verify it (share target, icons, scope).
 */

export interface ManifestColors {
  /** theme_color: the primary colour of the light theme (config/ui.themes.json). */
  primary: string;
  /** background_color: the background of the light theme. */
  background: string;
}

/**
 * Web Share Target (Pflichtenheft 8.1): "Share" in the YouTube app lists TagPlay and opens
 * `/share-target?title=&text=&url=` (GET). The route is answered by the service worker's navigation fallback
 * (the app shell), and the page parses the query at startup. Must match SHARE_TARGET_PATH in
 * src/domain/youtube/share.ts (a test enforces that).
 */
export const SHARE_TARGET = {
  action: '/share-target',
  method: 'GET',
  params: { title: 'title', text: 'text', url: 'url' },
} as const;

/** The share target below a base path ("/" -> "/share-target", "/tagplay-web/" -> "/tagplay-web/share-target"). */
export function shareTargetFor(basePath: string) {
  return { ...SHARE_TARGET, action: `${basePath}share-target` };
}

/** `basePath` is the URL path the app is served under ("/" or "/<repository>/" on GitHub Pages). */
export function createManifest(colors: ManifestColors, basePath = '/') {
  return {
    name: 'TagPlay',
    short_name: 'TagPlay',
    description: 'Local-First NFC Media & Action Player',
    lang: 'de',
    start_url: basePath,
    scope: basePath,
    display: 'standalone' as const,
    orientation: 'any' as const,
    theme_color: colors.primary,
    background_color: colors.background,
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: 'icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    share_target: basePath === '/' ? SHARE_TARGET : shareTargetFor(basePath),
  };
}
