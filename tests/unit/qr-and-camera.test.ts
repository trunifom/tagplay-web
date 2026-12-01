import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCamera } from '../../src/adapters/camera';
import type {
  CameraLike,
  MediaDevicesLike,
  MediaStreamLike,
  VideoLike,
} from '../../src/adapters/camera';
import { QrBarcodeAdapter } from '../../src/adapters/qr-barcode-adapter';
import type { BarcodeDetectorLike, QrSettings } from '../../src/adapters/qr-barcode-adapter';
import { detectBrowserCapabilities } from '../../src/adapters/browser-capabilities';
import { parseTagplayQr } from '../../src/domain/nfc/qr';
import type { TagPlayError } from '../../src/domain/errors';
import type { TagInputEvent } from '../../src/domain/nfc/tag-input';
import { errorCode } from './db-helper';

describe('parseTagplayQr', () => {
  it('extracts and upper-cases the UID of a TagPlay QR code', () => {
    expect(parseTagplayQr('tagplay://uid/E004035012345678')).toBe('E004035012345678');
    expect(parseTagplayQr('tagplay://uid/04aabbccddeeff')).toBe('04AABBCCDDEEFF');
    expect(parseTagplayQr('  tagplay://uid/1A2B3C4D \n')).toBe('1A2B3C4D');
  });

  it('rejects everything else', () => {
    for (const value of [
      '',
      'https://example.org',
      'tagplay://uid/',
      'tagplay://uid/XYZ12345',
      'tagplay://uid/1A2B3C', // too short (3 bytes)
      'tagplay://uid/1A2B3C4D5', // odd number of hex digits
      'tagplay://uid/' + 'AB'.repeat(11), // too long
      'tagplay://other/1A2B3C4D',
      'TAGPLAY://uid/1A2B3C4D',
      'javascript:alert(1)',
      'tagplay://uid/1A2B3C4D/extra',
    ]) {
      expect(parseTagplayQr(value), value).toBeNull();
    }
  });
});

describe('createCamera', () => {
  function setup(): {
    video: VideoLike;
    stream: MediaStreamLike;
    stopped: number[];
    getUserMedia: ReturnType<typeof vi.fn<MediaDevicesLike['getUserMedia']>>;
  } {
    const stopped: number[] = [];
    const stream: MediaStreamLike = {
      getTracks: () => [{ stop: () => stopped.push(1) }, { stop: () => stopped.push(2) }],
    };
    const video: VideoLike = { srcObject: null, play: vi.fn(async () => undefined) };
    return { video, stream, stopped, getUserMedia: vi.fn(async () => stream) };
  }

  it('asks for the rear camera, video only, and starts the preview', async () => {
    const { video, stream, getUserMedia } = setup();
    const camera = createCamera(video, { getUserMedia });
    await camera.start();
    expect(getUserMedia).toHaveBeenCalledWith({
      video: { facingMode: 'environment' },
      audio: false,
    });
    expect(video.srcObject).toBe(stream);
    expect(video.play).toHaveBeenCalledOnce();
    expect(camera.source).toBe(video);
  });

  it('a second start() releases the first stream, so the camera light cannot stay on', async () => {
    const { video, stopped, getUserMedia } = setup();
    const camera = createCamera(video, { getUserMedia });
    await camera.start();
    await camera.start();
    expect(stopped).toEqual([1, 2]); // the first stream was stopped
    camera.stop();
    expect(stopped).toEqual([1, 2, 1, 2]);
  });

  it('stop() releases every track and clears the preview (idempotent)', async () => {
    const { video, stopped, getUserMedia } = setup();
    const camera = createCamera(video, { getUserMedia });
    await camera.start();
    camera.stop();
    camera.stop();
    expect(stopped).toEqual([1, 2]);
    expect(video.srcObject).toBeNull();
  });

  it('stop() before start() is harmless', () => {
    const { video, getUserMedia } = setup();
    expect(() => createCamera(video, { getUserMedia }).stop()).not.toThrow();
  });

  it('propagates a permission error from getUserMedia', async () => {
    const { video } = setup();
    const camera = createCamera(video, {
      getUserMedia: async () => {
        throw new DOMException('denied', 'NotAllowedError');
      },
    });
    await expect(camera.start()).rejects.toMatchObject({ name: 'NotAllowedError' });
  });

  it('releases the stream when play() fails, so the camera indicator never stays on', async () => {
    const { video, stopped, getUserMedia } = setup();
    video.play = vi.fn(async () => {
      throw new DOMException('autoplay blocked', 'NotAllowedError');
    });
    const camera = createCamera(video, { getUserMedia });
    await expect(camera.start()).rejects.toThrow();
    expect(stopped).toEqual([1, 2]);
    expect(video.srcObject).toBeNull();
  });
});

describe('QrBarcodeAdapter', () => {
  let settings: QrSettings;
  let detect: ReturnType<typeof vi.fn<(source: unknown) => Promise<Array<{ rawValue: string }>>>>;
  let camera: CameraLike & { started: number; stopped: number; startError: Error | null };
  let formatsSeen: Array<readonly string[]>;
  let tick: (() => void) | null;
  let intervalMs: number | null;
  let cleared: unknown[];
  let events: TagInputEvent[];
  let ignored: string[];
  let issues: TagPlayError[];
  let adapter: QrBarcodeAdapter;

  const build = (
    overrides: Partial<ConstructorParameters<typeof QrBarcodeAdapter>[0]> = {},
  ): QrBarcodeAdapter =>
    new QrBarcodeAdapter({
      createDetector: (formats) => {
        formatsSeen.push(formats);
        const detector: BarcodeDetectorLike = { detect };
        return detector;
      },
      camera,
      getSettings: () => settings,
      setIntervalFn: (task, ms) => {
        tick = task;
        intervalMs = ms;
        return 'timer-1';
      },
      clearIntervalFn: (handle) => cleared.push(handle),
      onIgnored: (raw) => ignored.push(raw),
      onIssue: (issue) => issues.push(issue),
      ...overrides,
    });

  const runTick = async (): Promise<void> => {
    tick?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  it('concurrent start() calls share one camera start and one timer (double tap)', async () => {
    adapter = build();
    const [a, b] = await Promise.all([adapter.start(), adapter.start()]);
    expect(a.ok && b.ok).toBe(true);
    expect(camera.started).toBe(1);
    adapter.stop();
    expect(cleared).toEqual(['timer-1']);
    expect(camera.stopped).toBeGreaterThan(0);
  });

  it('stop() while the camera is still starting wins: nothing keeps running', async () => {
    adapter = build();
    const pending = adapter.start();
    adapter.stop();
    expect((await pending).ok).toBe(true);
    expect(adapter.isActive()).toBe(false);
    expect(tick).toBeNull(); // no interval was created
    expect(camera.stopped).toBeGreaterThan(0);
  });

  it('a code found after stop() is not reported', async () => {
    let finish: (codes: Array<{ rawValue: string }>) => void = () => undefined;
    detect.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    adapter = build();
    adapter.onEvent((event) => events.push(event));
    await adapter.start();
    tick?.();
    adapter.stop();
    finish([{ rawValue: 'tagplay://uid/1A2B3C4D' }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(events).toEqual([]);
  });

  beforeEach(() => {
    settings = { qrScanIntervalMs: 250, qrFormats: ['qr_code'] };
    detect = vi.fn(async () => []);
    camera = {
      started: 0,
      stopped: 0,
      startError: null,
      source: { fake: 'video' },
      start() {
        this.started += 1;
        return this.startError === null ? Promise.resolve() : Promise.reject(this.startError);
      },
      stop() {
        this.stopped += 1;
      },
    };
    formatsSeen = [];
    tick = null;
    intervalMs = null;
    cleared = [];
    events = [];
    ignored = [];
    issues = [];
    adapter = build();
    adapter.onEvent((event) => events.push(event));
  });

  it('is supported only with detector and camera', () => {
    expect(adapter.isSupported()).toBe(true);
    expect(build({ createDetector: undefined }).isSupported()).toBe(false);
    expect(build({ camera: undefined }).isSupported()).toBe(false);
    expect(adapter.kind).toBe('qr');
  });

  it('refuses to start without BarcodeDetector or camera', async () => {
    expect(errorCode(await build({ createDetector: undefined }).start())).toBe(
      'ERR_NFC_UNSUPPORTED',
    );
    expect(errorCode(await build({ camera: undefined }).start())).toBe('ERR_NFC_UNSUPPORTED');
  });

  it('starts the camera, creates the detector with the configured formats and polls at the configured interval', async () => {
    settings = { qrScanIntervalMs: 400, qrFormats: ['qr_code', 'data_matrix'] };
    expect((await adapter.start()).ok).toBe(true);
    expect(camera.started).toBe(1);
    expect(formatsSeen).toEqual([['qr_code', 'data_matrix']]);
    expect(intervalMs).toBe(400);
    expect(adapter.isActive()).toBe(true);
  });

  it('start() is idempotent', async () => {
    await adapter.start();
    await adapter.start();
    expect(camera.started).toBe(1);
  });

  it('maps camera failures: permission denied, no camera, anything else', async () => {
    const attempt = async (error: Error): Promise<string | null> => {
      camera.startError = error;
      const a = build();
      return errorCode(await a.start());
    };
    expect(await attempt(new DOMException('no', 'NotAllowedError'))).toBe(
      'ERR_NFC_PERMISSION_DENIED',
    );
    expect(await attempt(new DOMException('no camera', 'NotSupportedError'))).toBe(
      'ERR_NFC_UNSUPPORTED',
    );
    expect(await attempt(new Error('x'))).toBe('ERR_NFC_UNSUPPORTED');
    expect(camera.stopped).toBe(3); // the camera is released after every failed start
    expect(adapter.isActive()).toBe(false);
  });

  it('maps an exception from the detector constructor', async () => {
    const failing = build({
      createDetector: () => {
        throw new Error('formats not supported');
      },
    });
    expect(errorCode(await failing.start())).toBe('ERR_NFC_UNSUPPORTED');
    expect(camera.stopped).toBe(1);
  });

  it('emits a tag event for each TagPlay QR code in the frame', async () => {
    detect.mockResolvedValueOnce([
      { rawValue: 'tagplay://uid/04aabbccddeeff' },
      { rawValue: 'tagplay://uid/1A2B3C4D' },
    ]);
    await adapter.start();
    await runTick();
    expect(detect).toHaveBeenCalledWith(camera.source);
    expect(events).toEqual([
      { type: 'tag', source: 'qr', uid: '04AABBCCDDEEFF' },
      { type: 'tag', source: 'qr', uid: '1A2B3C4D' },
    ]);
  });

  it('ignores foreign QR codes (reports them to the hook, emits nothing)', async () => {
    detect.mockResolvedValueOnce([{ rawValue: 'https://example.org/menu' }]);
    await adapter.start();
    await runTick();
    expect(events).toEqual([]);
    expect(ignored).toEqual(['https://example.org/menu']);
  });

  it('works without an onIgnored hook', async () => {
    const quiet = build({ onIgnored: undefined });
    detect.mockResolvedValueOnce([{ rawValue: 'foreign' }]);
    await quiet.start();
    await runTick();
    expect(events).toEqual([]);
  });

  it('passes repeated detections on (debouncing is the pipeline job)', async () => {
    detect.mockResolvedValue([{ rawValue: 'tagplay://uid/1A2B3C4D' }]);
    await adapter.start();
    await runTick();
    await runTick();
    expect(events).toHaveLength(2);
  });

  it('skips a tick while the previous detection is still running', async () => {
    let finish: (codes: Array<{ rawValue: string }>) => void = () => undefined;
    detect.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    await adapter.start();
    tick?.();
    tick?.(); // busy: ignored
    expect(detect).toHaveBeenCalledTimes(1);
    finish([]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    tick?.();
    expect(detect).toHaveBeenCalledTimes(2);
  });

  it('reports a failing frame as an error event and keeps scanning', async () => {
    detect
      .mockRejectedValueOnce(new Error('decoder crashed'))
      .mockResolvedValueOnce([{ rawValue: 'tagplay://uid/1A2B3C4D' }]);
    await adapter.start();
    await runTick();
    await runTick();
    expect(events.map((e) => e.type)).toEqual(['error', 'tag']);
  });

  it('reports the same frame error once instead of on every tick, and again after a good frame', async () => {
    detect
      .mockRejectedValueOnce(new Error('decoder crashed'))
      .mockRejectedValueOnce(new Error('decoder crashed'))
      .mockRejectedValueOnce(new Error('decoder crashed'))
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('decoder crashed'));
    await adapter.start();
    for (let i = 0; i < 5; i += 1) await runTick();
    expect(events.map((e) => e.type)).toEqual(['error', 'error']); // first failure, and the one after a good frame
  });

  it('reports a different error again, and a restart makes the same error news again', async () => {
    const denied = (): DOMException => new DOMException('no', 'NotAllowedError'); // another error code
    detect
      .mockRejectedValueOnce(new Error('decoder crashed'))
      .mockRejectedValueOnce(denied())
      .mockRejectedValueOnce(denied());
    await adapter.start();
    await runTick();
    await runTick();
    await runTick();
    expect(events.map((e) => e.type)).toEqual(['error', 'error']);
    adapter.stop();
    detect.mockRejectedValueOnce(denied());
    await adapter.start();
    await runTick();
    expect(events.map((e) => e.type)).toEqual(['error', 'error', 'error']);
  });

  it('a start() asked for after a stop() during a pending start really starts again', async () => {
    adapter = build();
    const first = adapter.start();
    adapter.stop(); // wins for the first start
    const second = adapter.start(); // must not just get the result of the stopped start
    expect((await first).ok).toBe(true);
    expect((await second).ok).toBe(true);
    expect(adapter.isActive()).toBe(true);
    expect(camera.started).toBe(2);
  });

  it('stop() clears the timer, releases the camera and ignores late ticks', async () => {
    await adapter.start();
    adapter.stop();
    expect(cleared).toEqual(['timer-1']);
    expect(camera.stopped).toBe(1);
    expect(adapter.isActive()).toBe(false);
    detect.mockResolvedValue([{ rawValue: 'tagplay://uid/1A2B3C4D' }]);
    await runTick(); // a tick that was already queued must not emit
    expect(events).toEqual([]);
    adapter.stop(); // idempotent
    expect(camera.stopped).toBe(1);
  });

  it('can be restarted after stop()', async () => {
    await adapter.start();
    adapter.stop();
    expect((await adapter.start()).ok).toBe(true);
    expect(camera.started).toBe(2);
  });

  it('uses real timers by default and cleans them up', async () => {
    const real = new QrBarcodeAdapter({
      createDetector: () => ({ detect: async () => [{ rawValue: 'tagplay://uid/1A2B3C4D' }] }),
      camera,
      getSettings: () => ({ qrScanIntervalMs: 20, qrFormats: ['qr_code'] }),
    });
    const seen: TagInputEvent[] = [];
    real.onEvent((e) => seen.push(e));
    await real.start();
    await new Promise((resolve) => setTimeout(resolve, 80));
    real.stop();
    const count = seen.length;
    expect(count).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(seen.length).toBe(count); // no events after stop()
  });

  it('supports unsubscribe and survives throwing listeners', async () => {
    detect.mockResolvedValueOnce([{ rawValue: 'tagplay://uid/1A2B3C4D' }]);
    adapter.onEvent(() => {
      throw new Error('bug');
    });
    const off = adapter.onEvent(() => undefined);
    off();
    await adapter.start();
    await runTick();
    expect(events).toHaveLength(1);
    expect(issues).toHaveLength(1);
  });
});

describe('detectBrowserCapabilities', () => {
  class FakeReader {}
  class FakeDetector {
    constructor(public options?: { formats?: string[] }) {}
    detect(): Promise<Array<{ rawValue: string }>> {
      return Promise.resolve([]);
    }
  }

  it('reports a fully capable browser', () => {
    const caps = detectBrowserCapabilities({
      NDEFReader: FakeReader as never,
      BarcodeDetector: FakeDetector,
      isSecureContext: true,
      navigator: { mediaDevices: {} },
    });
    expect(caps.createNdefReader?.()).toBeInstanceOf(FakeReader);
    const detector = caps.createBarcodeDetector?.(['qr_code']) as unknown as FakeDetector;
    expect(detector.options).toEqual({ formats: ['qr_code'] });
    expect(caps.hasCamera).toBe(true);
    expect(caps.isSecureContext).toBe(true);
  });

  it('reports a browser without any of the APIs (e.g. desktop Firefox over http)', () => {
    const caps = detectBrowserCapabilities({});
    expect(caps).toEqual({
      createNdefReader: undefined,
      createBarcodeDetector: undefined,
      hasCamera: false,
      isSecureContext: false,
    });
  });

  it('treats a missing navigator.mediaDevices as no camera', () => {
    expect(detectBrowserCapabilities({ navigator: {} }).hasCamera).toBe(false);
  });
});
