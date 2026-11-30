import { describe, expect, it, vi } from 'vitest';
import { classifyFile, mimeTypeFor, shuffled, sortByName } from '../../src/domain/media/library';
import { ensureAccess, queryAccess } from '../../src/domain/media/permission';
import type { PermissionHandle, PermissionState } from '../../src/domain/media/permission';
import {
  baseName,
  extensionOf,
  joinRelativePath,
  splitRelativePath,
} from '../../src/domain/media/path';
import { errorCode, unwrap } from './db-helper';

describe('path helpers', () => {
  it('joins by plain concatenation (never via resolve())', () => {
    expect(joinRelativePath('', 'Hoerspiele')).toBe('Hoerspiele');
    expect(joinRelativePath('Hoerspiele', 'Pumuckl')).toBe('Hoerspiele/Pumuckl');
    expect(joinRelativePath('a/b', 'c.mp3')).toBe('a/b/c.mp3');
  });

  it('splits valid paths into segments (the root is an empty list)', () => {
    expect(unwrap(splitRelativePath('Hoerspiele/Pumuckl/folge_01.mp3'))).toEqual([
      'Hoerspiele',
      'Pumuckl',
      'folge_01.mp3',
    ]);
    expect(unwrap(splitRelativePath('a.mp3'))).toEqual(['a.mp3']);
    expect(unwrap(splitRelativePath(''))).toEqual([]);
  });

  it('rejects anything that could escape the media folder', () => {
    for (const path of [
      '../secret.mp3',
      'a/../b',
      './a',
      'a/./b',
      '/abs/path',
      'a//b',
      'a/',
      'a\\b',
      'a/\0b',
    ]) {
      expect(errorCode(splitRelativePath(path)), path).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    }
  });

  it('extracts base names and lower-case extensions', () => {
    expect(baseName('a/b/c.MP3')).toBe('c.MP3');
    expect(baseName('c.mp3')).toBe('c.mp3');
    expect(extensionOf('Folge 1.MP3')).toBe('mp3');
    expect(extensionOf('archive.tar.gz')).toBe('gz');
    expect(extensionOf('noextension')).toBe('');
    expect(extensionOf('.hidden')).toBe('');
  });
});

describe('classifyFile', () => {
  const settings = { audioExtensions: ['mp3', 'ogg'], videoExtensions: ['mp4'] };

  it('uses the configured extension lists first', () => {
    expect(classifyFile('a.MP3', '', settings)).toBe('audio');
    expect(classifyFile('a.mp4', 'audio/mpeg', settings)).toBe('video'); // the extension wins over the MIME type
  });

  it('falls back to the MIME type for unknown extensions', () => {
    expect(classifyFile('a.xyz', 'audio/x-weird', settings)).toBe('audio');
    expect(classifyFile('a.xyz', 'video/x-weird', settings)).toBe('video');
  });

  it('ignores everything else', () => {
    expect(classifyFile('cover.jpg', 'image/jpeg', settings)).toBeNull();
    expect(classifyFile('notes', 'audio/mpeg', settings)).toBeNull(); // no extension: no guessing
    expect(classifyFile('a.txt', '', settings)).toBeNull();
  });

  it('follows changed settings (live)', () => {
    expect(classifyFile('a.flac', '', settings)).toBeNull();
    expect(classifyFile('a.flac', '', { ...settings, audioExtensions: ['flac'] })).toBe('audio');
  });
});

describe('sortByName / shuffled', () => {
  const names = ['Folge 10', 'folge 2', 'Folge 1', 'Äpfel'].map((name) => ({ name }));

  it('sorts naturally and case-insensitively', () => {
    expect(sortByName(names, 'name').map((n) => n.name)).toEqual([
      'Äpfel',
      'Folge 1',
      'folge 2',
      'Folge 10',
    ]);
  });

  it('sorts descending', () => {
    expect(sortByName(names, 'name_desc').map((n) => n.name)).toEqual([
      'Folge 10',
      'folge 2',
      'Folge 1',
      'Äpfel',
    ]);
  });

  it('treats unknown sort modes (from foreign backups) as ascending and never mutates the input', () => {
    const copy = [...names];
    expect(sortByName(names, 'by_magic')[0]?.name).toBe('Äpfel');
    expect(names).toEqual(copy);
  });

  it('shuffles deterministically with an injected random source and keeps all items', () => {
    const items = [1, 2, 3, 4, 5];
    const result = shuffled(items, () => 0); // always picks index 0
    expect([...result].sort()).toEqual(items);
    expect(result).not.toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
    expect(shuffled([], () => 0.5)).toEqual([]);
    expect(shuffled([7], () => 0.5)).toEqual([7]);
  });
});

describe('queryAccess / ensureAccess (read-only permission state machine)', () => {
  const handle = (
    state: PermissionState,
    requestAnswer: PermissionState = 'granted',
  ): PermissionHandle & { query: ReturnType<typeof vi.fn>; request: ReturnType<typeof vi.fn> } => {
    const query = vi.fn(async () => state);
    const request = vi.fn(async () => requestAnswer);
    return { queryPermission: query, requestPermission: request, query, request };
  };

  it('always asks for read mode only', async () => {
    const h = handle('prompt');
    await ensureAccess(h, { requestIfNeeded: true });
    expect(h.query).toHaveBeenCalledWith({ mode: 'read' });
    expect(h.request).toHaveBeenCalledWith({ mode: 'read' });
  });

  it('reports the current state', async () => {
    expect(unwrap(await queryAccess(handle('granted')))).toBe('granted');
    expect(unwrap(await queryAccess(handle('prompt')))).toBe('prompt');
    expect(unwrap(await queryAccess({}))).toBe('unsupported');
  });

  it('granted -> ok without prompting', async () => {
    const h = handle('granted');
    expect((await ensureAccess(h, { requestIfNeeded: true })).ok).toBe(true);
    expect(h.request).not.toHaveBeenCalled();
  });

  it('handles without a permission API are simply tried', async () => {
    expect((await ensureAccess({}, { requestIfNeeded: false })).ok).toBe(true);
  });

  it('denied -> ERR_MEDIA_PERMISSION_REVOKED and no prompt', async () => {
    const h = handle('denied');
    expect(errorCode(await ensureAccess(h, { requestIfNeeded: true }))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
    expect(h.request).not.toHaveBeenCalled();
  });

  it('prompt without a user gesture -> revoked error so the UI can offer "renew access"', async () => {
    const h = handle('prompt');
    const result = await ensureAccess(h, { requestIfNeeded: false });
    expect(errorCode(result)).toBe('ERR_MEDIA_PERMISSION_REVOKED');
    expect(!result.ok && result.error.technicalDetail).toContain('renewed by the user');
    expect(h.request).not.toHaveBeenCalled();
  });

  it('prompt + request granted -> ok', async () => {
    expect((await ensureAccess(handle('prompt', 'granted'), { requestIfNeeded: true })).ok).toBe(
      true,
    );
  });

  it('prompt + request refused -> revoked error', async () => {
    expect(
      errorCode(await ensureAccess(handle('prompt', 'denied'), { requestIfNeeded: true })),
    ).toBe('ERR_MEDIA_PERMISSION_REVOKED');
    expect(
      errorCode(await ensureAccess(handle('prompt', 'prompt'), { requestIfNeeded: true })),
    ).toBe('ERR_MEDIA_PERMISSION_REVOKED');
  });

  it('prompt without requestPermission support -> revoked error', async () => {
    expect(
      errorCode(
        await ensureAccess({ queryPermission: async () => 'prompt' }, { requestIfNeeded: true }),
      ),
    ).toBe('ERR_MEDIA_PERMISSION_REVOKED');
  });

  it('maps browser exceptions instead of throwing', async () => {
    const failingQuery: PermissionHandle = {
      queryPermission: async () => {
        throw new DOMException('gone', 'NotFoundError');
      },
    };
    expect(errorCode(await queryAccess(failingQuery))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    const failingRequest: PermissionHandle = {
      queryPermission: async () => 'prompt',
      requestPermission: async () => {
        throw new DOMException('no gesture', 'SecurityError');
      },
    };
    expect(errorCode(await ensureAccess(failingRequest, { requestIfNeeded: true }))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
  });
});

describe('mimeTypeFor', () => {
  it('keeps the browser type and derives one from the extension when it is empty', () => {
    expect(mimeTypeFor('a.mp3', 'audio/x-custom', 'audio')).toBe('audio/x-custom');
    expect(mimeTypeFor('a.mp3', '', 'audio')).toBe('audio/mpeg');
    expect(mimeTypeFor('a.MOV', '', 'video')).toBe('video/quicktime');
  });
  it('falls back to a generic wildcard for unknown extensions', () => {
    expect(mimeTypeFor('a.xyz', '', 'audio')).toBe('audio/*');
    expect(mimeTypeFor('noext', '', 'video')).toBe('video/*');
  });
});
