import { describe, expect, it } from 'vitest';
import { ShareController } from '../../src/app/share-controller';
import { isShareTargetPath } from '../../src/domain/youtube/share';
import { normalizeBasePath } from '../../src/pwa/base-path';
import { SHARE_TARGET, createManifest } from '../../src/pwa/manifest';
import { unwrap } from './db-helper';

/** The app can be served below a sub path (GitHub project pages: /<repository>/). */

describe('normalizeBasePath', () => {
  it('treats empty, missing and "/" as the root', () => {
    for (const raw of [undefined, '', '  ', '/', '//']) expect(normalizeBasePath(raw)).toBe('/');
  });

  it('adds the missing slashes and trims whitespace', () => {
    for (const raw of [
      'tagplay-web',
      '/tagplay-web',
      'tagplay-web/',
      '/tagplay-web/',
      ' /tagplay-web/ ',
    ]) {
      expect(normalizeBasePath(raw)).toBe('/tagplay-web/');
    }
    expect(normalizeBasePath('/a/b')).toBe('/a/b/');
    expect(normalizeBasePath('/my.repo_1~x/')).toBe('/my.repo_1~x/');
  });

  it('rejects anything that is not a plain path', () => {
    for (const raw of [
      'https://x.test/app/',
      '/a?b=1',
      '/a#b',
      '/a b/',
      '/../x/',
      '/a/../b/',
      '/a//b/',
      'a\\b',
    ]) {
      expect(() => normalizeBasePath(raw), raw).toThrow(/Invalid BASE_PATH/);
    }
  });
});

describe('manifest below a base path', () => {
  const colors = { primary: '#111111', background: '#ffffff' };

  it('keeps the root manifest unchanged', () => {
    const manifest = createManifest(colors);
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.share_target).toBe(SHARE_TARGET);
  });

  it('moves start_url, scope and the share target below the base path', () => {
    const manifest = createManifest(colors, '/tagplay-web/');
    expect(manifest.start_url).toBe('/tagplay-web/');
    expect(manifest.scope).toBe('/tagplay-web/');
    expect(manifest.share_target).toEqual({ ...SHARE_TARGET, action: '/tagplay-web/share-target' });
    // icons stay relative to the manifest, so they follow the base path by themselves
    expect(manifest.icons.every((icon) => !icon.src.startsWith('/'))).toBe(true);
  });
});

describe('share target below a base path', () => {
  it('recognises the route under the base path only', () => {
    expect(isShareTargetPath('/tagplay-web/share-target', '/tagplay-web/')).toBe(true);
    expect(isShareTargetPath('/tagplay-web/share-target/', '/tagplay-web/')).toBe(true);
    expect(isShareTargetPath('/share-target', '/tagplay-web/')).toBe(false);
    expect(isShareTargetPath('/tagplay-web/', '/tagplay-web/')).toBe(false);
    expect(isShareTargetPath('/tagplay-web/share-target-evil', '/tagplay-web/')).toBe(false);
  });

  it('consumes a share and cleans the address bar back to the base path', () => {
    const controller = new ShareController({
      mappings: { create: () => Promise.reject(new Error('unused')) },
      isEnabled: () => true,
      basePath: '/tagplay-web/',
    });
    const replaced: string[] = [];
    const link = encodeURIComponent('https://youtu.be/dQw4w9WgXcQ');
    const shared = unwrap(
      controller.consumeLocation(
        { pathname: '/tagplay-web/share-target', search: `?url=${link}` },
        (url) => replaced.push(url),
      ),
    );
    expect(shared?.parsed.videoId).toBe('dQw4w9WgXcQ');
    expect(replaced).toEqual(['/tagplay-web/']);
  });

  it('does not treat the root route as a share when the app lives below a base path', () => {
    const controller = new ShareController({
      mappings: { create: () => Promise.reject(new Error('unused')) },
      isEnabled: () => true,
      basePath: '/tagplay-web/',
    });
    const replaced: string[] = [];
    expect(
      unwrap(
        controller.consumeLocation({ pathname: '/share-target', search: '' }, (u) =>
          replaced.push(u),
        ),
      ),
    ).toBeNull();
    expect(replaced).toEqual([]);
  });
});
