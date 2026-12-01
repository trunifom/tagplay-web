import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TagSimulatorAdapter } from '../../src/adapters/tag-simulator-adapter';
import { ModifierController } from '../../src/app/modifier-controller';
import { ShareController } from '../../src/app/share-controller';
import { YouTubeController } from '../../src/app/youtube-controller';
import type { YouTubeCard } from '../../src/app/youtube-controller';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigStore } from '../../src/domain/config/config-store';
import { ok } from '../../src/domain/result';
import { ScanPipeline } from '../../src/domain/scan/pipeline';
import type { ScanOutcomeEvent } from '../../src/domain/scan/pipeline';
import { createStorageServices } from '../../src/storage/services';
import type { StorageServices } from '../../src/storage/services';
import { createTestDb, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';
import { MemoryRepository, loadBundle } from './helpers';

/**
 * Domain-level end-to-end test for P1-06 with a real IndexedDB: simulated tags open the YouTube card, start
 * the sleep timer and switch the admin mode; a shared link is assigned to a new tag and then works like any
 * other mapping.
 */
const KEY = 'uid:0485C85A402B80';
const VIDEO = 'dQw4w9WgXcQ';

let ctx: TestDb;
let store: ConfigStore;
let services: StorageServices;
let pipeline: ScanPipeline;
let simulator: TagSimulatorAdapter;
let outcomes: ScanOutcomeEvent[];
let cards: Array<YouTubeCard | null>;
let youtube: YouTubeController;
let modifiers: ModifierController;
let share: ShareController;
let clockMs: number;
let nowMs: number;
let timers: Array<() => void>;
let pauses: number;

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
  const config = () => store.getSnapshot().effective;
  pauses = 0;
  nowMs = 0;
  clockMs = 0;
  timers = [];
  let volumeCap = true;
  const playback = {
    pause: () => {
      pauses += 1;
      return Promise.resolve(ok(undefined));
    },
    togglePause: () => Promise.resolve(ok(undefined)),
    stop: () => Promise.resolve(ok(undefined)),
    next: () => Promise.resolve(ok(undefined)),
    isActive: () => false,
  };
  youtube = new YouTubeController({
    mappings: services.mappings,
    playback,
    getSettings: () => {
      const { ui, kids, media, features, pwa } = config();
      return { ui, kids, media, features, pwa: { youtube: pwa.youtube } };
    },
    isAndroid: () => true,
  });
  modifiers = new ModifierController({
    player: {
      subscribe: () => () => undefined,
      isActive: () => false,
      snapshot: () => ({ status: 'idle' as const }),
      togglePause: playback.togglePause,
      pause: playback.pause,
      next: () => Promise.resolve(ok(undefined)),
      previous: () => Promise.resolve(ok(undefined)),
      stop: () => undefined,
      stopAfterCurrentTrack: () => undefined,
      isVolumeCapEnabled: () => volumeCap,
      setVolumeCapEnabled: (enabled) => {
        volumeCap = enabled;
      },
    },
    getSettings: () => {
      const { features, media, ui } = config();
      return { features, media, ui };
    },
    setUiMode: (mode) => store.setOverride('ui.mode', mode),
    nowMs: () => nowMs,
    schedule: (task) => {
      timers.push(task);
      return () => undefined;
    },
  });
  share = new ShareController({ mappings: services.mappings, isEnabled: () => true });

  const registry = new ActionExecutorRegistry();
  youtube.registerExecutors(registry);
  modifiers.registerExecutors(registry);
  cards = [];
  youtube.onCard((card) => cards.push(card));

  pipeline = new ScanPipeline({
    getProfiles: () => config().nfcProfiles,
    getSettings: () => config().nfc,
    mappings: services.mappings,
    history: services.history,
    executor: registry,
    playback,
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
  await pipeline.handle({ type: 'tag_lost', source: 'simulator' });
  await new Promise((resolve) => setTimeout(resolve, 0));
}

const started = () => outcomes.filter((o) => o.kind === 'started').length;

describe('P1-06 end to end', () => {
  it('a YouTube tag pauses local playback and shows the card with an intent link', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: KEY,
        label: 'Video',
        action: { type: 'youtube_video', videoId: VIDEO, openMode: 'native_app' },
      }),
    );
    await scan(0);
    expect(started()).toBe(1);
    expect(pauses).toBeGreaterThan(0);
    const card = cards.at(-1);
    expect(card?.href.startsWith('intent://')).toBe(true);
    expect(card?.httpsUrl).toContain(VIDEO);
    youtube.dismiss();
    expect(cards.at(-1)).toBeNull();
  });

  it('a sleep timer tag starts the countdown and expiry pauses playback', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: KEY,
        label: 'Schlafen',
        action: { type: 'modifier_sleep_timer', durationMinutes: 20, finishCurrentTrack: false },
      }),
    );
    await scan(0);
    expect(modifiers.sleepTimer.state().status).toBe('running');
    nowMs = 20 * 60_000;
    timers.at(-1)?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(modifiers.sleepTimer.state().status).toBe('idle');
    expect(pauses).toBeGreaterThan(0);
  });

  it('the admin tag switches to the simple mode (live, stored as override)', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: KEY,
        label: 'Admin',
        action: { type: 'modifier_admin_mode' },
      }),
    );
    expect(store.getSnapshot().effective.ui.mode).toBe('advanced');
    await scan(0);
    expect(store.getSnapshot().effective.ui.mode).toBe('simple');
  });

  it('a shared link is assigned to a new tag and then opens like any other mapping', async () => {
    const received = share.consumeLocation(
      new URL(
        `https://app.example/share-target?title=Hit&url=${encodeURIComponent(`https://youtu.be/${VIDEO}`)}`,
      ),
      () => undefined,
    );
    expect(received.ok).toBe(true);
    expect(share.pending()).not.toBeNull();
    const mapping = unwrap(await share.assignTo(KEY));
    expect(mapping.action.type).toBe('youtube_video');
    expect(share.pending()).toBeNull();
    await scan(0);
    expect(started()).toBe(1);
    expect(cards.at(-1)?.title).toBe('Hit');
  });
});
