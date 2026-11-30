import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShareController, actionFromShare } from '../../src/app/share-controller';
import { validateTagAction } from '../../src/domain/actions/tag-action';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { ShareIntent } from '../../src/domain/youtube/share';
import { parseShareParams } from '../../src/domain/youtube/share';
import type { NewMapping } from '../../src/storage/mapping-repository';
import { errorCode, unwrap } from './db-helper';
import { makeMapping } from './factories';

const ID = 'dQw4w9WgXcQ';
const PL = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI';
const share = (url: string, title = ''): ShareIntent =>
  unwrap(parseShareParams(`?title=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`));

describe('actionFromShare: every result is a valid TagAction', () => {
  const cases: Array<[string, string, string]> = [
    ['video', `https://youtu.be/${ID}?t=30`, 'youtube_video'],
    ['music video', `https://music.youtube.com/watch?v=${ID}`, 'youtube_music_track'],
    [
      'music video in playlist',
      `https://music.youtube.com/watch?v=${ID}&list=${PL}`,
      'youtube_music_track',
    ],
    ['playlist', `https://www.youtube.com/playlist?list=${PL}`, 'youtube_playlist'],
    ['video in playlist', `https://www.youtube.com/watch?v=${ID}&list=${PL}`, 'youtube_playlist'],
    ['music playlist', `https://music.youtube.com/playlist?list=${PL}`, 'youtube_playlist'],
  ];
  for (const [name, url, type] of cases) {
    it(name, () => {
      const action = actionFromShare(share(url));
      expect(action.type).toBe(type);
      expect(validateTagAction(action).ok).toBe(true);
    });
  }

  it('keeps start time, playlist target service and first video', () => {
    expect(actionFromShare(share(`https://youtu.be/${ID}?t=90`))).toMatchObject({
      videoId: ID,
      startSeconds: 90,
      openMode: 'native_app',
    });
    expect(actionFromShare(share(`https://music.youtube.com/playlist?list=${PL}`))).toMatchObject({
      playlistId: PL,
      firstVideoId: null,
      targetService: 'youtube_music',
    });
    expect(
      actionFromShare(share(`https://www.youtube.com/watch?v=${ID}&list=${PL}`)),
    ).toMatchObject({ firstVideoId: ID, targetService: 'youtube' });
  });
});

let enabled: boolean;
let created: NewMapping[];
let createResult: ReturnType<typeof ok> | ReturnType<typeof err>;
let controller: ShareController;
let replaced: string[];

beforeEach(() => {
  enabled = true;
  created = [];
  replaced = [];
  createResult = ok(makeMapping());
  controller = new ShareController({
    isEnabled: () => enabled,
    mappings: {
      create: async (input) => {
        created.push(input);
        return createResult as never;
      },
    },
  });
});

const shareSearch = `?title=Pumuckl&url=${encodeURIComponent(`https://youtu.be/${ID}?si=x`)}`;

describe('ShareController.consumeLocation', () => {
  it('ignores ordinary page loads', () => {
    expect(
      unwrap(controller.consumeLocation({ pathname: '/', search: '' }, (u) => replaced.push(u))),
    ).toBeNull();
    expect(replaced).toEqual([]);
    expect(controller.pending()).toBeNull();
  });

  it('works with a LIVE location: cleaning the address bar must not lose the query', () => {
    // window.location changes as soon as history.replaceState runs; a plain snapshot object hid this bug.
    const live = { pathname: '/share-target', search: shareSearch };
    const result = unwrap(
      controller.consumeLocation(live, (url) => {
        live.pathname = url;
        live.search = '';
      }),
    );
    expect(result?.title).toBe('Pumuckl');
    expect(controller.pending()?.parsed.videoId).toBe(ID);
    expect(live.pathname).toBe('/');
  });

  it('stores a shared link, notifies listeners and cleans the address bar', () => {
    const seen = vi.fn();
    controller.onPending(seen);
    const result = unwrap(
      controller.consumeLocation({ pathname: '/share-target', search: shareSearch }, (u) =>
        replaced.push(u),
      ),
    );
    expect(result?.title).toBe('Pumuckl');
    expect(controller.pending()?.parsed.videoId).toBe(ID);
    expect(replaced).toEqual(['/']);
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pumuckl' }));
  });

  it('does nothing (but still cleans the URL) when sharing is switched off', () => {
    enabled = false;
    expect(
      unwrap(
        controller.consumeLocation({ pathname: '/share-target', search: shareSearch }, (u) =>
          replaced.push(u),
        ),
      ),
    ).toBeNull();
    expect(controller.pending()).toBeNull();
    expect(replaced).toEqual(['/']);
  });

  it('returns a friendly error for an unusable link and keeps nothing pending', () => {
    const result = controller.consumeLocation(
      { pathname: '/share-target', search: '?url=https%3A%2F%2Fevil.example%2F' },
      (u) => replaced.push(u),
    );
    expect(errorCode(result)).toBe('ERR_YT_INVALID_URL');
    expect(controller.pending()).toBeNull();
    expect(replaced).toEqual(['/']);
  });
});

describe('ShareController.assignTo', () => {
  beforeEach(() => {
    controller.consumeLocation({ pathname: '/share-target', search: shareSearch }, () => undefined);
  });

  it('creates the mapping for the scanned tag and clears the pending share', async () => {
    unwrap(await controller.assignTo('uid:04AABBCCDDEEFF'));
    expect(created).toEqual([
      {
        tagKey: 'uid:04AABBCCDDEEFF',
        label: 'Pumuckl',
        action: { type: 'youtube_video', videoId: ID, startSeconds: null, openMode: 'native_app' },
      },
    ]);
    expect(controller.pending()).toBeNull();
  });

  it('uses the service name as label when no title was shared', async () => {
    controller.consumeLocation(
      {
        pathname: '/share-target',
        search: `?url=${encodeURIComponent(`https://music.youtube.com/watch?v=${ID}`)}`,
      },
      () => undefined,
    );
    await controller.assignTo('uid:04AABBCCDDEEFF');
    expect(created[0]?.label).toBe('YouTube Music');
    controller.consumeLocation(
      { pathname: '/share-target', search: `?url=${encodeURIComponent(`https://youtu.be/${ID}`)}` },
      () => undefined,
    );
    await controller.assignTo('uid:04AABBCCDDEE00');
    expect(created[1]?.label).toBe('YouTube');
  });

  it('keeps the share pending when the mapping cannot be created (e.g. tag already mapped)', async () => {
    createResult = err(createError('ERR_CONFIG_SCHEMA_INVALID', 'tag already mapped'));
    expect(errorCode(await controller.assignTo('uid:04AABBCCDDEEFF'))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(controller.pending()).not.toBeNull();
  });

  it('fails without a pending share', async () => {
    controller.clear();
    expect(errorCode(await controller.assignTo('uid:04AABBCCDDEEFF'))).toBe('ERR_YT_INVALID_URL');
    expect(created).toEqual([]);
  });

  it('clear() drops the share and supports unsubscribe', () => {
    const seen = vi.fn();
    const off = controller.onPending(seen);
    controller.clear();
    off();
    controller.clear();
    expect(controller.pending()).toBeNull();
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
