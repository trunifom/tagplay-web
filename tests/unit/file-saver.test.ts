// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { saveTextFile } from '../../src/adapters/file-saver';
import type { SaveFileEnv, WritableLike } from '../../src/adapters/file-saver';
import { errorCode, unwrap } from './db-helper';

/** Builds a fake environment; `calls` records the order of the writable-stream operations. */
function makeEnv(overrides: Partial<SaveFileEnv> = {}, calls: string[] = []): SaveFileEnv {
  const writable: WritableLike = {
    write: async () => {
      calls.push('write');
    },
    close: async () => {
      calls.push('close');
    },
  };
  return {
    showSaveFilePicker: async () => ({ createWritable: async () => writable }),
    document,
    url: { createObjectURL: () => 'blob:fake', revokeObjectURL: vi.fn() },
    defer: (task) => task(),
    ...overrides,
  };
}

describe('saveTextFile with the File System Access save dialog', () => {
  it('writes the content and ALWAYS closes the stream afterwards (flush to disk)', async () => {
    const calls: string[] = [];
    const picker = vi.fn(async () => ({
      createWritable: async (): Promise<WritableLike> => ({
        write: async (data: string) => {
          calls.push(`write:${data}`);
        },
        close: async () => {
          calls.push('close');
        },
      }),
    }));
    const result = await saveTextFile(
      'backup.json',
      '{"a":1}',
      'application/json',
      makeEnv({ showSaveFilePicker: picker }),
    );
    expect(unwrap(result)).toBe('saved');
    expect(calls).toEqual(['write:{"a":1}', 'close']);
    expect(picker).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedName: 'backup.json',
        types: [{ description: 'TagPlay', accept: { 'application/json': ['.json'] } }],
      }),
    );
  });

  it('treats a cancelled dialog as a normal outcome, not an error', async () => {
    const env = makeEnv({
      showSaveFilePicker: async () => {
        throw new DOMException('cancelled', 'AbortError');
      },
    });
    expect(unwrap(await saveTextFile('a.json', '{}', 'application/json', env))).toBe('cancelled');
  });

  it('returns typed errors for write/close failures', async () => {
    const failing = (step: 'write' | 'close'): SaveFileEnv =>
      makeEnv({
        showSaveFilePicker: async () => ({
          createWritable: async () => ({
            write: async () => {
              if (step === 'write') throw new Error('disk full');
            },
            close: async () => {
              if (step === 'close') throw new DOMException('full', 'QuotaExceededError');
            },
          }),
        }),
      });
    expect(
      errorCode(await saveTextFile('a.json', '{}', 'application/json', failing('write'))),
    ).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(
      errorCode(await saveTextFile('a.json', '{}', 'application/json', failing('close'))),
    ).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });

  it('does not treat non-Error throw values as cancellation (falls back to a download)', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const env = makeEnv({
      showSaveFilePicker: async () => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error
        throw 'AbortError';
      },
    });
    expect(unwrap(await saveTextFile('a.json', '{}', 'application/json', env))).toBe('saved');
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('falls back to the download link when the dialog cannot be opened (expired user gesture)', async () => {
    const clicked: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });
    const env = makeEnv({
      showSaveFilePicker: async () => {
        throw new DOMException('must be handling a user gesture', 'SecurityError');
      },
    });
    expect(unwrap(await saveTextFile('b.json', '{}', 'application/json', env))).toBe('saved');
    expect(clicked).toEqual(['b.json']);
    click.mockRestore();
  });

  it('aborts the stream when writing fails, so the file is not left locked', async () => {
    const abort = vi.fn(async () => undefined);
    const env = makeEnv({
      showSaveFilePicker: async () => ({
        createWritable: async () => ({
          write: async () => {
            throw new Error('disk full');
          },
          close: async () => undefined,
          abort,
        }),
      }),
    });
    expect(errorCode(await saveTextFile('a.json', '{}', 'application/json', env))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
    expect(abort).toHaveBeenCalledTimes(1);
  });

  it('keeps the original error when abort itself fails', async () => {
    const env = makeEnv({
      showSaveFilePicker: async () => ({
        createWritable: async () => ({
          write: async () => {
            throw new DOMException('full', 'QuotaExceededError');
          },
          close: async () => undefined,
          abort: async () => {
            throw new Error('abort failed');
          },
        }),
      }),
    });
    expect(errorCode(await saveTextFile('a.json', '{}', 'application/json', env))).toBe(
      'ERR_STORAGE_QUOTA_EXCEEDED',
    );
  });

  it('returns a typed error when the writable cannot be created', async () => {
    const env = makeEnv({
      showSaveFilePicker: async () => ({
        createWritable: async () => {
          throw new DOMException('denied', 'NotAllowedError');
        },
      }),
    });
    expect(await saveTextFile('a.json', '{}', 'application/json', env)).toMatchObject({
      ok: false,
    });
  });
});

describe('saveTextFile download fallback (no showSaveFilePicker)', () => {
  it('clicks a temporary download link and revokes the object URL afterwards', async () => {
    const revoke = vi.fn();
    const clicked: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(`${this.download}|${this.href}`);
    });
    const deferred: Array<() => void> = [];
    const env = makeEnv({
      showSaveFilePicker: undefined,
      url: { createObjectURL: () => 'blob:abc', revokeObjectURL: revoke },
      defer: (task) => deferred.push(task),
    });

    const result = await saveTextFile('tagplay.json', '{}', 'application/json', env);

    expect(unwrap(result)).toBe('saved');
    expect(clicked).toEqual(['tagplay.json|blob:abc']);
    expect(document.querySelector('a[download]')).toBeNull(); // link removed again
    expect(revoke).not.toHaveBeenCalled(); // revoked only after the click was handled
    deferred.forEach((task) => task());
    expect(revoke).toHaveBeenCalledWith('blob:abc');
    click.mockRestore();
  });

  it('uses setTimeout to defer revocation by default', async () => {
    vi.useFakeTimers();
    const revoke = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const env = makeEnv({
      showSaveFilePicker: undefined,
      defer: undefined,
      url: { createObjectURL: () => 'blob:x', revokeObjectURL: revoke },
    });
    await saveTextFile('a.json', '{}', 'application/json', env);
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
    vi.useRealTimers();
  });

  it('returns a typed error when the browser refuses to create the object URL', async () => {
    const env = makeEnv({
      showSaveFilePicker: undefined,
      url: {
        createObjectURL: () => {
          throw new Error('blocked');
        },
        revokeObjectURL: vi.fn(),
      },
    });
    expect(errorCode(await saveTextFile('a.json', '{}', 'application/json', env))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
  });
});
