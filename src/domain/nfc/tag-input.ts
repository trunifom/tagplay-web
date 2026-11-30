import { createError } from '../errors';
import type { TagPlayError } from '../errors';
import type { Result } from '../result';

/** Where a tag reading came from. */
export type TagInputKind = 'web_nfc' | 'simulator' | 'qr';

/**
 * Everything an input source can report. Sources only describe what they observed; normalising the UID,
 * blocking random UIDs, debouncing and the lookup happen in the ScanPipeline.
 */
export type TagInputEvent =
  /** A tag (or QR code) was read. `uid` is the raw value as delivered by the platform. */
  | {
      type: 'tag';
      source: TagInputKind;
      uid: string;
      techList?: readonly string[];
      isRawAndroidBytes?: boolean;
    }
  /** The tag left the reader (only sources that can observe this, e.g. the simulator). */
  | { type: 'tag_lost'; source: TagInputKind }
  /** The source failed or read something unusable (e.g. Web NFC `readingerror` on a non-NDEF tag). */
  | { type: 'error'; source: TagInputKind; error: TagPlayError };

export type TagInputListener = (event: TagInputEvent) => void;

/**
 * Common abstraction over Web NFC, the in-app simulator and the QR fallback (Pflichtenheft 8.1).
 * `start()` must be called from a user gesture (Web NFC and camera access require it).
 */
export interface TagInputSource {
  readonly kind: TagInputKind;
  /** True when this source can work in the current browser/configuration. */
  isSupported(): boolean;
  /** True between a successful start() and stop(). */
  isActive(): boolean;
  /** Starts listening. Never throws: failures are returned as typed errors. */
  start(): Promise<Result<void>>;
  /** Stops listening and releases every resource (idempotent). */
  stop(): void;
  /** Subscribes to events; returns the unsubscribe function. */
  onEvent(listener: TagInputListener): () => void;
}

/**
 * Small event hub shared by all sources. A throwing listener never breaks the others or the source:
 * the failure is reported through `onIssue` (diagnostic hook).
 */
export class TagInputEmitter {
  private readonly listeners = new Set<TagInputListener>();
  private readonly onIssue: ((issue: TagPlayError) => void) | undefined;

  constructor(onIssue?: (issue: TagPlayError) => void) {
    this.onIssue = onIssue;
  }

  subscribe(listener: TagInputListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: TagInputEvent): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch (error) {
        this.onIssue?.(
          createError(
            'ERR_CONFIG_SCHEMA_INVALID',
            `tag input listener failed: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      }
    }
  }
}
