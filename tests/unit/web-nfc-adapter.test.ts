import { describe, expect, it, vi } from 'vitest';
import { WebNfcAdapter } from '../../src/adapters/web-nfc-adapter';
import type { NdefReaderLike, NdefReadingEventLike } from '../../src/adapters/web-nfc-adapter';
import type { TagPlayError } from '../../src/domain/errors';
import type { TagInputEvent } from '../../src/domain/nfc/tag-input';
import { errorCode } from './db-helper';

/**
 * A scriptable stand-in for the browser's NDEFReader. It records listeners and the AbortSignal so tests
 * can check cleanup, and exposes `emit*` helpers to simulate tags.
 */
class FakeNdefReader implements NdefReaderLike {
  signal: AbortSignal | undefined;
  scanCalls = 0;
  scanError: Error | null = null;
  private readonly reading = new Set<(event: NdefReadingEventLike) => void>();
  private readonly readingError = new Set<() => void>();

  scan(options?: { signal?: AbortSignal }): Promise<void> {
    this.scanCalls += 1;
    this.signal = options?.signal;
    return this.scanError === null ? Promise.resolve() : Promise.reject(this.scanError);
  }

  addEventListener(type: 'reading', listener: (event: NdefReadingEventLike) => void): void;
  addEventListener(type: 'readingerror', listener: () => void): void;
  addEventListener(type: string, listener: (event: NdefReadingEventLike) => void): void {
    if (type === 'reading') this.reading.add(listener);
    else this.readingError.add(listener as () => void);
  }

  removeEventListener(type: 'reading', listener: (event: NdefReadingEventLike) => void): void;
  removeEventListener(type: 'readingerror', listener: () => void): void;
  removeEventListener(type: string, listener: (event: NdefReadingEventLike) => void): void {
    if (type === 'reading') this.reading.delete(listener);
    else this.readingError.delete(listener as () => void);
  }

  listenerCount(): number {
    return this.reading.size + this.readingError.size;
  }

  emitReading(serialNumber: string): void {
    for (const listener of [...this.reading]) listener({ serialNumber });
  }

  emitReadingError(): void {
    for (const listener of [...this.readingError]) listener();
  }
}

function setup(overrides: { secure?: boolean; hasReader?: boolean } = {}): {
  adapter: WebNfcAdapter;
  readers: FakeNdefReader[];
  events: TagInputEvent[];
  issues: TagPlayError[];
} {
  const readers: FakeNdefReader[] = [];
  const events: TagInputEvent[] = [];
  const issues: TagPlayError[] = [];
  const adapter = new WebNfcAdapter({
    createReader:
      overrides.hasReader === false
        ? undefined
        : () => {
            const reader = new FakeNdefReader();
            readers.push(reader);
            return reader;
          },
    isSecureContext: overrides.secure ?? true,
    onIssue: (issue) => issues.push(issue),
  });
  adapter.onEvent((event) => events.push(event));
  return { adapter, readers, events, issues };
}

describe('WebNfcAdapter: support detection', () => {
  it('is supported only with NDEFReader in a secure context', () => {
    expect(setup().adapter.isSupported()).toBe(true);
    expect(setup({ hasReader: false }).adapter.isSupported()).toBe(false);
    expect(setup({ secure: false }).adapter.isSupported()).toBe(false);
  });

  it('refuses to start without NDEFReader (ERR_NFC_UNSUPPORTED)', async () => {
    const { adapter } = setup({ hasReader: false });
    const result = await adapter.start();
    expect(errorCode(result)).toBe('ERR_NFC_UNSUPPORTED');
    expect(!result.ok && result.error.technicalDetail).toContain('NDEFReader');
    expect(adapter.isActive()).toBe(false);
  });

  it('refuses to start in an insecure context', async () => {
    const { adapter, readers } = setup({ secure: false });
    const result = await adapter.start();
    expect(errorCode(result)).toBe('ERR_NFC_UNSUPPORTED');
    expect(!result.ok && result.error.technicalDetail).toContain('insecure');
    expect(readers).toHaveLength(0);
  });

  it('reports the web NFC source kind and never offers a write operation', () => {
    const { adapter } = setup();
    expect(adapter.kind).toBe('web_nfc');
    // Guardrail: existing tags are strictly read-only.
    expect('write' in adapter).toBe(false);
  });
});

describe('WebNfcAdapter: scanning', () => {
  it('starts a scan with an AbortSignal and becomes active', async () => {
    const { adapter, readers } = setup();
    expect((await adapter.start()).ok).toBe(true);
    expect(adapter.isActive()).toBe(true);
    expect(readers[0]?.scanCalls).toBe(1);
    expect(readers[0]?.signal?.aborted).toBe(false);
  });

  it('forwards the serial number of every read tag', async () => {
    const { adapter, readers, events } = setup();
    await adapter.start();
    readers[0]?.emitReading('04:85:c8:5a:40:2b:80');
    readers[0]?.emitReading('04:11:22:33:44:55:66');
    expect(events).toEqual([
      { type: 'tag', source: 'web_nfc', uid: '04:85:c8:5a:40:2b:80' },
      { type: 'tag', source: 'web_nfc', uid: '04:11:22:33:44:55:66' },
    ]);
  });

  it('turns readingerror into the friendly non-NDEF error (no payload involved)', async () => {
    const { adapter, readers, events } = setup();
    await adapter.start();
    readers[0]?.emitReadingError();
    expect(events).toHaveLength(1);
    const event = events[0];
    expect(event?.type).toBe('error');
    if (event?.type === 'error') {
      expect(event.error.code).toBe('ERR_NFC_NON_NDEF_WEB');
      expect(event.error.category).toBe('nfc');
      expect(event.error.technicalDetail).toBe('readingerror');
    }
  });

  it('keeps scanning after a readingerror', async () => {
    const { adapter, readers, events } = setup();
    await adapter.start();
    readers[0]?.emitReadingError();
    readers[0]?.emitReading('04:11:22:33:44:55:66');
    expect(events.map((e) => e.type)).toEqual(['error', 'tag']);
  });

  it('start() is idempotent while scanning', async () => {
    const { adapter, readers } = setup();
    await adapter.start();
    expect((await adapter.start()).ok).toBe(true);
    expect(readers).toHaveLength(1);
    expect(readers[0]?.scanCalls).toBe(1);
  });
});

describe('WebNfcAdapter: double start and stop while starting', () => {
  it('concurrent start() calls share one reader (a double tap must not leak a scan)', async () => {
    const { adapter, readers } = setup();
    const [a, b] = await Promise.all([adapter.start(), adapter.start()]);
    expect(a.ok && b.ok).toBe(true);
    expect(readers).toHaveLength(1);
    adapter.stop();
    expect(readers[0]?.signal?.aborted).toBe(true); // the one and only scan can be stopped
  });

  it('a new start works after the previous one finished or failed', async () => {
    const { adapter, readers } = setup();
    await adapter.start();
    adapter.stop();
    await adapter.start();
    expect(readers).toHaveLength(2);
  });

  it('stop() while the scan is still starting wins: nothing stays active', async () => {
    const { adapter, readers } = setup();
    const pending = adapter.start();
    adapter.stop();
    expect((await pending).ok).toBe(true);
    expect(adapter.isActive()).toBe(false);
    expect(readers[0]?.signal?.aborted).toBe(true);
    expect(readers[0]?.listenerCount()).toBe(0);
  });
});

describe('WebNfcAdapter: start asked for right after a stop during a pending start', () => {
  it('really starts again (the second start must not get the result of the stopped one)', async () => {
    const { adapter, readers } = setup();
    const first = adapter.start();
    adapter.stop();
    const second = adapter.start();
    expect((await first).ok).toBe(true);
    expect((await second).ok).toBe(true);
    expect(adapter.isActive()).toBe(true);
    expect(readers).toHaveLength(2);
    expect(readers[0]?.signal?.aborted).toBe(true);
    expect(readers[1]?.signal?.aborted).toBe(false);
  });
});

describe('WebNfcAdapter: stopping', () => {
  it('aborts the scan, detaches all listeners and stops delivering events', async () => {
    const { adapter, readers, events } = setup();
    await adapter.start();
    const reader = readers[0];
    expect(reader?.listenerCount()).toBe(2);

    adapter.stop();

    expect(reader?.signal?.aborted).toBe(true);
    expect(reader?.listenerCount()).toBe(0);
    expect(adapter.isActive()).toBe(false);
    reader?.emitReading('04:11:22:33:44:55:66');
    expect(events).toEqual([]);
  });

  it('stop() is idempotent and safe before start()', async () => {
    const { adapter } = setup();
    adapter.stop();
    await adapter.start();
    adapter.stop();
    adapter.stop();
    expect(adapter.isActive()).toBe(false);
  });

  it('can be restarted after stop() with a fresh reader and signal', async () => {
    const { adapter, readers } = setup();
    await adapter.start();
    adapter.stop();
    await adapter.start();
    expect(readers).toHaveLength(2);
    expect(readers[1]?.signal?.aborted).toBe(false);
  });
});

describe('WebNfcAdapter: scan() failures are mapped to typed errors', () => {
  const cases: Array<[string, string]> = [
    ['NotSupportedError', 'ERR_NFC_UNSUPPORTED'],
    ['InvalidStateError', 'ERR_NFC_UNSUPPORTED'],
    ['NotAllowedError', 'ERR_NFC_PERMISSION_DENIED'],
    ['NotReadableError', 'ERR_NFC_DISABLED'],
  ];
  for (const [name, expected] of cases) {
    it(`${name} -> ${expected}`, async () => {
      const { adapter, readers } = setup();
      // The next reader created by the adapter fails to scan.
      const original = readers.push.bind(readers);
      readers.push = (reader: FakeNdefReader): number => {
        reader.scanError = new DOMException('boom', name);
        return original(reader);
      };
      const result = await adapter.start();
      expect(errorCode(result)).toBe(expected);
      expect(adapter.isActive()).toBe(false);
      expect(readers[0]?.listenerCount()).toBe(0); // no listener leak after a failed start
    });
  }

  it('falls back to ERR_NFC_UNSUPPORTED for unknown errors', async () => {
    const { adapter, readers } = setup();
    const original = readers.push.bind(readers);
    readers.push = (reader: FakeNdefReader): number => {
      reader.scanError = new Error('something else');
      return original(reader);
    };
    expect(errorCode(await adapter.start())).toBe('ERR_NFC_UNSUPPORTED');
  });

  it('allows a retry after a failed start', async () => {
    const { adapter, readers } = setup();
    const original = readers.push.bind(readers);
    let failNext = true;
    readers.push = (reader: FakeNdefReader): number => {
      if (failNext) reader.scanError = new DOMException('denied', 'NotAllowedError');
      return original(reader);
    };
    expect((await adapter.start()).ok).toBe(false);
    failNext = false;
    expect((await adapter.start()).ok).toBe(true);
    expect(adapter.isActive()).toBe(true);
  });

  it('maps an exception from the NDEFReader constructor', async () => {
    const adapter = new WebNfcAdapter({
      createReader: () => {
        throw new DOMException('blocked by permissions policy', 'NotAllowedError');
      },
      isSecureContext: true,
    });
    expect(errorCode(await adapter.start())).toBe('ERR_NFC_PERMISSION_DENIED');
    expect(adapter.isActive()).toBe(false);
  });
});

describe('WebNfcAdapter: listeners', () => {
  it('supports unsubscribe', async () => {
    const { adapter, readers } = setup();
    const extra = vi.fn();
    const off = adapter.onEvent(extra);
    await adapter.start();
    readers[0]?.emitReading('04:11:22:33:44:55:66');
    off();
    readers[0]?.emitReading('04:11:22:33:44:55:66');
    expect(extra).toHaveBeenCalledTimes(1);
  });

  it('isolates a throwing listener and reports it as a typed issue', async () => {
    const { adapter, readers, events, issues } = setup();
    adapter.onEvent(() => {
      throw new Error('listener bug');
    });
    adapter.onEvent(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw 'plain string';
    });
    await adapter.start();
    readers[0]?.emitReading('04:11:22:33:44:55:66');
    expect(events).toHaveLength(1); // the well-behaved listener still got the event
    expect(issues.map((i) => i.technicalDetail)).toEqual([
      expect.stringContaining('listener bug'),
      expect.stringContaining('plain string'),
    ]);
  });
});
