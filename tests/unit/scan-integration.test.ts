import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TagSimulatorAdapter } from '../../src/adapters/tag-simulator-adapter';
import type { Scheduler } from '../../src/adapters/tag-simulator-adapter';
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
 * End-to-end at domain level: simulator tap -> normalisation -> random-UID block -> debounce ->
 * mapping lookup in IndexedDB -> action executor -> history row. No browser, no mocks of our own code.
 */
let ctx: TestDb;
let store: ConfigStore;
let services: StorageServices;
let simulator: TagSimulatorAdapter;
let pipeline: ScanPipeline;
let registry: ActionExecutorRegistry;
let outcomes: ScanOutcomeEvent[];
let executed: string[];
let clockMs: number;

/** Timers never fire on their own: tests decide when a tag "leaves". */
const noTimers: Scheduler = () => () => undefined;

beforeEach(async () => {
  ctx = createTestDb();
  store = await createConfigStore({
    project: loadBundle(),
    environment: 'dev',
    repository: new MemoryRepository(),
  });
  const clock = makeClock();
  services = createStorageServices({
    db: ctx.db,
    store,
    appVersion: 'test',
    now: clock.now,
    newId: makeIds('e2e'),
  });

  registry = new ActionExecutorRegistry();
  executed = [];
  registry.register('modifier_admin_mode', async (_action, context) => {
    executed.push(context.tagKey);
    return ok(undefined);
  });

  clockMs = 0;
  const config = () => store.getSnapshot().effective;
  pipeline = new ScanPipeline({
    getProfiles: () => config().nfcProfiles,
    getSettings: () => config().nfc,
    mappings: services.mappings,
    history: services.history,
    executor: registry,
    playback: {
      togglePause: async () => ok(undefined),
      pause: async () => ok(undefined),
      stop: async () => ok(undefined),
      next: async () => ok(undefined),
      isActive: () => true,
    },
    nowMs: () => clockMs,
  });
  outcomes = [];
  pipeline.onOutcome((o) => outcomes.push(o));

  simulator = new TagSimulatorAdapter({
    getSettings: () => ({
      enabled: config().features.enableTagSimulator,
      removeDelayMs: config().pwa.input.simulatorRemoveDelayMs,
      doubleTapGapMs: config().pwa.input.simulatorDoubleTapGapMs,
    }),
    schedule: noTimers,
  });
  pipeline.attach(simulator);
  await simulator.start();
});

afterEach(async () => {
  await ctx.dispose();
});

/** Taps a profile and waits until the pipeline has processed the resulting event. */
async function tap(profileId: string, atMs = clockMs): Promise<void> {
  clockMs = atMs;
  simulator.tapProfile(profileId);
  await pipeline.handle({ type: 'tag_lost', source: 'simulator' }); // flushes the event queue
  outcomes = outcomes.filter((o) => o.kind !== 'tag_lost');
}

const lastKinds = (): string[] => outcomes.map((o) => o.kind);

describe('scan flow with a real database', () => {
  it('recognises an unknown tag, lets the user assign it, then starts it (and logs everything)', async () => {
    await tap('ntag215');
    expect(lastKinds()).toEqual(['unknown_tag']);

    unwrap(
      await services.mappings.create({
        tagKey: 'uid:0485C85A402B80',
        label: 'Pumuckl',
        action: { type: 'modifier_admin_mode' },
      }),
    );
    await tap('ntag215', 5000);

    expect(lastKinds()).toEqual(['unknown_tag', 'started']);
    expect(executed).toEqual(['uid:0485C85A402B80']);
    const rows = unwrap(await services.history.list({ limit: 10 }));
    expect(rows.map((r) => [r.outcome, r.triggeredBy, r.labelSnapshot])).toEqual([
      ['success', 'simulator', 'Pumuckl'],
      ['unknown', 'simulator', ''],
    ]);
  });

  it('blocks the simulated bank card and records the reason', async () => {
    await tap('bank_card');
    expect(lastKinds()).toEqual(['rejected']);
    expect(executed).toEqual([]);
    const [row] = unwrap(await services.history.list({ limit: 1 }));
    expect(row).toMatchObject({
      outcome: 'error',
      errorCode: 'ERR_NFC_RANDOM_UID',
      tagKey: 'uid:08A1B2C3',
    });
  });

  it('does NOT block a 7-byte UID that starts with 08', async () => {
    await tap('seven_byte_08');
    expect(lastKinds()).toEqual(['unknown_tag']);
  });

  it('normalises the simulated Tonie (Android NfcV LSB-first) to the E00403 key', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: 'uid:E0040332350121E7',
        label: 'Tonie',
        action: { type: 'modifier_admin_mode' },
      }),
    );
    await tap('tonie');
    expect(lastKinds()).toEqual(['started']);
  });

  it('debounces a quick second tap and toggles after the window (live setting nfc.debounceMs)', async () => {
    registry.register('local_audio', async (_action, context) => {
      executed.push(context.tagKey);
      return ok(undefined);
    });
    unwrap(
      await services.mappings.create({
        tagKey: 'uid:0485C85A402B80',
        label: 'A',
        action: {
          type: 'local_audio',
          relativePath: 'a.mp3',
          fileName: 'a.mp3',
          fileSizeBytes: 1,
          mimeType: 'audio/mpeg',
          resumePlayback: true,
        },
      }),
    );
    await tap('ntag215', 0);
    await tap('ntag215', 500);
    expect(lastKinds()).toEqual(['started', 'ignored']);

    await store.setOverride('nfc.debounceMs', 500);
    await tap('ntag215', 2000); // window is now only 500 ms -> accepted: same tag again -> toggle
    expect(lastKinds()).toEqual(['started', 'ignored', 'toggled']);
  });

  it('respects the history setting: unknown tags are not logged when switched off', async () => {
    await store.setOverride('storage.recordUnknownTagsInHistory', false);
    await tap('ntag215');
    expect(lastKinds()).toEqual(['unknown_tag']);
    expect(unwrap(await services.history.count())).toBe(0);
  });

  it('shows "action not available yet" when no executor exists for the action type', async () => {
    unwrap(
      await services.mappings.create({
        tagKey: 'uid:0485C85A402B80',
        label: 'Audio',
        action: {
          type: 'local_audio',
          relativePath: 'a.mp3',
          fileName: 'a.mp3',
          fileSizeBytes: 1,
          mimeType: 'audio/mpeg',
          resumePlayback: true,
        },
      }),
    );
    await tap('ntag215');
    expect(lastKinds()).toEqual(['unsupported_action']);
  });

  it('simulated readingerror becomes the friendly non-NDEF error', async () => {
    simulator.triggerReadingError();
    await pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    const error = outcomes.find((o) => o.kind === 'error');
    expect(error?.kind === 'error' && error.error.code).toBe('ERR_NFC_NON_NDEF_WEB');
  });

  it('the simulator switches itself off with features.enableTagSimulator (prod default)', async () => {
    const prodStore = await createConfigStore({
      project: loadBundle(),
      environment: 'prod',
      repository: new MemoryRepository(),
    });
    const prodSim = new TagSimulatorAdapter({
      getSettings: () => ({
        enabled: prodStore.getSnapshot().effective.features.enableTagSimulator,
        removeDelayMs: 600,
        doubleTapGapMs: 150,
      }),
    });
    expect(prodSim.isSupported()).toBe(false);
    await prodStore.setOverride('features.enableTagSimulator', true);
    expect(prodSim.isSupported()).toBe(true);
  });
});
