import { describe, expect, it, vi } from 'vitest';
import { createBrowserImageEnv, resizeToCoverDataUri } from '../../src/adapters/image-resize';
import type { CanvasLike, DecodedImage, ImageEnv } from '../../src/adapters/image-resize';
import { OEmbedClient } from '../../src/adapters/oembed-client';
import type { FetchLike } from '../../src/adapters/oembed-client';
import { CoverService } from '../../src/app/cover-service';
import {
  MAX_COVER_DATA_URI_LENGTH,
  fitWithin,
  isValidCoverId,
  parseCoverRef,
  pickCoverFileName,
  storedCoverRef,
  usedCoverIds,
  validateCoverDataUri,
  youtubeCoverRef,
  youtubeThumbnailUrl,
} from '../../src/domain/covers/cover';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { cleanTitle, oembedRequestUrl, parseOembedResponse } from '../../src/domain/youtube/oembed';
import { errorCode, unwrap } from './db-helper';
import { makeMapping } from './factories';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('cover references', () => {
  it('parses stored and YouTube references and rejects everything else', () => {
    expect(parseCoverRef('cover:abcd-1234')).toEqual({ kind: 'stored', id: 'abcd-1234' });
    expect(parseCoverRef('yt:dQw4w9WgXcQ')).toEqual({ kind: 'youtube', videoId: 'dQw4w9WgXcQ' });
    for (const bad of [
      'cover:x',
      'cover:../etc',
      'yt:short',
      'https://x.org/a.png',
      '',
      'cover:',
      null,
      undefined,
    ]) {
      expect(parseCoverRef(bad as never), String(bad)).toBeNull();
    }
    expect(storedCoverRef('abcd-1234')).toBe('cover:abcd-1234');
    expect(youtubeCoverRef('dQw4w9WgXcQ')).toBe('yt:dQw4w9WgXcQ');
    expect(youtubeThumbnailUrl('dQw4w9WgXcQ')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
    expect(isValidCoverId('abcd-1234')).toBe(true);
    expect(isValidCoverId('a b')).toBe(false);
  });

  it('accepts small jpeg/png/webp data URIs only', () => {
    expect(validateCoverDataUri(PNG).ok).toBe(true);
    expect(validateCoverDataUri('data:image/webp;base64,UklGRg==').ok).toBe(true);
    expect(errorCode(validateCoverDataUri('data:image/svg+xml;base64,PHN2Zz4='))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(errorCode(validateCoverDataUri('data:image/png;base64,<script>'))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(errorCode(validateCoverDataUri(42))).toBe('ERR_CONFIG_VALUE_OUT_OF_RANGE');
    expect(
      errorCode(
        validateCoverDataUri(`data:image/png;base64,${'A'.repeat(MAX_COVER_DATA_URI_LENGTH)}`),
      ),
    ).toBe('ERR_CONFIG_VALUE_OUT_OF_RANGE');
  });

  it('scales to fit, never enlarges and keeps at least one pixel', () => {
    expect(fitWithin(1000, 500, 256)).toEqual({ width: 256, height: 128 });
    expect(fitWithin(500, 1000, 256)).toEqual({ width: 128, height: 256 });
    expect(fitWithin(100, 80, 256)).toEqual({ width: 100, height: 80 });
    expect(fitWithin(10000, 1, 256)).toEqual({ width: 256, height: 1 });
    expect(fitWithin(0, 0, 256)).toEqual({ width: 1, height: 1 });
  });

  it('picks the most likely cover file of a folder', () => {
    expect(pickCoverFileName(['01.mp3', 'Cover.JPG', 'folder.png'])).toBe('Cover.JPG');
    expect(pickCoverFileName(['front.jpg', 'folder.jpg'])).toBe('folder.jpg');
    expect(pickCoverFileName(['AlbumArtSmall.jpg', 'album.png'])).toBe('album.png');
    expect(pickCoverFileName(['b.mp3', 'photo.jpg', 'cover.gif', 'cover.txt'])).toBeNull();
    expect(pickCoverFileName([])).toBeNull();
    expect(pickCoverFileName(['b-cover.jpg', 'cover.jpeg', 'cover.png'])).toBe('cover.jpeg');
  });

  it('collects the stored cover ids of visuals', () => {
    const ids = usedCoverIds([
      { coverImageRef: 'cover:abcd-1234' },
      { coverImageRef: 'yt:dQw4w9WgXcQ' },
      { coverImageRef: null },
      null,
      undefined,
      { coverImageRef: 'cover:efgh-5678' },
    ]);
    expect([...ids].sort()).toEqual(['abcd-1234', 'efgh-5678']);
  });
});

describe('oEmbed domain', () => {
  it('builds the request URL for videos (also YouTube Music) and playlists, nothing else', () => {
    expect(oembedRequestUrl({ videoId: 'dQw4w9WgXcQ', playlistId: null })).toBe(
      'https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ',
    );
    expect(oembedRequestUrl({ videoId: null, playlistId: 'PLabcdefghij' })).toContain(
      'playlist%3Flist%3DPLabcdefghij',
    );
    expect(oembedRequestUrl({ videoId: null, playlistId: null })).toBeNull();
  });

  it('cleans titles: controls, whitespace and length', () => {
    expect(cleanTitle('  Hallo\u0000\n  Welt\u007f ')).toBe('Hallo Welt');
    const long = cleanTitle('x'.repeat(200));
    expect(long).toHaveLength(80);
    expect(long.endsWith('…')).toBe(true);
  });

  it('parses an answer and rejects unusable ones', () => {
    expect(parseOembedResponse({ title: ' Lied ', author_name: 'Band' })).toEqual({
      title: 'Lied',
      authorName: 'Band',
    });
    expect(parseOembedResponse({ title: 'Lied' })).toEqual({ title: 'Lied', authorName: null });
    expect(parseOembedResponse({ title: 'Lied', author_name: '  ' })?.authorName).toBeNull();
    for (const bad of [null, 'x', 5, {}, { title: '' }, { title: '   ' }, { title: 3 }]) {
      expect(parseOembedResponse(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe('OEmbedClient', () => {
  const parsed = { videoId: 'dQw4w9WgXcQ', playlistId: null };
  const make = (
    fetchFn: FetchLike,
    overrides: Partial<ConstructorParameters<typeof OEmbedClient>[0]> = {},
  ) =>
    new OEmbedClient({
      fetchFn,
      getSettings: () => ({ enabled: true, timeoutMs: 5000 }),
      ...overrides,
    });
  const answer =
    (body: unknown, ok = true, status = 200) =>
    () =>
      Promise.resolve({ ok, status, json: () => Promise.resolve(body) });

  it('fetches a title without cookies or referrer', async () => {
    const fetchFn = vi.fn<FetchLike>(answer({ title: 'Mein Lied' }));
    const client = make(fetchFn);
    expect(unwrap(await client.fetch(parsed)).title).toBe('Mein Lied');
    expect(fetchFn.mock.calls[0]?.[0]).toContain('www.youtube.com/oembed');
    expect(fetchFn.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    expect(client.isEnabled()).toBe(true);
  });

  it('does nothing when switched off, offline or without an id', async () => {
    const fetchFn = vi.fn<FetchLike>(answer({ title: 'x' }));
    expect(
      errorCode(
        await make(fetchFn, { getSettings: () => ({ enabled: false, timeoutMs: 1 }) }).fetch(
          parsed,
        ),
      ),
    ).toBe('ERR_YT_OEMBED_FAILED');
    expect(errorCode(await make(fetchFn, { isOnline: () => false }).fetch(parsed))).toBe(
      'ERR_YT_OFFLINE',
    );
    expect(errorCode(await make(fetchFn).fetch({ videoId: null, playlistId: null }))).toBe(
      'ERR_YT_OEMBED_FAILED',
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('maps HTTP errors, bad answers, network errors and timeouts to typed errors', async () => {
    expect(errorCode(await make(answer({}, false, 404)).fetch(parsed))).toBe(
      'ERR_YT_OEMBED_FAILED',
    );
    expect(errorCode(await make(answer({ nothing: 1 })).fetch(parsed))).toBe(
      'ERR_YT_OEMBED_FAILED',
    );
    expect(
      errorCode(await make(() => Promise.reject(new TypeError('Failed to fetch'))).fetch(parsed)),
    ).toBe('ERR_YT_OFFLINE');
    expect(errorCode(await make(() => Promise.reject(new Error('boom'))).fetch(parsed))).toBe(
      'ERR_YT_OEMBED_FAILED',
    );
    expect(errorCode(await make(() => Promise.reject(new Error('plain text'))).fetch(parsed))).toBe(
      'ERR_YT_OEMBED_FAILED',
    );
  });

  it('aborts after the timeout and clears the timer', async () => {
    let fire: () => void = () => undefined;
    const cleared: unknown[] = [];
    const fetchFn: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    const client = make(fetchFn, {
      setTimeoutFn: (task) => {
        fire = task;
        return 'timer';
      },
      clearTimeoutFn: (handle) => cleared.push(handle),
    });
    const pending = client.fetch(parsed);
    fire();
    expect(errorCode(await pending)).toBe('ERR_YT_OEMBED_FAILED');
    expect(cleared).toEqual(['timer']);
  });

  it('uses the real timers when none are injected', async () => {
    expect(unwrap(await make(answer({ title: 'Echt' })).fetch(parsed)).title).toBe('Echt');
  });
});

describe('resizeToCoverDataUri', () => {
  const options = { maxEdgePx: 256, jpegQuality: 0.82 };
  function fakeEnv(
    opts: { width?: number; height?: number; decodeError?: boolean; sizes?: number[] } = {},
  ) {
    const drawn: Array<[number, number]> = [];
    const qualities: number[] = [];
    let closed = 0;
    let call = 0;
    const image: DecodedImage = {
      width: opts.width ?? 1024,
      height: opts.height ?? 512,
      close: () => (closed += 1),
    };
    const canvas: CanvasLike = {
      fill: vi.fn(),
      drawImage: (_image, w, h) => drawn.push([w, h]),
      toDataUrl: (_type, quality) => {
        qualities.push(quality);
        const length =
          (opts.sizes ?? [1000])[Math.min(call, (opts.sizes ?? [1000]).length - 1)] ?? 1000;
        call += 1;
        return `data:image/jpeg;base64,${'A'.repeat(length)}`;
      },
    };
    const env: ImageEnv = {
      decode: () =>
        opts.decodeError ? Promise.reject(new Error('bad image')) : Promise.resolve(image),
      createCanvas: () => canvas,
    };
    return { env, drawn, qualities, closed: () => closed, canvas };
  }
  const png = new Blob([new Uint8Array(10)], { type: 'image/png' });

  it('scales down, fills a white background, frees the image and returns a valid data URI', async () => {
    const f = fakeEnv();
    const uri = unwrap(await resizeToCoverDataUri(png, f.env, options));
    expect(uri.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect(f.drawn).toEqual([[256, 128]]);
    expect(f.canvas.fill).toHaveBeenCalledWith('#ffffff');
    expect(f.closed()).toBe(1);
  });

  it('lowers the quality step by step while the result is too large', async () => {
    const f = fakeEnv({ sizes: [MAX_COVER_DATA_URI_LENGTH, MAX_COVER_DATA_URI_LENGTH, 5000] });
    expect((await resizeToCoverDataUri(png, f.env, options)).ok).toBe(true);
    expect(f.qualities.length).toBe(3);
    expect(f.qualities[0]).toBeCloseTo(0.82);
    expect(f.qualities[1]).toBeCloseTo(0.62);
    expect(f.qualities[2]).toBeCloseTo(0.42);
  });

  it('gives up with a typed error when even the lowest quality is too large', async () => {
    const f = fakeEnv({ sizes: [MAX_COVER_DATA_URI_LENGTH] });
    expect(errorCode(await resizeToCoverDataUri(png, f.env, options))).toBe(
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    );
    expect(f.closed()).toBe(1);
  });

  it('refuses non-images, huge files and undecodable files', async () => {
    const f = fakeEnv();
    expect(
      errorCode(
        await resizeToCoverDataUri(new Blob(['x'], { type: 'text/plain' }), f.env, options),
      ),
    ).toBe('ERR_MEDIA_CODEC_UNSUPPORTED');
    expect(errorCode(await resizeToCoverDataUri(new Blob(['x']), f.env, options))).toBe(
      'ERR_MEDIA_CODEC_UNSUPPORTED',
    );
    const big = { type: 'image/png', size: 26 * 1024 * 1024 } as Blob;
    expect(errorCode(await resizeToCoverDataUri(big, f.env, options))).toBe(
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    );
    expect(
      errorCode(await resizeToCoverDataUri(png, fakeEnv({ decodeError: true }).env, options)),
    ).toBe('ERR_MEDIA_CODEC_UNSUPPORTED');
  });

  it('describes a decode failure that is not an Error', async () => {
    const env: ImageEnv = {
      decode: () => Promise.reject(new Error('nope')),
      createCanvas: () => fakeEnv().canvas,
    };
    expect(errorCode(await resizeToCoverDataUri(png, env, options))).toBe(
      'ERR_MEDIA_CODEC_UNSUPPORTED',
    );
  });
});

describe('CoverService', () => {
  function setup(
    overrides: { settings?: { youtubeThumbnails: boolean; fetchMetadata: boolean } } = {},
  ) {
    const store = new Map<string, string>();
    let next = 0;
    const covers = {
      add: vi.fn((dataUri: string) => {
        next += 1;
        const id = `cover-${String(next).padStart(4, '0')}`;
        store.set(id, dataUri);
        return Promise.resolve(ok(id) as Result<string>);
      }),
      get: vi.fn((id: string) =>
        Promise.resolve(ok(store.get(id) ?? null) as Result<string | null>),
      ),
      removeUnused: vi.fn((used: ReadonlySet<string>) => {
        let removed = 0;
        for (const id of [...store.keys()])
          if (!used.has(id)) {
            store.delete(id);
            removed += 1;
          }
        return Promise.resolve(ok(removed) as Result<number>);
      }),
    };
    let mappings = [] as ReturnType<typeof makeMapping>[];
    const resize = vi.fn(() => Promise.resolve(ok(PNG) as Result<string>));
    const service = new CoverService({
      covers,
      mappings: { list: () => Promise.resolve(ok(mappings)) },
      resize,
      getSettings: () => overrides.settings ?? { youtubeThumbnails: true, fetchMetadata: true },
    });
    return { service, covers, resize, setMappings: (m: typeof mappings) => (mappings = m), store };
  }

  it('stores an uploaded image and returns its reference; failures are passed on', async () => {
    const s = setup();
    const ref = unwrap(await s.service.addFromFile(new Blob(['x'])));
    expect(ref).toBe('cover:cover-0001');
    s.resize.mockResolvedValueOnce(err(createError('ERR_MEDIA_CODEC_UNSUPPORTED')));
    expect(errorCode(await s.service.addFromFile(new Blob(['x'])))).toBe(
      'ERR_MEDIA_CODEC_UNSUPPORTED',
    );
    s.covers.add.mockResolvedValueOnce(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    expect(errorCode(await s.service.addFromFile(new Blob(['x'])))).toBe(
      'ERR_STORAGE_QUOTA_EXCEEDED',
    );
  });

  it('resolves stored covers (cached), YouTube thumbnails (only when allowed) and nothing else', async () => {
    const s = setup();
    const ref = unwrap(await s.service.addFromFile(new Blob(['x'])));
    expect(await s.service.resolve(ref)).toBe(PNG);
    expect(await s.service.resolve(ref)).toBe(PNG);
    expect(s.covers.get).toHaveBeenCalledTimes(1); // second read from the cache
    expect(await s.service.resolve('yt:dQw4w9WgXcQ')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
    expect(await s.service.resolve('cover:missing-id')).toBeNull();
    expect(await s.service.resolve(null)).toBeNull();
    expect(await s.service.resolve('nonsense')).toBeNull();
    for (const settings of [
      { youtubeThumbnails: false, fetchMetadata: true },
      { youtubeThumbnails: true, fetchMetadata: false },
    ]) {
      expect(await setup({ settings }).service.resolve('yt:dQw4w9WgXcQ')).toBeNull();
    }
  });

  it('does not cache a failing read', async () => {
    const s = setup();
    s.covers.get.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    expect(await s.service.resolve('cover:abcd-1234')).toBeNull();
    s.store.set('abcd-1234', PNG);
    expect(await s.service.resolve('cover:abcd-1234')).toBe(PNG);
  });

  it('removes covers that no mapping uses and clears the cache', async () => {
    const s = setup();
    const keep = unwrap(await s.service.addFromFile(new Blob(['x'])));
    const drop = unwrap(await s.service.addFromFile(new Blob(['y'])));
    await s.service.resolve(drop);
    s.setMappings([makeMapping({ visual: { icon: '', colorToken: '', coverImageRef: keep } })]);
    expect(unwrap(await s.service.collectGarbage())).toBe(1);
    expect(await s.service.resolve(drop)).toBeNull();
    expect(await s.service.resolve(keep)).toBe(PNG);
    expect(unwrap(await s.service.collectGarbage())).toBe(0);
  });

  it('passes list and cleanup failures on', async () => {
    const s = setup();
    const failing = new CoverService({
      covers: s.covers,
      mappings: { list: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))) },
      resize: s.resize,
      getSettings: () => ({ youtubeThumbnails: true, fetchMetadata: true }),
    });
    expect(errorCode(await failing.collectGarbage())).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('createBrowserImageEnv (with stubbed browser APIs)', () => {
  it('decodes through createImageBitmap and draws on a white-filled canvas', async () => {
    const closed = vi.fn();
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 800, height: 400, close: closed }),
    );
    const calls: string[] = [];
    const context = {
      fillStyle: '',
      fillRect: (...args: number[]) => calls.push(`fillRect:${args.join(',')}`),
      drawImage: (_bitmap: unknown, ...args: number[]) => calls.push(`drawImage:${args.join(',')}`),
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => context,
      toDataURL: (type: string, q: number) => `data:${type};base64,QQ==#${q}`,
    };
    const env = createBrowserImageEnv({ createElement: () => canvas } as unknown as Document);
    const image = await env.decode(new Blob(['x'], { type: 'image/png' }));
    expect([image.width, image.height]).toEqual([800, 400]);
    const target = env.createCanvas(256, 128);
    target.fill('#ffffff');
    target.drawImage(image, 256, 128);
    expect(target.toDataUrl('image/jpeg', 0.8)).toBe('data:image/jpeg;base64,QQ==#0.8');
    expect(calls).toEqual(['fillRect:0,0,256,128', 'drawImage:0,0,256,128']);
    expect(context.fillStyle).toBe('#ffffff');
    image.close();
    expect(closed).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('reports a missing 2D canvas as an error the resize turns into a typed failure', async () => {
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 10, height: 10, close: () => undefined }),
    );
    const env = createBrowserImageEnv({
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    } as unknown as Document);
    const image = await env.decode(new Blob(['x'], { type: 'image/png' }));
    expect(() => env.createCanvas(5, 5)).toThrow('2D canvas');
    image.close();
    vi.unstubAllGlobals();
  });
});
