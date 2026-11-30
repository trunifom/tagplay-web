import { describe, expect, it } from 'vitest';
import { MIN_EMBED_PX, buildEmbedUrl, validateEmbedSize } from '../../src/domain/youtube/embed';
import {
  YOUTUBE_PACKAGES,
  buildYouTubeLink,
  targetFromAction,
  targetFromParsed,
} from '../../src/domain/youtube/intent';
import type { YouTubeTarget } from '../../src/domain/youtube/intent';
import {
  SHARE_TARGET_PATH,
  isShareTargetPath,
  parseShareParams,
} from '../../src/domain/youtube/share';
import { parseYouTubeUrl } from '../../src/domain/youtube/url-parser';
import { errorCode, unwrap } from './db-helper';

const ID = 'dQw4w9WgXcQ';
const PL = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI';
const target = (overrides: Partial<YouTubeTarget> = {}): YouTubeTarget => ({
  service: 'youtube',
  videoId: ID,
  playlistId: null,
  startSeconds: null,
  ...overrides,
});

describe('buildYouTubeLink: intent URIs with browser fallback', () => {
  it('opens a video in the YouTube app and falls back to the https URL', () => {
    const link = unwrap(buildYouTubeLink(target(), { withBrowserFallback: true }));
    expect(link.httpsUrl).toBe(`https://www.youtube.com/watch?v=${ID}`);
    expect(link.packageName).toBe('com.google.android.youtube');
    expect(link.intentUri).toBe(
      `intent://www.youtube.com/watch?v=${ID}#Intent;package=com.google.android.youtube;scheme=https;` +
        `S.browser_fallback_url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ID}`)};end`,
    );
  });

  it('uses the YouTube Music host and package for music targets', () => {
    const link = unwrap(
      buildYouTubeLink(target({ service: 'youtube_music' }), { withBrowserFallback: true }),
    );
    expect(link.httpsUrl).toBe(`https://music.youtube.com/watch?v=${ID}`);
    expect(link.intentUri).toContain('intent://music.youtube.com/');
    expect(link.intentUri).toContain(`package=${YOUTUBE_PACKAGES.youtube_music};`);
  });

  it('keeps the start time and omits the fallback when it is switched off', () => {
    const link = unwrap(
      buildYouTubeLink(target({ startSeconds: 90 }), { withBrowserFallback: false }),
    );
    expect(link.httpsUrl).toBe(`https://www.youtube.com/watch?v=${ID}&t=90`);
    expect(link.intentUri).not.toContain('browser_fallback_url');
    expect(link.intentUri.endsWith(';end')).toBe(true);
  });

  it('starts playlists directly: v + list (+ playnext for YouTube, not for YouTube Music)', () => {
    const yt = unwrap(buildYouTubeLink(target({ playlistId: PL }), { withBrowserFallback: true }));
    expect(yt.httpsUrl).toBe(`https://www.youtube.com/watch?v=${ID}&list=${PL}&playnext=1`);
    const music = unwrap(
      buildYouTubeLink(target({ service: 'youtube_music', playlistId: PL }), {
        withBrowserFallback: true,
      }),
    );
    expect(music.httpsUrl).toBe(`https://music.youtube.com/watch?v=${ID}&list=${PL}`);
  });

  it('opens a playlist page when there is no first video', () => {
    const link = unwrap(
      buildYouTubeLink(target({ videoId: null, playlistId: PL }), { withBrowserFallback: true }),
    );
    expect(link.httpsUrl).toBe(`https://www.youtube.com/playlist?list=${PL}`);
  });

  it('percent-encodes the fallback so it cannot add intent parameters', () => {
    const link = unwrap(
      buildYouTubeLink(target({ playlistId: PL }), { withBrowserFallback: true }),
    );
    const fallback = /S\.browser_fallback_url=([^;]*);/.exec(link.intentUri)?.[1] ?? '';
    expect(fallback).not.toContain(';');
    expect(fallback).not.toContain('&');
    expect(decodeURIComponent(fallback)).toBe(link.httpsUrl);
  });

  it('rejects invalid or missing ids (nothing injectable reaches the URL)', () => {
    for (const bad of [
      target({ videoId: 'short' }),
      target({ videoId: `${ID};end` }),
      target({ videoId: null, playlistId: 'a;b' }),
      target({ playlistId: '../x' }),
      target({ videoId: null, playlistId: null }),
    ]) {
      expect(errorCode(buildYouTubeLink(bad, { withBrowserFallback: true }))).toBe(
        'ERR_YT_INVALID_URL',
      );
    }
  });
});

describe('targets from actions and parsed links', () => {
  it('maps the three action types', () => {
    expect(
      targetFromAction({
        type: 'youtube_video',
        videoId: ID,
        startSeconds: 30,
        openMode: 'native_app',
      }),
    ).toEqual(target({ startSeconds: 30 }));
    expect(
      targetFromAction({ type: 'youtube_video', videoId: ID, openMode: 'native_app' }),
    ).toEqual(target());
    expect(targetFromAction({ type: 'youtube_music_track', videoId: ID, playlistId: PL })).toEqual(
      target({ service: 'youtube_music', playlistId: PL }),
    );
    expect(targetFromAction({ type: 'youtube_music_track', videoId: ID })).toEqual(
      target({ service: 'youtube_music' }),
    );
    expect(
      targetFromAction({
        type: 'youtube_playlist',
        playlistId: PL,
        firstVideoId: ID,
        targetService: 'youtube_music',
        shuffle: false,
        autoplayHint: true,
      }),
    ).toEqual(target({ service: 'youtube_music', playlistId: PL }));
    expect(
      targetFromAction({
        type: 'youtube_playlist',
        playlistId: PL,
        targetService: 'youtube',
        shuffle: false,
        autoplayHint: true,
      }),
    ).toEqual(target({ videoId: null, playlistId: PL }));
  });

  it('maps a parsed link', () => {
    const parsed = unwrap(parseYouTubeUrl(`https://youtu.be/${ID}?t=90&si=x`, ['https']));
    expect(targetFromParsed(parsed)).toEqual(target({ startSeconds: 90 }));
  });
});

describe('embedded player', () => {
  const options = { autoplay: true, privacyMode: true };

  it('builds privacy-friendly embed URLs for videos, playlists and videos in playlists', () => {
    expect(unwrap(buildEmbedUrl(target(), options))).toBe(
      `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0`,
    );
    expect(unwrap(buildEmbedUrl(target({ videoId: null, playlistId: PL }), options))).toBe(
      `https://www.youtube-nocookie.com/embed/videoseries?autoplay=1&playsinline=1&rel=0&list=${PL}`,
    );
    expect(
      unwrap(
        buildEmbedUrl(target({ playlistId: PL, startSeconds: 15 }), {
          autoplay: false,
          privacyMode: false,
        }),
      ),
    ).toBe(
      `https://www.youtube.com/embed/${ID}?autoplay=0&playsinline=1&rel=0&start=15&list=${PL}`,
    );
  });

  it('only ever produces YouTube hosts and rejects bad ids', () => {
    expect(new URL(unwrap(buildEmbedUrl(target(), options))).hostname).toMatch(
      /^www\.youtube(-nocookie)?\.com$/,
    );
    expect(errorCode(buildEmbedUrl(target({ videoId: 'x' }), options))).toBe('ERR_YT_INVALID_URL');
    expect(errorCode(buildEmbedUrl(target({ videoId: null, playlistId: '!' }), options))).toBe(
      'ERR_YT_INVALID_URL',
    );
    expect(errorCode(buildEmbedUrl(target({ videoId: null }), options))).toBe('ERR_YT_INVALID_URL');
  });

  it('enforces the YouTube minimum size of 200x200 px (no hidden players)', () => {
    expect(MIN_EMBED_PX).toBe(200);
    expect(unwrap(validateEmbedSize(320, 240))).toEqual({ width: 320, height: 240 });
    expect(unwrap(validateEmbedSize(200, 200))).toEqual({ width: 200, height: 200 });
    expect(unwrap(validateEmbedSize(300.4, 250.6))).toEqual({ width: 300, height: 251 });
    for (const [w, h] of [
      [199, 300],
      [300, 199],
      [0, 0],
      [1, 1],
      [Number.NaN, 300],
      [300, Number.POSITIVE_INFINITY],
    ] as const) {
      expect(errorCode(validateEmbedSize(w, h)), `${w}x${h}`).toBe('ERR_CONFIG_VALUE_OUT_OF_RANGE');
    }
  });
});

describe('parseShareParams (Web Share Target)', () => {
  it('takes the link from the url parameter and removes tracking', () => {
    const share = unwrap(
      parseShareParams(
        `?title=Mein%20Video&url=${encodeURIComponent(`https://youtu.be/${ID}?si=abc&t=30`)}`,
      ),
    );
    expect(share.title).toBe('Mein Video');
    expect(share.parsed).toMatchObject({ service: 'youtube', videoId: ID, startSeconds: 30 });
    expect(share.parsed.canonicalUrl).not.toContain('si=');
  });

  it('finds the link inside the text when no url parameter is sent (common on Android)', () => {
    const text = encodeURIComponent(
      `Hoer dir das an: https://music.youtube.com/watch?v=${ID}&si=zzz`,
    );
    const share = unwrap(parseShareParams(`?text=${text}`));
    expect(share.parsed.service).toBe('youtube_music');
    expect(share.title).toBe('Hoer dir das an:');
  });

  it('prefers the url parameter over a link in the text', () => {
    const other = 'dQw4w9WgXcR';
    const share = unwrap(
      parseShareParams(
        `?url=${encodeURIComponent(`https://youtu.be/${ID}`)}&text=${encodeURIComponent(`https://youtu.be/${other}`)}`,
      ),
    );
    expect(share.parsed.videoId).toBe(ID);
  });

  it('accepts playlists', () => {
    const share = unwrap(
      parseShareParams(`?url=${encodeURIComponent(`https://www.youtube.com/playlist?list=${PL}`)}`),
    );
    expect(share.parsed).toMatchObject({ kind: 'playlist', playlistId: PL });
  });

  it('shortens very long titles', () => {
    const share = unwrap(
      parseShareParams(
        `?title=${'x'.repeat(500)}&url=${encodeURIComponent(`https://youtu.be/${ID}`)}`,
      ),
    );
    expect(share.title).toHaveLength(80); // the library label limit
  });

  it('rejects empty shares, foreign hosts, unsafe schemes and plain http', () => {
    for (const search of [
      '',
      '?title=nur%20ein%20Titel',
      `?url=${encodeURIComponent('https://evil.example/watch?v=' + ID)}`,
      `?url=${encodeURIComponent('javascript:alert(1)')}`,
      `?url=${encodeURIComponent(`http://www.youtube.com/watch?v=${ID}`)}`,
      `?text=${encodeURIComponent('kein Link hier')}`,
    ]) {
      expect(errorCode(parseShareParams(search)), search).toBe('ERR_YT_INVALID_URL');
    }
  });

  it('recognises the share target route', () => {
    expect(SHARE_TARGET_PATH).toBe('/share-target');
    expect(isShareTargetPath('/share-target')).toBe(true);
    expect(isShareTargetPath('/share-target/')).toBe(true);
    expect(isShareTargetPath('/')).toBe(false);
    expect(isShareTargetPath('/share-target-evil')).toBe(false);
  });
});
