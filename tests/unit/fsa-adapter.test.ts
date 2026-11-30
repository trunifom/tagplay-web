import { describe, expect, it, vi } from 'vitest';
import {
  pickMediaDirectory,
  readFile,
  resolveDirectory,
  resolveFileHandle,
  scanDirectory,
} from '../../src/adapters/fsa-adapter';
import type { DirectoryHandleLike, ScanSettings } from '../../src/adapters/fsa-adapter';
import { mapDomError } from '../../src/domain/error-mapper';
import { errorCode, unwrap } from './db-helper';
import { directory, file } from './fake-fs';
import type { Tree } from './fake-fs';

const settings: ScanSettings = {
  audioExtensions: ['mp3', 'ogg'],
  videoExtensions: ['mp4'],
  folderScanMaxDepth: 4,
  folderScanMaxFiles: 100,
};

const library: Tree = {
  Hoerspiele: {
    Pumuckl: { 'folge_01.mp3': 'a', 'folge_02.mp3': 'b', 'cover.jpg': 'img' },
    'intro.ogg': 'c',
  },
  Filme: { 'clip.mp4': 'd' },
  'readme.txt': 'text',
  'song.mp3': 'e',
};

describe('pickMediaDirectory', () => {
  it('opens the picker strictly read-only', async () => {
    const root = directory('Medien', {});
    const picker = vi.fn(async () => root);
    expect(unwrap(await pickMediaDirectory(picker))).toBe(root);
    expect(picker).toHaveBeenCalledWith({ mode: 'read' });
  });

  it('treats a closed dialog (AbortError) as a quiet "nothing chosen"', async () => {
    const picker = async (): Promise<DirectoryHandleLike> => {
      throw new DOMException('closed', 'AbortError');
    };
    expect(unwrap(await pickMediaDirectory(picker))).toBeNull();
  });

  it('maps other picker failures (e.g. blocked folder) to typed errors', async () => {
    const picker = async (): Promise<DirectoryHandleLike> => {
      throw new DOMException('system folder', 'SecurityError');
    };
    expect(errorCode(await pickMediaDirectory(picker))).toBe('ERR_MEDIA_PERMISSION_REVOKED');
  });

  it('does not treat non-error throws as cancellation', async () => {
    const picker = async (): Promise<DirectoryHandleLike> => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw 'AbortError';
    };
    expect(errorCode(await pickMediaDirectory(picker))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
  });

  it('reports a browser without showDirectoryPicker as an error (UI hides the button)', async () => {
    expect(errorCode(await pickMediaDirectory(undefined))).toBe('ERR_MEDIA_PICKER_ABORTED');
  });
});

describe('scanDirectory: relative paths are built by concatenation', () => {
  it('finds all media files recursively with their full relative paths', async () => {
    const result = unwrap(await scanDirectory(directory('Medien', library), '', settings));
    expect(result.entries.map((e) => [e.relativePath, e.kind]).sort()).toEqual(
      [
        ['Filme/clip.mp4', 'video'],
        ['Hoerspiele/Pumuckl/folge_01.mp3', 'audio'],
        ['Hoerspiele/Pumuckl/folge_02.mp3', 'audio'],
        ['Hoerspiele/intro.ogg', 'audio'],
        ['song.mp3', 'audio'],
      ].sort(),
    );
    expect(result.truncated).toBe(false);
  });

  it('never calls FileSystemDirectoryHandle.resolve()', async () => {
    const root = directory('Medien', library);
    const resolve = vi.fn();
    (root as unknown as { resolve: typeof resolve }).resolve = resolve;
    await scanDirectory(root, '', settings);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('scans only a sub-folder and keeps the full path prefix', async () => {
    const result = unwrap(
      await scanDirectory(directory('Medien', library), 'Hoerspiele/Pumuckl', settings),
    );
    expect(result.entries.map((e) => e.relativePath)).toEqual([
      'Hoerspiele/Pumuckl/folge_01.mp3',
      'Hoerspiele/Pumuckl/folge_02.mp3',
    ]);
  });

  it('skips non-media files', async () => {
    const result = unwrap(await scanDirectory(directory('Medien', library), '', settings));
    expect(result.entries.some((e) => e.name === 'cover.jpg' || e.name === 'readme.txt')).toBe(
      false,
    );
  });

  it('honours the configured depth limit (pwa.media.folderScanMaxDepth)', async () => {
    const shallow = unwrap(
      await scanDirectory(directory('Medien', library), '', { ...settings, folderScanMaxDepth: 1 }),
    );
    expect(shallow.entries.map((e) => e.relativePath)).toEqual(['song.mp3']);
    const two = unwrap(
      await scanDirectory(directory('Medien', library), '', { ...settings, folderScanMaxDepth: 2 }),
    );
    expect(two.entries.map((e) => e.relativePath).sort()).toEqual([
      'Filme/clip.mp4',
      'Hoerspiele/intro.ogg',
      'song.mp3',
    ]);
  });

  it('stops at folderScanMaxFiles and reports the list as truncated', async () => {
    const result = unwrap(
      await scanDirectory(directory('Medien', library), '', { ...settings, folderScanMaxFiles: 2 }),
    );
    expect(result.entries).toHaveLength(2);
    expect(result.truncated).toBe(true);
  });

  it('follows changed extension settings (live)', async () => {
    const onlyOgg = unwrap(
      await scanDirectory(directory('Medien', library), '', {
        ...settings,
        audioExtensions: ['ogg'],
        videoExtensions: [],
      }),
    );
    expect(onlyOgg.entries.map((e) => e.name)).toEqual(['intro.ogg']);
  });

  it('reports a missing start folder and iteration failures as typed errors', async () => {
    expect(errorCode(await scanDirectory(directory('Medien', library), 'Nope', settings))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    const broken: DirectoryHandleLike = {
      ...directory('Medien', {}),
      // eslint-disable-next-line require-yield
      async *values() {
        throw new DOMException('permission revoked', 'NotAllowedError');
      },
    };
    expect(errorCode(await scanDirectory(broken, '', settings))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
  });

  it('rejects unsafe start paths', async () => {
    expect(errorCode(await scanDirectory(directory('Medien', library), '../etc', settings))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
  });
});

describe('resolveDirectory / resolveFileHandle', () => {
  const root = directory('Medien', library);

  it('resolves nested directories and files segment by segment', async () => {
    const calls: string[] = [];
    const tracked = directory('Medien', library, calls);
    const handle = unwrap(await resolveFileHandle(tracked, 'Hoerspiele/Pumuckl/folge_01.mp3'));
    expect(handle.name).toBe('folge_01.mp3');
    expect(calls).toEqual(['dir:Hoerspiele', 'dir:Pumuckl', 'file:folge_01.mp3']);
    expect(unwrap(await resolveDirectory(root, 'Hoerspiele')).name).toBe('Hoerspiele');
    expect(unwrap(await resolveDirectory(root, '')).name).toBe('Medien');
  });

  it('maps missing entries and kind mismatches to ERR_MEDIA_FILE_NOT_FOUND', async () => {
    expect(errorCode(await resolveFileHandle(root, 'Hoerspiele/missing.mp3'))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    expect(errorCode(await resolveFileHandle(root, 'readme.txt/child.mp3'))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    expect(errorCode(await resolveFileHandle(root, 'Hoerspiele'))).toBe('ERR_MEDIA_FILE_NOT_FOUND'); // a directory, not a file
    expect(errorCode(await resolveDirectory(root, 'song.mp3'))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
  });

  it('rejects path traversal and the media root as a file', async () => {
    expect(errorCode(await resolveFileHandle(root, '../secret.mp3'))).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    expect(errorCode(await resolveFileHandle(root, ''))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(errorCode(await resolveDirectory(root, 'a/../b'))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
  });

  it('maps revoked access while walking', async () => {
    const revoked: DirectoryHandleLike = {
      ...directory('Medien', {}),
      getDirectoryHandle: async () => {
        throw new DOMException('revoked', 'NotAllowedError');
      },
    };
    expect(errorCode(await resolveFileHandle(revoked, 'a/b.mp3'))).toBe(
      'ERR_MEDIA_PERMISSION_REVOKED',
    );
    expect(errorCode(await resolveDirectory(revoked, 'a'))).toBe('ERR_MEDIA_PERMISSION_REVOKED');
  });
});

describe('readFile', () => {
  it('reads the current file', async () => {
    const result = unwrap(await readFile(file('a.mp3', 'hello')));
    expect(result.size).toBe(5);
  });

  it('maps a vanished or unreadable file', async () => {
    expect(
      errorCode(await readFile(file('a.mp3', '', new DOMException('gone', 'NotFoundError')))),
    ).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(
      errorCode(await readFile(file('a.mp3', '', new DOMException('locked', 'NotReadableError')))),
    ).toBe('ERR_MEDIA_FILE_NOT_FOUND');
  });
});

describe('error mapper additions for the File System Access API', () => {
  it('maps TypeMismatchError and NotReadableError for media', () => {
    expect(mapDomError(new DOMException('x', 'TypeMismatchError'), 'media').code).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    expect(mapDomError(new DOMException('x', 'NotReadableError'), 'media').code).toBe(
      'ERR_MEDIA_FILE_NOT_FOUND',
    );
    // NFC keeps its own meaning of NotReadableError
    expect(mapDomError(new DOMException('x', 'NotReadableError'), 'nfc').code).toBe(
      'ERR_NFC_DISABLED',
    );
  });
});
