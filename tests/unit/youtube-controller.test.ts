import { beforeEach, describe, expect, it, vi } from 'vitest';
import { YouTubeController } from '../../src/app/youtube-controller';
import type { YouTubeCard, YouTubeSettings } from '../../src/app/youtube-controller';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import type { ExecutionContext } from '../../src/domain/actions/registry';
import type {
  YouTubeMusicTrackAction,
  YouTubePlaylistAction,
  YouTubeVideoAction,
} from '../../src/domain/actions/tag-action';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import { errorCode, unwrap } from './db-helper';
import { makeMapping } from './factories';
import { cloneBundle, loadBundle } from './helpers';

const ID = 'dQw4w9WgXcQ';
const PL = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI';
const ctx: ExecutionContext = { tagKey: 'uid:04112233445566', triggeredBy: 'nfc' };

const video = (openMode: YouTubeVideoAction['openMode'] = 'native_app'): YouTubeVideoAction => ({
  type: 'youtube_video',
  videoId: ID,
  startSeconds: 30,
  openMode,
});
const music: YouTubeMusicTrackAction = { type: 'youtube_music_track', videoId: ID, playlistId: PL };
const playlist: YouTubePlaylistAction = {
  type: 'youtube_playlist',
  playlistId: PL,
  targetService: 'youtube',
  shuffle: false,
  autoplayHint: true,
};

let settings: YouTubeSettings;
let android: boolean;
let calls: string[];
let controller: YouTubeController;
let cards: Array<YouTubeCard | null>;
let label: string | null;
let pauseResult: ReturnType<typeof ok> | ReturnType<typeof err>;
let lookupFails: boolean;
let opened: string[];
let openResult: boolean;

function freshSettings(): YouTubeSettings {
  const effective = toEffective(composeLayered(cloneBundle(loadBundle()), 'prod'));
  return {
    ui: { mode: 'advanced' },
    kids: { blockExternalLinks: true },
    media: { youtubeOpenMode: 'native_app' },
    features: { enableEmbeddedYouTubePlayer: true },
    // The old tests describe the card without a player; the new default (embedded) has its own tests below.
    pwa: { youtube: { ...effective.pwa.youtube, playerMode: 'card' as const } },
  };
}

beforeEach(() => {
  settings = freshSettings();
  android = true;
  calls = [];
  label = 'Mein Lied';
  pauseResult = ok(undefined);
  lookupFails = false;
  opened = [];
  openResult = true;
  controller = new YouTubeController({
    mappings: {
      getByTagKey: async () => {
        calls.push('lookup');
        return lookupFails
          ? err(createError('ERR_STORAGE_UNAVAILABLE'))
          : ok(label === null ? null : makeMapping({ label }));
      },
    },
    playback: {
      pause: async () => {
        calls.push('pause');
        return pauseResult as never;
      },
    },
    getSettings: () => settings,
    isAndroid: () => android,
    openLink: (url) => {
      opened.push(url);
      return openResult;
    },
  });
  cards = [];
  controller.onCard((card) => cards.push(card));
});

describe('YouTubeController: 1-tap card', () => {
  it('shows a card with the intent link on Android and the mapping label as title', async () => {
    unwrap(await controller.present(video(), ctx));
    const card = controller.current();
    expect(card).toMatchObject({ title: 'Mein Lied', service: 'youtube', embed: null });
    expect(card?.href).toBe(card?.intentUri);
    expect(card?.intentUri.startsWith('intent://www.youtube.com/watch?v=' + ID)).toBe(true);
    expect(card?.httpsUrl).toBe(`https://www.youtube.com/watch?v=${ID}&t=30`);
    expect(cards).toHaveLength(1);
  });

  it('uses the plain https link outside Android (intent links only work there)', async () => {
    android = false;
    await controller.present(video(), ctx);
    expect(controller.current()?.href).toBe(controller.current()?.httpsUrl);
  });

  it('honours pwa.youtube.useIntentLinks and openInBrowserFallback (live settings)', async () => {
    settings.pwa.youtube.useIntentLinks = false;
    settings.pwa.youtube.openInBrowserFallback = false;
    await controller.present(video(), ctx);
    expect(controller.current()?.href).toBe(controller.current()?.httpsUrl);
    expect(controller.current()?.intentUri).not.toContain('browser_fallback_url');
  });

  it('pauses local playback BEFORE showing the card', async () => {
    await controller.present(video(), ctx);
    expect(calls.indexOf('pause')).toBeLessThan(calls.indexOf('lookup'));
    expect(cards).toHaveLength(1);
  });

  it('opens YouTube Music targets and playlists', async () => {
    await controller.present(music, ctx);
    expect(controller.current()).toMatchObject({ service: 'youtube_music' });
    expect(controller.current()?.httpsUrl).toBe(
      `https://music.youtube.com/watch?v=${ID}&list=${PL}`,
    );
    await controller.present(playlist, ctx);
    expect(controller.current()?.httpsUrl).toBe(`https://www.youtube.com/playlist?list=${PL}`);
  });

  it('falls back to the service name without a mapping or when the lookup fails', async () => {
    label = null;
    await controller.present(music, ctx);
    expect(controller.current()?.title).toBe('YouTube Music');
    lookupFails = true;
    await controller.present(video(), ctx);
    expect(controller.current()?.title).toBe('YouTube');
  });

  it('dismiss() closes the card and notifies listeners; unsubscribe works', async () => {
    const seen = vi.fn();
    const off = controller.onCard(seen);
    await controller.present(video(), ctx);
    controller.dismiss();
    expect(controller.current()).toBeNull();
    expect(cards.at(-1)).toBeNull();
    off();
    controller.dismiss();
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('reports invalid ids as ERR_YT_INVALID_URL and shows no card', async () => {
    const bad = { ...video(), videoId: 'x;end' };
    expect(errorCode(await controller.present(bad, ctx))).toBe('ERR_YT_INVALID_URL');
    expect(controller.current()).toBeNull();
    expect(calls).toEqual([]); // not even paused
  });

  it('does not show a card when pausing fails', async () => {
    pauseResult = err(createError('ERR_MEDIA_CODEC_UNSUPPORTED'));
    expect(errorCode(await controller.present(video(), ctx))).toBe('ERR_MEDIA_CODEC_UNSUPPORTED');
    expect(controller.current()).toBeNull();
  });
});

describe('YouTubeController: player mode and automatic opening', () => {
  it('shows the visible player by default (pwa.youtube.playerMode = embedded), also for music tracks', async () => {
    settings.pwa.youtube.playerMode = 'embedded';
    await controller.present(video(), ctx);
    expect(controller.current()?.embed?.url).toContain('/embed/' + ID);
    await controller.present(music, ctx);
    expect(controller.current()?.service).toBe('youtube_music');
    expect(controller.current()?.embed?.url).toContain(`/embed/${ID}?`);
    await controller.present(playlist, ctx);
    expect(controller.current()?.embed?.url).toContain('/embed/videoseries?');
    // the open buttons stay as the reliable fallback
    expect(controller.current()?.httpsUrl).toContain('youtube.com/playlist');
  });

  it('the shipped default is the visible player', () => {
    const effective = toEffective(composeLayered(cloneBundle(loadBundle()), 'prod'));
    expect(effective.pwa.youtube.playerMode).toBe('embedded');
    expect(effective.pwa.youtube.autoOpenBrowser).toBe(false);
  });

  it('"card" shows only the buttons, even if the shared switch would allow a player', async () => {
    settings.pwa.youtube.playerMode = 'card';
    settings.features.enableEmbeddedYouTubePlayer = false;
    await controller.present(video(), ctx);
    expect(controller.current()?.embed).toBeNull();
  });

  it('does not open anything by itself unless autoOpenBrowser is on', async () => {
    await controller.present(video(), ctx);
    expect(opened).toEqual([]);
    expect(controller.current()?.autoOpenBlocked).toBe(false);
  });

  it('autoOpenBrowser opens the https link in a new tab and keeps the card', async () => {
    settings.pwa.youtube.autoOpenBrowser = true;
    await controller.present(video(), ctx);
    expect(opened).toEqual([`https://www.youtube.com/watch?v=${ID}&t=30`]);
    expect(controller.current()?.autoOpenBlocked).toBe(false);
    expect(controller.current()).not.toBeNull();
  });

  it('remembers that the browser blocked the automatic opening, so the card can say so', async () => {
    settings.pwa.youtube.autoOpenBrowser = true;
    openResult = false;
    await controller.present(video(), ctx);
    expect(controller.current()?.autoOpenBlocked).toBe(true);
  });

  it('works without an openLink hook (nothing is opened, nothing is reported as blocked)', async () => {
    settings.pwa.youtube.autoOpenBrowser = true;
    const bare = new YouTubeController({
      mappings: { getByTagKey: async () => ok(null) },
      playback: { pause: async () => ok(undefined) },
      getSettings: () => settings,
      isAndroid: () => false,
    });
    unwrap(await bare.present(video(), ctx));
    expect(bare.current()?.autoOpenBlocked).toBe(false);
  });

  it('never opens a link in kids mode when external links are blocked', async () => {
    settings.pwa.youtube.autoOpenBrowser = true;
    settings.ui.mode = 'simple';
    expect(errorCode(await controller.present(video(), ctx))).toBe('ERR_YT_BLOCKED_IN_KIDS_MODE');
    expect(opened).toEqual([]);
  });
});

describe('YouTubeController: embedded player (policy: visible, >= 200x200)', () => {
  it('embeds when the action asks for it and the feature is on', async () => {
    await controller.present(video('embedded_iframe'), ctx);
    const embed = controller.current()?.embed;
    expect(embed).toMatchObject({ widthPx: 320, heightPx: 240 });
    expect(embed?.url).toContain('https://www.youtube-nocookie.com/embed/' + ID);
    expect(embed?.url).toContain('autoplay=1');
  });

  it('ignores the embed request while features.enableEmbeddedYouTubePlayer is off', async () => {
    settings.features.enableEmbeddedYouTubePlayer = false;
    await controller.present(video('embedded_iframe'), ctx);
    expect(controller.current()?.embed).toBeNull();
  });

  it('uses media.youtubeOpenMode for music tracks and playlists', async () => {
    settings.media.youtubeOpenMode = 'embedded_iframe';
    await controller.present(music, ctx);
    expect(controller.current()?.embed?.url).toContain(`/embed/${ID}?`);
    await controller.present(playlist, ctx);
    expect(controller.current()?.embed?.url).toContain('/embed/videoseries?');
  });

  it('honours privacy mode, autoplay and size from the settings', async () => {
    settings.pwa.youtube = {
      ...settings.pwa.youtube,
      embedPrivacyMode: false,
      embedAutoplay: false,
      embedWidthPx: 640,
      embedHeightPx: 360,
    };
    await controller.present(video('embedded_iframe'), ctx);
    const embed = controller.current()?.embed;
    expect(embed?.url).toContain('https://www.youtube.com/embed/');
    expect(embed?.url).toContain('autoplay=0');
    expect(embed).toMatchObject({ widthPx: 640, heightPx: 360 });
  });

  it('refuses an embed smaller than 200x200 even if the config was bypassed', async () => {
    settings.pwa.youtube = { ...settings.pwa.youtube, embedWidthPx: 100, embedHeightPx: 100 };
    expect(errorCode(await controller.present(video('embedded_iframe'), ctx))).toBe(
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    );
    expect(controller.current()).toBeNull();
  });

  it('keeps native mode for native_app even when the feature flag is on', async () => {
    await controller.present(video('native_app'), ctx);
    expect(controller.current()?.embed).toBeNull();
  });
});

describe('YouTubeController: kids mode', () => {
  it('blocks YouTube links in the simple mode when kids.blockExternalLinks is on', async () => {
    settings.ui.mode = 'simple';
    expect(errorCode(await controller.present(video(), ctx))).toBe('ERR_YT_BLOCKED_IN_KIDS_MODE');
    expect(controller.current()).toBeNull();
    expect(calls).toEqual([]);
  });

  it('allows them in the simple mode when the block is switched off, and in the advanced mode', async () => {
    settings.ui.mode = 'simple';
    settings.kids.blockExternalLinks = false;
    expect((await controller.present(video(), ctx)).ok).toBe(true);
    settings.ui.mode = 'advanced';
    settings.kids.blockExternalLinks = true;
    expect((await controller.present(video(), ctx)).ok).toBe(true);
  });
});

describe('YouTubeController: executors', () => {
  it('registers the three YouTube action types and runs them through the registry', async () => {
    const registry = new ActionExecutorRegistry();
    expect(controller.registerExecutors(registry).ok).toBe(true);
    for (const action of [video(), music, playlist]) {
      expect((await registry.execute(action, ctx)).ok).toBe(true);
    }
    expect(cards.filter((c) => c !== null)).toHaveLength(3);
  });

  it('reports a double registration', () => {
    const registry = new ActionExecutorRegistry();
    controller.registerExecutors(registry);
    expect(errorCode(controller.registerExecutors(registry))).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });
});
