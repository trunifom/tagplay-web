import { beforeEach, describe, expect, it } from 'vitest';
import { SIMULATOR_PROFILES, TagSimulatorAdapter } from '../../src/adapters/tag-simulator-adapter';
import type { Scheduler, SimulatorSettings } from '../../src/adapters/tag-simulator-adapter';
import type { TagInputEvent } from '../../src/domain/nfc/tag-input';
import fixtures from '../../test-fixtures/nfc-uids.fixtures.json';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import { normalizeTag } from '../../src/domain/nfc/normalizer';
import { errorCode } from './db-helper';
import { loadBundle } from './helpers';

/** Manual scheduler: tasks run only when the test advances time, so timing is fully deterministic. */
function makeScheduler(): {
  schedule: Scheduler;
  advance: (ms: number) => void;
  pendingCount: () => number;
} {
  let now = 0;
  let nextId = 0;
  const tasks = new Map<number, { at: number; task: () => void }>();
  return {
    schedule: (task, delayMs) => {
      nextId += 1;
      const id = nextId;
      tasks.set(id, { at: now + delayMs, task });
      return () => {
        tasks.delete(id);
      };
    },
    advance: (ms) => {
      now += ms;
      for (const [id, entry] of [...tasks].sort((a, b) => a[1].at - b[1].at)) {
        if (entry.at <= now && tasks.has(id)) {
          tasks.delete(id);
          entry.task();
        }
      }
    },
    pendingCount: () => tasks.size,
  };
}

let settings: SimulatorSettings;
let scheduler: ReturnType<typeof makeScheduler>;
let sim: TagSimulatorAdapter;
let events: TagInputEvent[];

beforeEach(() => {
  settings = { enabled: true, removeDelayMs: 600, doubleTapGapMs: 150 };
  scheduler = makeScheduler();
  sim = new TagSimulatorAdapter({ getSettings: () => settings, schedule: scheduler.schedule });
  events = [];
  sim.onEvent((event) => events.push(event));
});

describe('SIMULATOR_PROFILES', () => {
  it('covers the realistic cases of the specification', () => {
    expect(SIMULATOR_PROFILES.map((p) => p.id)).toEqual([
      'ntag215',
      'tonie',
      'hotel_card',
      'bank_card',
      'seven_byte_08',
      'unknown_ntag',
    ]);
  });

  it('every profile normalises to a valid tag key and the shared fixtures agree', () => {
    const profiles = toEffective(composeLayered(loadBundle(), 'prod')).nfcProfiles;
    for (const profile of SIMULATOR_PROFILES) {
      const normalized = normalizeTag(
        {
          uid: profile.uid,
          techList: profile.techList,
          isRawAndroidBytes: profile.isRawAndroidBytes,
        },
        profiles,
      );
      expect(normalized.ok, profile.id).toBe(true);
    }
    // Profiles that mirror a shared fixture must produce exactly the fixture's expected tag key.
    for (const fixture of fixtures.cases) {
      const profile = SIMULATOR_PROFILES.find(
        (p) => p.uid.toLowerCase() === fixture.input.toLowerCase(),
      );
      if (profile === undefined) continue;
      const normalized = normalizeTag(
        {
          uid: profile.uid,
          techList: profile.techList,
          isRawAndroidBytes: profile.isRawAndroidBytes,
        },
        profiles,
      );
      expect(normalized.ok && normalized.value.tagKey).toBe(fixture.expectedTagKey);
    }
  });

  it('marks the bank card as random UID and the 7-byte 08 UID as valid', () => {
    const profiles = toEffective(composeLayered(loadBundle(), 'prod')).nfcProfiles;
    const flag = (id: string): boolean | undefined => {
      const p = SIMULATOR_PROFILES.find((c) => c.id === id);
      const n =
        p &&
        normalizeTag(
          { uid: p.uid, techList: p.techList, isRawAndroidBytes: p.isRawAndroidBytes },
          profiles,
        );
      return n?.ok ? n.value.isRandomUid : undefined;
    };
    expect(flag('bank_card')).toBe(true);
    expect(flag('seven_byte_08')).toBe(false);
  });
});

describe('TagSimulatorAdapter: lifecycle and gating', () => {
  it('follows features.enableTagSimulator live', async () => {
    expect(sim.isSupported()).toBe(true);
    settings.enabled = false;
    expect(sim.isSupported()).toBe(false);
  });

  it('refuses to start when the feature is off', async () => {
    settings.enabled = false;
    expect(errorCode(await sim.start())).toBe('ERR_NFC_UNSUPPORTED');
    expect(sim.isActive()).toBe(false);
  });

  it('refuses every action before start() and after stop()', async () => {
    expect(errorCode(sim.tapProfile('ntag215'))).toBe('ERR_NFC_UNSUPPORTED');
    expect(errorCode(sim.tap('04112233'))).toBe('ERR_NFC_UNSUPPORTED');
    expect(errorCode(sim.removeTag())).toBe('ERR_NFC_UNSUPPORTED');
    expect(errorCode(sim.triggerReadingError())).toBe('ERR_NFC_UNSUPPORTED');
    expect(errorCode(sim.doubleTapProfile('ntag215'))).toBe('ERR_NFC_UNSUPPORTED');
    await sim.start();
    expect(sim.isActive()).toBe(true);
    sim.stop();
    expect(sim.isActive()).toBe(false);
    expect(errorCode(sim.tapProfile('ntag215'))).toBe('ERR_NFC_UNSUPPORTED');
    expect(events).toEqual([]);
  });

  it('refuses actions when the feature is switched off while running', async () => {
    await sim.start();
    settings.enabled = false;
    expect(errorCode(sim.tapProfile('ntag215'))).toBe('ERR_NFC_UNSUPPORTED');
  });

  it('reports the simulator source kind', () => {
    expect(sim.kind).toBe('simulator');
  });
});

describe('TagSimulatorAdapter: tapping', () => {
  beforeEach(async () => {
    await sim.start();
  });

  it('emits the profile data as a tag event', () => {
    sim.tapProfile('tonie');
    expect(events).toEqual([
      {
        type: 'tag',
        source: 'simulator',
        uid: 'E7:21:01:35:32:03:04:E0',
        techList: ['android.nfc.tech.NfcV'],
        isRawAndroidBytes: true,
      },
    ]);
  });

  it('removes the tag again after removeDelayMs (live setting)', () => {
    sim.tapProfile('ntag215');
    scheduler.advance(599);
    expect(events.map((e) => e.type)).toEqual(['tag']);
    scheduler.advance(1);
    expect(events.map((e) => e.type)).toEqual(['tag', 'tag_lost']);
  });

  it('uses the removeDelayMs that is configured at tap time', () => {
    settings.removeDelayMs = 50;
    sim.tapProfile('ntag215');
    scheduler.advance(50);
    expect(events.map((e) => e.type)).toEqual(['tag', 'tag_lost']);
  });

  it('rejects unknown profile ids without emitting', () => {
    expect(errorCode(sim.tapProfile('nope'))).toBe('ERR_CONFIG_SCHEMA_INVALID');
    expect(events).toEqual([]);
  });

  it('taps arbitrary UIDs (tag inspector)', () => {
    sim.tap('04:AA:BB:CC:DD:EE:FF');
    expect(events[0]).toMatchObject({ type: 'tag', uid: '04:AA:BB:CC:DD:EE:FF' });
  });

  it('double tap emits the same tag twice, separated by doubleTapGapMs', () => {
    sim.doubleTapProfile('ntag215');
    expect(events.filter((e) => e.type === 'tag')).toHaveLength(1);
    scheduler.advance(149);
    expect(events.filter((e) => e.type === 'tag')).toHaveLength(1);
    scheduler.advance(1);
    expect(events.filter((e) => e.type === 'tag')).toHaveLength(2);
  });

  it('double tap of an unknown profile fails without scheduling anything', () => {
    expect(errorCode(sim.doubleTapProfile('nope'))).toBe('ERR_CONFIG_SCHEMA_INVALID');
    expect(scheduler.pendingCount()).toBe(0);
  });

  it('removeTag() takes the tag away at once and cancels the automatic removal', () => {
    sim.tapProfile('ntag215');
    sim.removeTag();
    expect(events.map((e) => e.type)).toEqual(['tag', 'tag_lost']);
    scheduler.advance(10_000);
    expect(events.map((e) => e.type)).toEqual(['tag', 'tag_lost']); // no second tag_lost
  });

  it('triggerReadingError() emits the non-NDEF error like Web NFC would', () => {
    sim.triggerReadingError();
    const event = events[0];
    expect(event?.type).toBe('error');
    if (event?.type === 'error') expect(event.error.code).toBe('ERR_NFC_NON_NDEF_WEB');
  });

  it('stop() cancels pending removals and second taps', () => {
    sim.doubleTapProfile('ntag215');
    expect(scheduler.pendingCount()).toBeGreaterThan(0);
    sim.stop();
    expect(scheduler.pendingCount()).toBe(0);
    scheduler.advance(10_000);
    expect(events.map((e) => e.type)).toEqual(['tag']);
  });

  it('supports unsubscribe', () => {
    const extra: TagInputEvent[] = [];
    const off = sim.onEvent((e) => extra.push(e));
    sim.tapProfile('ntag215');
    off();
    sim.tapProfile('ntag215');
    expect(extra).toHaveLength(1);
  });
});

describe('TagSimulatorAdapter: default scheduler', () => {
  it('uses real timers when no scheduler is injected', async () => {
    const real = new TagSimulatorAdapter({
      getSettings: () => ({ enabled: true, removeDelayMs: 5, doubleTapGapMs: 5 }),
    });
    const seen: string[] = [];
    real.onEvent((e) => seen.push(e.type));
    await real.start();
    real.tapProfile('ntag215');
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(seen).toEqual(['tag', 'tag_lost']);
    // stop() cancels with clearTimeout: nothing fires afterwards
    real.tapProfile('ntag215');
    real.stop();
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(seen).toEqual(['tag', 'tag_lost', 'tag']);
  });
});
