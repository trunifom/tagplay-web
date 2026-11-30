import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MediaPlayer } from '../../src/adapters/media-player';
import type { MediaElementLike } from '../../src/adapters/media-player';
import { OpfsCache } from '../../src/adapters/opfs-cache';
import { TagSimulatorAdapter } from '../../src/adapters/tag-simulator-adapter';
import { MediaController } from '../../src/app/media-controller';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigStore } from '../../src/domain/config/config-store';
import { ScanPipeline } from '../../src/domain/scan/pipeline';
import type { ScanOutcomeEvent } from '../../src/domain/scan/pipeline';
import { createStorageServices } from '../../src/storage/services';
import type { StorageServices } from '../../src/storage/services';
import { createTestDb, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';
import { directory } from './fake-fs';
import { MemoryRepository, loadBundle } from './helpers';

/**
 * End-to-end at domain level with a real IndexedDB: a simulated tag starts a file from a (fake) media
 * folder, the position is stored as resume information, and the next scan continues from there.
 */
class FakeMedia implements MediaElementLike {
  src = '';
  currentTime = 0;
  duration = 600;
  volume = 1;
  paused = true;
  error = null;
  playing = false;
  private readonly listeners = new Map<string, Set<() => void>>();
  async play(): Promise<void> {
    this.playing = true;
    this.paused = false;
    this.emit('loadedmetadata');
    this.emit('playing');
  }
  pause(): void {
    if (this.playing) {
      this.playing = false;
      this.paused = true;
      this.emit('pause');
    }
  }
  load(): void {}
  removeAttribute(): void {}
  addEventListener(type: string, listener: () => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)?.add(listener);
  }
  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  emit(type: string): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener();
  }
}

let ctx: TestDb;
let store: ConfigStore;
let services: StorageServices;
let element: FakeMedia;
let player: MediaPlayer;
let simulator: TagSimulatorAdapter;
let pipeline: ScanPipeline;
let outcomes: ScanOutcomeEvent[];
let clockMs: number;

const NTAG_KEY = 'uid:0485C85A402B80';

beforeEach(async () => {
  ctx = createTestDb();
  store = await createConfigStore({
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
  element = new FakeMedia();
  const config = () => store.getSnapshot().effective;

  // A media folder with two albums (served from memory: a handle with methods is not structured-cloneable).
  const library = directory('Medien', {
    Hoerspiele: { 'pumuckl_01.mp3': 'a', 'pumuckl_02.mp3': 'b' },
  });

  const controller = new MediaController({
    roots: {
      add: services.mediaHandles.add.bind(services.mediaHandles),
      // fake-indexeddb cannot clone our in-memory handle objects with methods, so the list is served from memory
      list: async () => ({
        ok: true,
        value: [
          {
            id: 'r1',
            label: 'Medien',
            kind: 'directory',
            handle: library,
            addedAt: '2026-11-30T00:00:00Z',
          },
        ],
      }),
      remove: services.mediaHandles.remove.bind(services.mediaHandles),
    },
    mappings: services.mappings,
    createPlayer: ({ onPosition }) => {
      player = new MediaPlayer({
        element,
        url: { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined },
        getSettings: () => ({
          seekStepSeconds: config().media.seekStepSeconds,
          resumeSaveIntervalSec: config().media.resumeSaveIntervalSec,
          maxVolumePercent: config().kids.maxVolumePercent,
        }),
        onPosition,
        setIntervalFn: () => 1,
        clearIntervalFn: () => undefined,
      });
      return player;
    },
    picker: undefined,
    cache: new OpfsCache({
      getRoot: undefined,
      getSettings: () => ({ enabled: false, maxFileBytes: 0, totalLimitBytes: 0 }),
    }),
    getSettings: () => config().pwa.media,
    now: () => new Date('2026-11-30T09:00:00.000Z'),
    random: () => 0,
  });
  const registry = new ActionExecutorRegistry();
  controller.registerExecutors(registry);

  clockMs = 0;
  pipeline = new ScanPipeline({
    getProfiles: () => config().nfcProfiles,
    getSettings: () => config().nfc,
    mappings: services.mappings,
    history: services.history,
    executor: registry,
    playback: controller,
    nowMs: () => clockMs,
  });
  outcomes = [];
  pipeline.onOutcome((o) => outcomes.push(o));
  simulator = new TagSimulatorAdapter({
    getSettings: () => ({ enabled: true, removeDelayMs: 600, doubleTapGapMs: 150 }),
    schedule: () => () => undefined,
  });
  pipeline.attach(simulator);
  await simulator.start();
});

afterEach(async () => {
  await ctx.dispose();
});

async function scan(atMs: number): Promise<void> {
  clockMs = atMs;
  simulator.tapProfile('ntag215');
  await pipeline.handle({ type: 'tag_lost', source: 'simulator' }); // flush the event queue
  await new Promise((resolve) => setTimeout(resolve, 0)); // let async position saving finish
}

describe('local media: tag -> playback -> resume', () => {
  it('plays a file from the media folder, stores the position and resumes on the next scan', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: NTAG_KEY,
        label: 'Pumuckl 1',
        action: {
          type: 'local_audio',
          relativePath: 'Hoerspiele/pumuckl_01.mp3',
          fileName: 'pumuckl_01.mp3',
          fileSizeBytes: 1,
          mimeType: 'audio/mpeg',
          resumePlayback: true,
        },
      }),
    );

    await scan(0);
    expect(outcomes.filter((o) => o.kind !== 'tag_lost').map((o) => o.kind)).toEqual(['started']);
    expect(player.snapshot()).toMatchObject({
      status: 'playing',
      title: 'pumuckl_01.mp3',
      subtitle: 'Hoerspiele',
    });

    // The listener pauses at 2:05 -> the position is stored in the mapping.
    element.currentTime = 125;
    await player.pause();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const stored = unwrap(await services.mappings.getByTagKey(NTAG_KEY));
    expect(stored?.playbackState).toEqual({
      lastPositionMs: 125_000,
      lastPlayedAt: '2026-11-30T09:00:00.000Z',
    });

    // Same tag later: after the window it toggles pause (resumes the paused track) - no second "start".
    await scan(10_000);
    expect(outcomes.some((o) => o.kind === 'toggled')).toBe(true);

    // A new session (player stopped) starts the same tag at the stored position.
    player.stop();
    outcomes.length = 0;
    element.currentTime = 0;
    await scan(30_000);
    expect(outcomes.filter((o) => o.kind !== 'tag_lost').map((o) => o.kind)).toEqual(['started']);
    expect(element.currentTime).toBe(125);
  });

  it('plays a folder playlist and remembers which track and position the listener reached', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: NTAG_KEY,
        label: 'Album',
        action: {
          type: 'local_folder_playlist',
          relativeFolderPath: 'Hoerspiele',
          sortMode: 'name',
          shuffle: false,
          resumeTrackIndex: 0,
          resumePositionMs: 0,
        },
      }),
    );
    await scan(0);
    expect(player.snapshot()).toMatchObject({
      status: 'playing',
      title: 'pumuckl_01.mp3',
      trackCount: 2,
    });

    await player.next();
    element.currentTime = 40;
    await player.pause();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const stored = unwrap(await services.mappings.getByTagKey(NTAG_KEY));
    expect(stored?.action).toMatchObject({ resumeTrackIndex: 1, resumePositionMs: 40_000 });
    expect(stored?.updatedAt).toBe(stored?.createdAt); // listening does not make the mapping "newer"
  });

  it('records a missing file as an error in the history', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: NTAG_KEY,
        label: 'Weg',
        action: {
          type: 'local_audio',
          relativePath: 'Hoerspiele/gone.mp3',
          fileName: 'gone.mp3',
          fileSizeBytes: 1,
          mimeType: 'audio/mpeg',
          resumePlayback: true,
        },
      }),
    );
    await scan(0);
    const error = outcomes.find((o) => o.kind === 'error');
    expect(error?.kind === 'error' && error.error.code).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    const [row] = unwrap(await services.history.list({ limit: 1 }));
    expect(row).toMatchObject({ outcome: 'error', errorCode: 'ERR_MEDIA_FILE_NOT_FOUND' });
  });
});
