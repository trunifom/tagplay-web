import { mapDomError } from '../domain/error-mapper';
import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import { TagInputEmitter } from '../domain/nfc/tag-input';
import type { TagInputKind, TagInputListener, TagInputSource } from '../domain/nfc/tag-input';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** The part of the Web NFC `NDEFReading` event that is used (only the serial number, never the payload). */
export interface NdefReadingEventLike {
  serialNumber: string;
}

/** The part of `NDEFReader` (an EventTarget) that is used. */
export interface NdefReaderLike {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  addEventListener(type: 'reading', listener: (event: NdefReadingEventLike) => void): void;
  addEventListener(type: 'readingerror', listener: () => void): void;
  removeEventListener(type: 'reading', listener: (event: NdefReadingEventLike) => void): void;
  removeEventListener(type: 'readingerror', listener: () => void): void;
}

export interface WebNfcAdapterDeps {
  /** `() => new NDEFReader()`, or undefined when the browser has no Web NFC. */
  createReader: (() => NdefReaderLike) | undefined;
  /** Web NFC only works in a secure top-level context (HTTPS or localhost). */
  isSecureContext: boolean;
  /** Diagnostic hook for failing listeners. */
  onIssue?: (issue: TagPlayError) => void;
}

/**
 * Reads NDEF tags with the Web NFC API (Chrome on Android, foreground only).
 *
 * - `start()` must run inside a user gesture (a button click) - Chrome refuses otherwise.
 * - Only the serial number is read. Nothing is ever written to a tag (no `write()` call exists here).
 * - A tag that cannot be read as NDEF (hotel cards, Tonies, bank cards) triggers `readingerror`; it is
 *   reported as the friendly ERR_NFC_NON_NDEF_WEB instead of failing silently.
 * - `stop()` aborts the scan via AbortController and detaches every listener.
 */
export class WebNfcAdapter implements TagInputSource {
  readonly kind: TagInputKind = 'web_nfc';
  private readonly deps: WebNfcAdapterDeps;
  private readonly emitter: TagInputEmitter;
  private session: {
    reader: NdefReaderLike;
    controller: AbortController;
    detach: () => void;
  } | null = null;
  /** The start that is currently in flight (shared by concurrent start() calls). */
  private starting: Promise<Result<void>> | null = null;
  /** stop() was called while a start was in flight. */
  private stopRequested = false;

  constructor(deps: WebNfcAdapterDeps) {
    this.deps = deps;
    this.emitter = new TagInputEmitter(deps.onIssue);
  }

  isSupported(): boolean {
    return this.deps.createReader !== undefined && this.deps.isSecureContext;
  }

  isActive(): boolean {
    return this.session !== null;
  }

  onEvent(listener: TagInputListener): () => void {
    return this.emitter.subscribe(listener);
  }

  /**
   * Starts listening. Calls while a start is already in flight share its result (a double tap must not create
   * a second reader whose AbortController would be lost). A stop() during the start wins.
   */
  start(): Promise<Result<void>> {
    if (this.session !== null) return Promise.resolve(ok(undefined)); // already scanning
    if (this.starting !== null) {
      if (!this.stopRequested) return this.starting;
      // stop() was called during this start and it will end without a session. A start asked for after that stop
      // must not get its result ("ok" but nothing scanning): it waits and then starts again.
      return this.starting.then(() => this.start());
    }
    this.stopRequested = false;
    this.starting = this.begin().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  private async begin(): Promise<Result<void>> {
    const createReader = this.deps.createReader;
    if (createReader === undefined || !this.deps.isSecureContext) {
      return err(
        createError(
          'ERR_NFC_UNSUPPORTED',
          createReader === undefined ? 'NDEFReader not available' : 'insecure context',
        ),
      );
    }

    const controller = new AbortController();
    let reader: NdefReaderLike;
    try {
      reader = createReader();
    } catch (error) {
      // Constructing NDEFReader can throw (e.g. blocked by a permissions policy).
      return err(mapDomError(error, 'nfc'));
    }

    const onReading = (event: NdefReadingEventLike): void => {
      this.emitter.emit({ type: 'tag', source: this.kind, uid: event.serialNumber });
    };
    const onReadingError = (): void => {
      // The event carries no payload by design; we only know that this tag is not readable as NDEF.
      this.emitter.emit({
        type: 'error',
        source: this.kind,
        error: createError('ERR_NFC_NON_NDEF_WEB', 'readingerror'),
      });
    };
    reader.addEventListener('reading', onReading);
    reader.addEventListener('readingerror', onReadingError);
    const detach = (): void => {
      reader.removeEventListener('reading', onReading);
      reader.removeEventListener('readingerror', onReadingError);
    };

    try {
      await reader.scan({ signal: controller.signal });
    } catch (error) {
      detach();
      return err(mapDomError(error, 'nfc'));
    }
    if (this.stopRequested) {
      // stop() was called while the permission prompt / scan start was pending: do not keep listening.
      detach();
      controller.abort();
      return ok(undefined);
    }
    this.session = { reader, controller, detach };
    return ok(undefined);
  }

  stop(): void {
    if (this.starting !== null) this.stopRequested = true;
    const session = this.session;
    if (session === null) return;
    this.session = null;
    session.detach();
    session.controller.abort();
  }
}
