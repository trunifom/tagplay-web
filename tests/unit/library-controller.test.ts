import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryController } from '../../src/app/library-controller';
import type { TagAction } from '../../src/domain/actions/tag-action';
import { createConfigStore } from '../../src/domain/config/config-store';
import { createError } from '../../src/domain/errors';
import { defaultLabel } from '../../src/domain/library/filter';
import { err, ok } from '../../src/domain/result';
import { createStorageServices } from '../../src/storage/services';
import type { StorageServices } from '../../src/storage/services';
import { createTestDb, errorCode, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';
import { MemoryRepository, loadBundle } from './helpers';

/** Library service against a real (fake) IndexedDB: assign, edit, re-link, delete, history, broken links. */
const KEY = 'uid:0485C85A402B80';
const audio = (path = 'Hoerspiele/pumuckl_01.mp3'): TagAction => ({
  type: 'local_audio',
  relativePath: path,
  fileName: path.split('/').at(-1) ?? path,
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
});

let ctx: TestDb;
let services: StorageServices;
let library: LibraryController;
let run: ReturnType<typeof vi.fn>;
let changes: number;

beforeEach(async () => {
  ctx = createTestDb();
  const store = await createConfigStore({
    project: loadBundle(),
    environment: 'dev',
    repository: new MemoryRepository(),
  });
  services = createStorageServices({
    db: ctx.db,
    store,
    appVersion: 'test',
    now: makeClock().now,
    newId: makeIds('m'),
  });
  run = vi.fn(() => Promise.resolve(ok(undefined)));
  library = new LibraryController({
    mappings: services.mappings,
    history: services.history,
    run: run as never,
  });
  changes = 0;
  library.subscribe(() => {
    changes += 1;
  });
});
afterEach(async () => {
  await ctx.dispose();
});

describe('assign', () => {
  it('creates a mapping with a default name and notifies', async () => {
    const mapping = unwrap(await library.assign(KEY, audio()));
    expect(mapping.label).toBe('pumuckl_01');
    expect(mapping.enabled).toBe(true);
    expect(changes).toBe(1);
    expect(unwrap(await library.load()).mappings).toHaveLength(1);
  });

  it('trims the label and keeps a chosen look', async () => {
    const visual = { icon: '🎵', colorToken: 'tile-2', coverImageRef: null };
    const mapping = unwrap(await library.assign(KEY, audio(), { label: '  Mein Lied ', visual }));
    expect(mapping.label).toBe('Mein Lied');
    expect(mapping.visual).toEqual(visual);
  });

  it('rejects too long labels and tags that are already mapped', async () => {
    expect(errorCode(await library.assign(KEY, audio(), { label: 'x'.repeat(81) }))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    unwrap(await library.assign(KEY, audio()));
    expect(errorCode(await library.assign(KEY, audio('b.mp3')))).toBe('ERR_CONFIG_SCHEMA_INVALID');
    expect(changes).toBe(1); // failed calls do not notify
  });
});

describe('edit, re-link and remove', () => {
  it('edits label, visibility and look', async () => {
    const { id } = unwrap(await library.assign(KEY, audio()));
    const edited = unwrap(await library.edit(id, { label: ' Neu ', enabled: false }));
    expect(edited).toMatchObject({ label: 'Neu', enabled: false });
    const styled = unwrap(
      await library.edit(id, { visual: { icon: '🌙', colorToken: 'tile-1', coverImageRef: null } }),
    );
    expect(styled.visual?.icon).toBe('🌙');
    expect(unwrap(await library.edit(id, { visual: null })).visual).toBeNull();
  });

  it('changes the playback options of the stored action and keeps its resume position', async () => {
    const folder = {
      type: 'local_folder_playlist' as const,
      relativeFolderPath: 'Hoerspiele',
      sortMode: 'name',
      shuffle: false,
      resumeTrackIndex: 0,
      resumePositionMs: 0,
    };
    const { id } = unwrap(await library.assign(KEY, folder));
    // progress is saved while an edit dialog (opened earlier) is still open
    unwrap(await services.mappings.saveFolderResume(id, 4, 1234));
    const edited = unwrap(
      await library.edit(id, {
        playback: { repeat: 'all', shuffle: 'on', rescan: null, remove: null },
      }),
    );
    expect(edited.action).toMatchObject({
      repeatMode: 'all',
      shuffle: true,
      shuffleMode: 'on',
      resumeTrackIndex: 4,
      resumePositionMs: 1234,
    });
    const reset = unwrap(
      await library.edit(id, {
        playback: { repeat: null, shuffle: 'default', rescan: null, remove: null },
      }),
    );
    expect(reset.action).toMatchObject({ shuffle: false, resumeTrackIndex: 4 });
    expect(reset.action).not.toHaveProperty('repeatMode');
  });

  it('options of a tag without playback options leave the action unchanged; unknown tags are reported', async () => {
    const { id } = unwrap(await library.assign(KEY, { type: 'modifier_admin_mode' }));
    const edited = unwrap(
      await library.edit(id, {
        playback: { repeat: 'one', shuffle: 'on', rescan: null, remove: null },
      }),
    );
    expect(edited.action).toEqual({ type: 'modifier_admin_mode' });
    expect(
      errorCode(
        await library.edit('nope', {
          playback: { repeat: 'one', shuffle: 'on', rescan: null, remove: null },
        }),
      ),
    ).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });

  it('validates the label and reports unknown mappings', async () => {
    const { id } = unwrap(await library.assign(KEY, audio()));
    expect(errorCode(await library.edit(id, { label: '   ' }))).toBe('ERR_CONFIG_SCHEMA_INVALID');
    expect(errorCode(await library.edit(id, { label: 'x'.repeat(81) }))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(errorCode(await library.edit('nope', { enabled: true }))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
  });

  it('re-links to another file without touching label or tag', async () => {
    const { id } = unwrap(await library.assign(KEY, audio(), { label: 'Lied' }));
    const relinked = unwrap(await library.relink(id, audio('Neu/lied.mp3')));
    expect(relinked.action).toMatchObject({ relativePath: 'Neu/lied.mp3' });
    expect(relinked.label).toBe('Lied');
    expect(relinked.tagKey).toBe(KEY);
  });

  it('refuses an invalid action when re-linking', async () => {
    const { id } = unwrap(await library.assign(KEY, audio()));
    const bad = {
      type: 'local_audio',
      relativePath: '../etc',
      fileName: 'x',
    } as unknown as TagAction;
    expect((await library.relink(id, bad)).ok).toBe(false);
  });

  it('deletes a mapping once; a second delete reports "not found"', async () => {
    const { id } = unwrap(await library.assign(KEY, audio()));
    expect((await library.remove(id)).ok).toBe(true);
    expect(unwrap(await library.load()).mappings).toHaveLength(0);
    expect(errorCode(await library.remove(id))).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });

  it('passes storage failures through', async () => {
    const failing = new LibraryController({
      mappings: {
        list: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
        create: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
        update: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
        delete: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
      },
      history: services.history,
      run: run as never,
    });
    expect(errorCode(await failing.load())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await failing.assign(KEY, audio()))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await failing.edit('x', { enabled: true }))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await failing.relink('x', audio()))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await failing.remove('x'))).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('play', () => {
  it('runs the action like a scan of its tag (trigger quick_tile)', async () => {
    const mapping = unwrap(await library.assign(KEY, audio()));
    await library.play(mapping);
    expect(run).toHaveBeenCalledWith(mapping.action, { tagKey: KEY, triggeredBy: 'quick_tile' });
  });
});

describe('broken links and history', () => {
  it('flags mappings whose last scan lost the file, and clears the flag after a success', async () => {
    const mapping = unwrap(await library.assign(KEY, audio()));
    unwrap(
      await services.history.record({
        tagKey: KEY,
        mappingId: mapping.id,
        labelSnapshot: mapping.label,
        triggeredBy: 'nfc',
        outcome: 'error',
        errorCode: 'ERR_MEDIA_FILE_NOT_FOUND',
      }),
    );
    expect(unwrap(await library.load()).brokenIds.has(mapping.id)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 5));
    unwrap(
      await services.history.record({
        tagKey: KEY,
        mappingId: mapping.id,
        labelSnapshot: mapping.label,
        triggeredBy: 'nfc',
        outcome: 'success',
      }),
    );
    expect(unwrap(await library.load()).brokenIds.size).toBe(0);
  });

  it('keeps the library usable when the history cannot be read', async () => {
    unwrap(await library.assign(KEY, audio()));
    const degraded = new LibraryController({
      mappings: services.mappings,
      history: {
        list: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
        count: () => Promise.resolve(ok(0)),
        clear: () => Promise.resolve(ok(undefined)),
      },
      run: run as never,
    });
    const snapshot = unwrap(await degraded.load());
    expect(snapshot.mappings).toHaveLength(1);
    expect(snapshot.brokenIds.size).toBe(0);
  });

  it('lists, counts and clears the history', async () => {
    unwrap(
      await services.history.record({
        tagKey: KEY,
        mappingId: null,
        labelSnapshot: '',
        triggeredBy: 'nfc',
        outcome: 'unknown',
      }),
    );
    expect(unwrap(await library.historyCount())).toBe(1);
    expect(unwrap(await library.history({ limit: 10 }))).toHaveLength(1);
    expect((await library.clearHistory()).ok).toBe(true);
    expect(unwrap(await library.historyCount())).toBe(0);
    expect(changes).toBe(1);
  });

  it('manual notification reaches subscribers, and unsubscribing works', () => {
    let count = 0;
    const off = library.subscribe(() => {
      count += 1;
    });
    library.notifyChanged();
    off();
    library.notifyChanged();
    expect(count).toBe(1);
  });
});

describe('defaultLabel', () => {
  it('names every action type', () => {
    expect(defaultLabel(audio('a/b/lied.v2.mp3'))).toBe('lied.v2');
    expect(
      defaultLabel({
        ...audio(),
        type: 'local_video',
        preferredPiP: false,
      } as unknown as TagAction),
    ).toBe('pumuckl_01');
    const named: TagAction[] = [
      {
        type: 'local_folder_playlist',
        relativeFolderPath: 'A/Pumuckl',
        sortMode: 'name',
        shuffle: false,
        resumeTrackIndex: 0,
        resumePositionMs: 0,
      },
      {
        type: 'local_folder_playlist',
        relativeFolderPath: '',
        sortMode: 'name',
        shuffle: false,
        resumeTrackIndex: 0,
        resumePositionMs: 0,
      },
      { type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' },
      { type: 'youtube_music_track', videoId: 'dQw4w9WgXcQ' },
      {
        type: 'youtube_playlist',
        playlistId: 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
        targetService: 'youtube',
        shuffle: false,
        autoplayHint: true,
      },
      {
        type: 'youtube_playlist',
        playlistId: 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
        targetService: 'youtube_music',
        shuffle: false,
        autoplayHint: true,
      },
      { type: 'modifier_sleep_timer', durationMinutes: 20, finishCurrentTrack: true },
      { type: 'modifier_playback_control', command: 'stop' },
      { type: 'modifier_admin_mode' },
      {
        type: 'webhook_http',
        url: 'https://example.org',
        method: 'POST',
        timeoutMs: 1000,
        requiresConfirmation: true,
      },
    ];
    expect(named.map(defaultLabel)).toEqual([
      'Pumuckl',
      'Medienordner',
      'YouTube-Video',
      'YouTube-Music-Titel',
      'YouTube-Playlist',
      'YouTube-Music-Playlist',
      'Schlummer-Timer 20 min',
      'Wiedergabe-Steuerung',
      'Admin-Karte',
      'Webhook',
    ]);
  });
});
