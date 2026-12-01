import { mapDomError } from '../domain/error-mapper';
import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import { TagInputEmitter } from '../domain/nfc/tag-input';
import type { TagInputKind, TagInputListener, TagInputSource } from '../domain/nfc/tag-input';
import { parseTagplayQr } from '../domain/nfc/qr';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { CameraLike } from './camera';

/** The part of the native `BarcodeDetector` that is used. */
export interface BarcodeDetectorLike {
  detect(source: unknown): Promise<Array<{ rawValue: string }>>;
}

/** Live settings (pwa.input.qr*). */
export interface QrSettings {
  qrScanIntervalMs: number;
  qrFormats: readonly string[];
}

/** Opaque timer handle (a number in browsers, an object in Node); `NonNullable<unknown>` = any non-null value. */
export type IntervalHandle = NonNullable<unknown>;

export interface QrBarcodeAdapterDeps {
  /** `(formats) => new BarcodeDetector({ formats })`, or undefined without BarcodeDetector support. */
  createDetector: ((formats: readonly string[]) => BarcodeDetectorLike) | undefined;
  /** Undefined when the device has no camera API. */
  camera: CameraLike | undefined;
  getSettings: () => QrSettings;
  /** Timer seams (default: window.setInterval / clearInterval). */
  setIntervalFn?: (task: () => void, ms: number) => IntervalHandle;
  clearIntervalFn?: (handle: IntervalHandle) => void;
  /** Called for QR codes that are not TagPlay tags (e.g. for a debug log); they never produce events. */
  onIgnored?: (rawValue: string) => void;
  onIssue?: (issue: TagPlayError) => void;
}

/**
 * Fallback for tags that Web NFC cannot read: print a QR code `tagplay://uid/<HEX>` and scan it with the
 * camera (native BarcodeDetector API, Chrome Android 83+). Frames are polled every `qrScanIntervalMs`.
 * Repeated detections of the same code are intentionally passed on - debouncing is the pipeline's job.
 */
export class QrBarcodeAdapter implements TagInputSource {
  readonly kind: TagInputKind = 'qr';
  private readonly deps: QrBarcodeAdapterDeps;
  private readonly emitter: TagInputEmitter;
  private timer: IntervalHandle | null = null;
  private detector: BarcodeDetectorLike | null = null;
  /** True while a detect() call is running; ticks are skipped meanwhile so slow devices do not pile up. */
  private busy = false;
  /** Code of the last frame error that was reported; the same error is not reported again until a frame works. */
  private lastErrorCode: string | null = null;
  private starting: Promise<Result<void>> | null = null;
  private stopRequested = false;

  constructor(deps: QrBarcodeAdapterDeps) {
    this.deps = deps;
    this.emitter = new TagInputEmitter(deps.onIssue);
  }

  isSupported(): boolean {
    return this.deps.createDetector !== undefined && this.deps.camera !== undefined;
  }

  isActive(): boolean {
    return this.timer !== null;
  }

  onEvent(listener: TagInputListener): () => void {
    return this.emitter.subscribe(listener);
  }

  /** Concurrent calls share one start (a double tap must not leak a camera timer); stop() during it wins. */
  start(): Promise<Result<void>> {
    if (this.timer !== null) return Promise.resolve(ok(undefined));
    if (this.starting !== null) {
      if (!this.stopRequested) return this.starting;
      // A stop() during this start wins for that start; a start asked for afterwards waits and starts again.
      return this.starting.then(() => this.start());
    }
    this.stopRequested = false;
    this.starting = this.begin().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  private async begin(): Promise<Result<void>> {
    const { createDetector, camera } = this.deps;
    if (createDetector === undefined || camera === undefined) {
      return err(createError('ERR_NFC_UNSUPPORTED', 'QR scanning is not available'));
    }
    const settings = this.deps.getSettings();
    try {
      this.detector = createDetector(settings.qrFormats);
      await camera.start();
    } catch (error) {
      // Typical: camera permission denied (NotAllowedError) or no camera (NotFoundError).
      camera.stop();
      this.detector = null;
      return err(mapDomError(error, 'nfc'));
    }
    if (this.stopRequested) {
      camera.stop();
      this.detector = null;
      return ok(undefined);
    }
    const setIntervalFn =
      this.deps.setIntervalFn ?? ((task, ms) => globalThis.setInterval(task, ms));
    this.timer = setIntervalFn(() => {
      void this.tick();
    }, settings.qrScanIntervalMs);
    return ok(undefined);
  }

  stop(): void {
    if (this.starting !== null) this.stopRequested = true;
    this.lastErrorCode = null;
    if (this.timer === null) return;
    const clearIntervalFn =
      this.deps.clearIntervalFn ?? ((handle) => globalThis.clearInterval(handle as number));
    clearIntervalFn(this.timer);
    this.timer = null;
    this.detector = null;
    this.deps.camera?.stop();
  }

  /** One polling step: detect codes in the current frame and report TagPlay codes. */
  private async tick(): Promise<void> {
    const detector = this.detector;
    const camera = this.deps.camera;
    if (this.busy || detector === null || camera === undefined) return;
    this.busy = true;
    try {
      const codes = await detector.detect(camera.source);
      // stop() may have run while the frame was analysed: a code found afterwards must not trigger anything.
      if (this.detector !== detector) return;
      this.lastErrorCode = null; // detection works again: the next failure is news again
      for (const { rawValue } of codes) {
        const uid = parseTagplayQr(rawValue);
        if (uid === null) {
          this.deps.onIgnored?.(rawValue);
        } else {
          this.emitter.emit({ type: 'tag', source: this.kind, uid });
        }
      }
    } catch (error) {
      // A failing frame does not stop scanning; the next tick tries again. A detector that fails on every frame
      // (a few ticks a second) must not flood the screen and the diagnostic log: the same error is reported once
      // until a frame works again.
      const mapped = mapDomError(error, 'nfc');
      if (mapped.code !== this.lastErrorCode) {
        this.lastErrorCode = mapped.code;
        this.emitter.emit({ type: 'error', source: this.kind, error: mapped });
      }
    } finally {
      this.busy = false;
    }
  }
}
