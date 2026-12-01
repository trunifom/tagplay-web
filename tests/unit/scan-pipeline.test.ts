import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TagAction } from '../../src/domain/actions/tag-action';
import type { ExecutionContext } from '../../src/domain/actions/registry';
import type { HistoryEntry, TagMapping } from '../../src/domain/backup/types';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import { createError } from '../../src/domain/errors';
import type { TagPlayError } from '../../src/domain/errors';
import { TagInputEmitter } from '../../src/domain/nfc/tag-input';
import type { TagInputEvent, TagInputSource } from '../../src/domain/nfc/tag-input';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { ScanPipeline } from '../../src/domain/scan/pipeline';
import type { PipelineSettings, ScanOutcomeEvent } from '../../src/domain/scan/pipeline';
import { loadBundle } from './helpers';
import { makeMapping } from './factories';

const profiles = toEffective(composeLayered(loadBundle(), 'prod')).nfcProfiles;

const NTAG_UID = '04:11:22:33:44:55:66';
const NTAG_KEY = 'uid:04112233445566';

/** A repeated scan can only pause, resume or restart local media, so most tests use a local audio mapping. */
const AUDIO = {
  type: 'local_audio',
  relativePath: 'a.mp3',
  fileName: 'a.mp3',
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
} as const;

interface Harness {
  pipeline: ScanPipeline;
  outcomes: ScanOutcomeEvent[];
  issues: TagPlayError[];
  settings: PipelineSettings;
  mappings: Map<string, TagMapping>;
  history: Array<Parameters<HarnessHistory['record']>[0]>;
  executed: Array<{ action: TagAction; context: ExecutionContext }>;
  playback: {
    togglePause: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    next: ReturnType<typeof vi.fn>;
    isActive: ReturnType<typeof vi.fn>;
  };
  clock: { ms: number };
  executor: { has: ReturnType<typeof vi.fn>; execute: ReturnType<typeof vi.fn> };
  lookup: ReturnType<typeof vi.fn>;
  historyRecord: ReturnType<typeof vi.fn>;
}

interface HarnessHistory {
  record(entry: {
    tagKey: string;
    mappingId: string | null;
    labelSnapshot: string;
    triggeredBy: HistoryEntry['triggeredBy'];
    outcome: HistoryEntry['outcome'];
    errorCode?: HistoryEntry['errorCode'];
  }): Promise<Result<HistoryEntry | null>>;
}

let h: Harness;

/** Builds a pipeline with in-memory fakes for mapping lookup, history, executor and playback. */
function build(): Harness {
  const outcomes: ScanOutcomeEvent[] = [];
  const issues: TagPlayError[] = [];
  const mappings = new Map<string, TagMapping>();
  const history: Harness['history'] = [];
  const executed: Harness['executed'] = [];
  const clock = { ms: 0 };
  const settings: PipelineSettings = {
    rejectRandomUid08: true,
    sameTagPolicy: 'toggle_pause',
    debounceMs: 2000,
    pauseOnTagRemoved: false,
  };
  const lookup = vi.fn(async (tagKey: string) => ok(mappings.get(tagKey) ?? null));
  const historyRecord = vi.fn(async (entry: Harness['history'][number]) => {
    history.push(entry);
    return ok(null);
  });
  const executor = {
    has: vi.fn(() => true),
    execute: vi.fn(async (action: TagAction, context: ExecutionContext) => {
      executed.push({ action, context });
      return ok(undefined);
    }),
  };
  const playback = {
    togglePause: vi.fn(async () => ok(undefined)),
    pause: vi.fn(async () => ok(undefined)),
    stop: vi.fn(async () => ok(undefined)),
    next: vi.fn(async () => ok(undefined)),
    isActive: vi.fn(() => true),
  };
  const pipeline = new ScanPipeline({
    getProfiles: () => profiles,
    getSettings: () => settings,
    mappings: { getByTagKey: lookup },
    history: { record: historyRecord },
    executor: executor,
    playback: playback,
    nowMs: () => clock.ms,
    onIssue: (issue) => issues.push(issue),
  });
  pipeline.onOutcome((outcome) => outcomes.push(outcome));
  return {
    pipeline,
    outcomes,
    issues,
    settings,
    mappings,
    history,
    executed,
    playback,
    clock,
    executor,
    lookup,
    historyRecord,
  };
}

const tag = (
  uid = NTAG_UID,
  source: 'web_nfc' | 'simulator' | 'qr' = 'web_nfc',
  extra: Partial<TagInputEvent> = {},
): TagInputEvent => ({ type: 'tag', source, uid, ...extra }) as TagInputEvent;

const kinds = (): string[] => h.outcomes.map((o) => o.kind);

beforeEach(() => {
  h = build();
  h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY, label: 'Pumuckl', action: AUDIO }));
});

describe('ScanPipeline: known tag', () => {
  it('runs the action, records success and reports "started"', async () => {
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started']);
    expect(h.executed).toEqual([
      {
        action: AUDIO,
        context: { tagKey: NTAG_KEY, triggeredBy: 'nfc' },
      },
    ]);
    expect(h.history).toEqual([
      expect.objectContaining({
        tagKey: NTAG_KEY,
        labelSnapshot: 'Pumuckl',
        triggeredBy: 'nfc',
        outcome: 'success',
        errorCode: null,
      }),
    ]);
    const outcome = h.outcomes[0];
    expect(outcome?.kind === 'started' && outcome.tag.tagKey).toBe(NTAG_KEY);
  });

  it('maps every input source to its trigger name', async () => {
    for (const [source, trigger] of [
      ['web_nfc', 'nfc'],
      ['simulator', 'simulator'],
      ['qr', 'qr'],
    ] as const) {
      h = build();
      h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY }));
      await h.pipeline.handle(tag(NTAG_UID, source));
      expect(h.executed[0]?.context.triggeredBy).toBe(trigger);
      expect(h.history[0]?.triggeredBy).toBe(trigger);
    }
  });

  it('normalises the raw platform UID (NfcV LSB-first from Android)', async () => {
    h.mappings.set('uid:E0040332350121E7', makeMapping({ tagKey: 'uid:E0040332350121E7' }));
    await h.pipeline.handle(
      tag('E7:21:01:35:32:03:04:E0', 'simulator', {
        techList: ['android.nfc.tech.NfcV'],
        isRawAndroidBytes: true,
      }),
    );
    expect(kinds()).toEqual(['started']);
  });
});

describe('ScanPipeline: unknown and invalid tags', () => {
  it('reports an unknown tag, records "unknown" and does not run an action', async () => {
    await h.pipeline.handle(tag('04:de:ad:be:ef:12:34'));
    expect(kinds()).toEqual(['unknown_tag']);
    expect(h.history[0]).toMatchObject({
      outcome: 'unknown',
      mappingId: null,
      tagKey: 'uid:04DEADBEEF1234',
    });
    expect(h.executor.execute).not.toHaveBeenCalled();
  });

  it('reports an invalid UID as an error without touching history or lookup', async () => {
    await h.pipeline.handle(tag('not-a-uid'));
    expect(kinds()).toEqual(['error']);
    const outcome = h.outcomes[0];
    expect(outcome?.kind === 'error' && outcome.error.code).toBe('ERR_NFC_INVALID_UID');
    expect(h.history).toEqual([]);
    expect(h.lookup).not.toHaveBeenCalled();
  });

  it('forwards errors reported by an input source (e.g. readingerror)', async () => {
    const error = createError('ERR_NFC_NON_NDEF_WEB', 'readingerror');
    await h.pipeline.handle({ type: 'error', source: 'web_nfc', error });
    expect(h.outcomes).toEqual([{ kind: 'error', error, source: 'web_nfc' }]);
  });
});

describe('ScanPipeline: random UID protection', () => {
  it('rejects a 4-byte 08 UID, records the error code and never looks up or runs anything', async () => {
    await h.pipeline.handle(tag('08:A1:B2:C3'));
    expect(kinds()).toEqual(['rejected']);
    expect(h.history[0]).toMatchObject({
      outcome: 'error',
      errorCode: 'ERR_NFC_RANDOM_UID',
      tagKey: 'uid:08A1B2C3',
    });
    expect(h.lookup).not.toHaveBeenCalled();
    expect(h.executor.execute).not.toHaveBeenCalled();
  });

  it('accepts a 7-byte UID starting with 08', async () => {
    await h.pipeline.handle(tag('08:11:22:33:44:55:66'));
    expect(kinds()).toEqual(['unknown_tag']);
  });

  it('lets random UIDs through when nfc.rejectRandomUid08 is off (live setting)', async () => {
    h.settings.rejectRandomUid08 = false;
    await h.pipeline.handle(tag('08:A1:B2:C3'));
    expect(kinds()).toEqual(['unknown_tag']);
  });
});

describe('ScanPipeline: debounce and same-tag policy', () => {
  it('suppresses a repeated scan inside the debounce window without any lookup', async () => {
    await h.pipeline.handle(tag());
    h.clock.ms = 500;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'ignored']);
    const second = h.outcomes[1];
    expect(second?.kind === 'ignored' && second.reason).toBe('debounced');
    expect(h.lookup).toHaveBeenCalledTimes(1);
    expect(h.executed).toHaveLength(1);
  });

  it('toggles pause on the same tag after the window (policy toggle_pause)', async () => {
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'toggled']);
    expect(h.playback.togglePause).toHaveBeenCalledOnce();
    expect(h.executed).toHaveLength(1);
    expect(h.history.map((e) => e.outcome)).toEqual(['success', 'success']);
  });

  it('restarts the action on the same tag after the window (policy restart)', async () => {
    h.settings.sameTagPolicy = 'restart';
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'restarted']);
    expect(h.executed).toHaveLength(2);
  });

  it('ignores the same tag after the window (policy ignore)', async () => {
    h.settings.sameTagPolicy = 'ignore';
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    const second = h.outcomes[1];
    expect(second?.kind === 'ignored' && second.reason).toBe('same_tag_policy');
    expect(h.executed).toHaveLength(1);
  });

  it('starts a different tag immediately even inside the window', async () => {
    h.mappings.set('uid:AABBCCDD', makeMapping({ tagKey: 'uid:AABBCCDD' }));
    await h.pipeline.handle(tag());
    h.clock.ms = 10;
    await h.pipeline.handle(tag('AA:BB:CC:DD'));
    expect(kinds()).toEqual(['started', 'started']);
  });

  it('reads debounceMs live', async () => {
    await h.pipeline.handle(tag());
    h.settings.debounceMs = 100;
    h.clock.ms = 150;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'toggled']);
  });

  it('reports a failing pause toggle as an error and records it', async () => {
    h.playback.togglePause.mockResolvedValueOnce(err(createError('ERR_MEDIA_CODEC_UNSUPPORTED')));
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'error']);
    expect(h.history[1]).toMatchObject({
      outcome: 'error',
      errorCode: 'ERR_MEDIA_CODEC_UNSUPPORTED',
    });
  });
});

describe('ScanPipeline: mapping state and action failures', () => {
  it('does not run a disabled mapping', async () => {
    h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY, enabled: false }));
    await h.pipeline.handle(tag());
    const outcome = h.outcomes[0];
    expect(outcome?.kind === 'ignored' && outcome.reason).toBe('disabled');
    expect(h.executed).toEqual([]);
    expect(h.history).toEqual([]);
  });

  it('reports an action type without a registered executor', async () => {
    h.executor.has.mockReturnValue(false);
    await h.pipeline.handle(tag());
    const outcome = h.outcomes[0];
    expect(outcome?.kind === 'unsupported_action' && outcome.actionType).toBe('local_audio');
    expect(h.executor.execute).not.toHaveBeenCalled();
  });

  it('records and reports a failing action', async () => {
    h.executor.execute.mockResolvedValueOnce(err(createError('ERR_MEDIA_FILE_NOT_FOUND')));
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['error']);
    expect(h.history[0]).toMatchObject({
      outcome: 'error',
      errorCode: 'ERR_MEDIA_FILE_NOT_FOUND',
      labelSnapshot: 'Pumuckl',
    });
  });

  it('reports a failing mapping lookup', async () => {
    h.lookup.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    await h.pipeline.handle(tag());
    const outcome = h.outcomes[0];
    expect(outcome?.kind === 'error' && outcome.error.code).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(h.history).toEqual([]);
  });

  it('keeps playing when the history cannot be written (only the diagnostic hook hears about it)', async () => {
    h.historyRecord.mockResolvedValue(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started']);
    expect(h.issues.map((i) => i.code)).toEqual(['ERR_STORAGE_QUOTA_EXCEEDED']);
  });
});

describe('ScanPipeline: tag removal', () => {
  it('pauses and reports tag_lost when nfc.pauseOnTagRemoved is on', async () => {
    h.settings.pauseOnTagRemoved = true;
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    expect(h.playback.pause).toHaveBeenCalledOnce();
    expect(h.outcomes).toEqual([{ kind: 'tag_lost', source: 'simulator' }]);
  });

  it('only reports tag_lost when pausing is off', async () => {
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    expect(h.playback.pause).not.toHaveBeenCalled();
    expect(kinds()).toEqual(['tag_lost']);
  });

  it('reports a failing pause but still announces the removal', async () => {
    h.settings.pauseOnTagRemoved = true;
    h.playback.pause.mockResolvedValueOnce(err(createError('ERR_MEDIA_CODEC_UNSUPPORTED')));
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    expect(kinds()).toEqual(['error', 'tag_lost']);
  });

  it('re-tapping the same tag after removal resumes (toggle) instead of starting again', async () => {
    h.settings.pauseOnTagRemoved = true;
    await h.pipeline.handle(tag());
    await h.pipeline.handle({ type: 'tag_lost', source: 'web_nfc' });
    h.clock.ms = 3000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'tag_lost', 'toggled']);
  });
});

describe('ScanPipeline: sequencing and robustness', () => {
  it('processes events strictly in order even when a lookup is slow', async () => {
    h.mappings.set('uid:AABBCCDD', makeMapping({ tagKey: 'uid:AABBCCDD', label: 'second' }));
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- vi.fn() is untyped here; the mock must return a Promise
    h.lookup.mockImplementationOnce(async (key: string) => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return ok(h.mappings.get(key) ?? null);
    });
    void h.pipeline.handle(tag());
    await h.pipeline.handle(tag('AA:BB:CC:DD'));
    const labels = h.outcomes.map((o) => (o.kind === 'started' ? o.mapping.label : o.kind));
    expect(labels).toEqual(['Mapping 1'.length ? h.mappings.get(NTAG_KEY)?.label : '', 'second']);
  });

  it('survives an unexpected exception: reported once, later events still work', async () => {
    h.lookup.mockRejectedValueOnce(new Error('db exploded'));
    await h.pipeline.handle(tag());
    expect(h.issues).toHaveLength(1);
    h.clock.ms = 10_000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started']);
  });

  it('works without an onIssue hook', async () => {
    const quiet = new ScanPipeline({
      getProfiles: () => profiles,
      getSettings: () => h.settings,
      mappings: {
        getByTagKey: async () => {
          throw new Error('boom');
        },
      },
      history: { record: async () => ok(null) },
      executor: { has: () => true, execute: async () => ok(undefined) },
      playback: {
        togglePause: async () => ok(undefined),
        pause: async () => ok(undefined),
        stop: async () => ok(undefined),
        next: async () => ok(undefined),
        isActive: () => true,
      },
      nowMs: () => 0,
    });
    await expect(quiet.handle(tag())).resolves.toBeUndefined();
  });

  it('isolates throwing outcome listeners and supports unsubscribe', async () => {
    const survivor: ScanOutcomeEvent[] = [];
    h.pipeline.onOutcome(() => {
      throw new Error('ui bug');
    });
    const off = h.pipeline.onOutcome((o) => survivor.push(o));
    await h.pipeline.handle(tag());
    off();
    h.clock.ms = 10_000;
    await h.pipeline.handle(tag());
    expect(survivor).toHaveLength(1);
    expect(h.issues).toHaveLength(2); // one per event for the throwing listener
  });

  it('attach() connects a source, and its disposer disconnects it', async () => {
    const emitter = new TagInputEmitter();
    const source: TagInputSource = {
      kind: 'simulator',
      isSupported: () => true,
      isActive: () => true,
      start: async () => ok(undefined),
      stop: () => undefined,
      onEvent: (l) => emitter.subscribe(l),
    };
    const detach = h.pipeline.attach(source);
    emitter.emit(tag(NTAG_UID, 'simulator'));
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' }); // flushes the queue
    expect(kinds()).toEqual(['started', 'tag_lost']);
    detach();
    emitter.emit(tag('AA:BB:CC:DD', 'simulator'));
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    expect(kinds()).toEqual(['started', 'tag_lost', 'tag_lost']);
  });
});

describe('ScanPipeline: a failed start is not toggled later', () => {
  it('starts (not toggles) an unknown tag once it has been assigned', async () => {
    h.mappings.clear();
    await h.pipeline.handle(tag());
    h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY }));
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['unknown_tag', 'started']);
    expect(h.playback.togglePause).not.toHaveBeenCalled();
  });

  it('starts again after a failed action instead of toggling', async () => {
    h.executor.execute.mockResolvedValueOnce(err(createError('ERR_MEDIA_FILE_NOT_FOUND')));
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['error', 'started']);
  });

  it('starts again after a disabled mapping was enabled', async () => {
    h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY, enabled: false }));
    await h.pipeline.handle(tag());
    h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY, enabled: true }));
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['ignored', 'started']);
  });

  it('starts again after an unsupported action became supported', async () => {
    h.executor.has.mockReturnValueOnce(false);
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['unsupported_action', 'started']);
  });
});

describe('ScanPipeline: same tag while nothing is playing', () => {
  it('starts again instead of toggling a player that is idle (stopped, ended or failed)', async () => {
    await h.pipeline.handle(tag());
    h.playback.isActive.mockReturnValue(false);
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'started']);
    expect(h.playback.togglePause).not.toHaveBeenCalled();
    expect(h.executed).toHaveLength(2);
  });

  it('also starts again when the policy is "ignore" but nothing is playing', async () => {
    h.settings.sameTagPolicy = 'ignore';
    await h.pipeline.handle(tag());
    h.playback.isActive.mockReturnValue(false);
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'started']);
  });

  it('keeps ignoring (policy "ignore") while something is playing', async () => {
    h.settings.sameTagPolicy = 'ignore';
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'ignored']);
  });

  it('still suppresses a quick duplicate scan even when nothing is playing (debounce wins)', async () => {
    await h.pipeline.handle(tag());
    h.playback.isActive.mockReturnValue(false);
    h.clock.ms = 300;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'ignored']);
  });
});

describe('ScanPipeline: repeated scans of cards that are not local media', () => {
  const NON_MEDIA: Array<[string, TagMapping['action']]> = [
    ['admin card', { type: 'modifier_admin_mode' }],
    ['playback control card', { type: 'modifier_playback_control', command: 'next' }],
    [
      'sleep timer card',
      { type: 'modifier_sleep_timer', durationMinutes: 15, finishCurrentTrack: false },
    ],
  ];

  it.each(NON_MEDIA)('runs a %s again instead of toggling the playback', async (_name, action) => {
    h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY, action }));
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'started']);
    expect(h.executed).toHaveLength(2);
    expect(h.playback.togglePause).not.toHaveBeenCalled();
  });

  it('also runs it again with the policy "ignore" and "restart"', async () => {
    h.mappings.set(
      NTAG_KEY,
      makeMapping({ tagKey: NTAG_KEY, action: { type: 'modifier_admin_mode' } }),
    );
    for (const policy of ['ignore', 'restart'] as const) {
      h.settings.sameTagPolicy = policy;
      h.outcomes.length = 0;
      h.clock.ms += 5000;
      await h.pipeline.handle(tag());
      h.clock.ms += 5000;
      await h.pipeline.handle(tag());
      expect(kinds().at(-1)).toBe('started');
    }
  });

  it('still debounces a quick double scan of such a card', async () => {
    h.mappings.set(
      NTAG_KEY,
      makeMapping({ tagKey: NTAG_KEY, action: { type: 'modifier_admin_mode' } }),
    );
    await h.pipeline.handle(tag());
    h.clock.ms = 100;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'ignored']);
  });
});

describe('ScanPipeline: resuming after a tag removal', () => {
  it('continues with the policy "ignore" when the tag comes back after it paused the playback', async () => {
    h.settings.sameTagPolicy = 'ignore';
    h.settings.pauseOnTagRemoved = true;
    await h.pipeline.handle(tag());
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(h.playback.togglePause).toHaveBeenCalledTimes(1);
    expect(kinds()).toEqual(['started', 'tag_lost', 'toggled']);
  });

  it('forgets the pending resume once another scan happened', async () => {
    h.settings.sameTagPolicy = 'ignore';
    h.settings.pauseOnTagRemoved = true;
    await h.pipeline.handle(tag());
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    h.clock.ms = 5000;
    await h.pipeline.handle(tag()); // resumes (consumes the flag)
    h.clock.ms = 10000;
    await h.pipeline.handle(tag()); // same tag, nothing paused it: ignored by the policy
    expect(kinds().at(-1)).toBe('ignored');
  });
});

describe('ScanPipeline: edit mode (scan = open the tag for (re)programming)', () => {
  beforeEach(() => {
    h.pipeline.setEditMode(true);
  });

  it('reports the known mapping and plays nothing, records nothing', async () => {
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['edit_requested']);
    const outcome = h.outcomes[0];
    expect(outcome?.kind === 'edit_requested' && outcome.mapping?.label).toBe('Pumuckl');
    expect(h.executor.execute).not.toHaveBeenCalled();
    expect(h.historyRecord).not.toHaveBeenCalled();
  });

  it('reports a new tag with mapping = null (and does not write an "unknown" history row)', async () => {
    await h.pipeline.handle(tag('04:AA:BB:CC:DD:EE:FF'));
    const outcome = h.outcomes[0];
    expect(outcome?.kind === 'edit_requested' && outcome.mapping).toBeNull();
    expect(h.historyRecord).not.toHaveBeenCalled();
  });

  it('ignores the debounce time: the same tag can be opened again at once', async () => {
    await h.pipeline.handle(tag());
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['edit_requested', 'edit_requested']);
  });

  it('opens disabled tags too (they can be switched on again by reprogramming)', async () => {
    h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY, enabled: false, action: AUDIO }));
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['edit_requested']);
  });

  it('still refuses random-UID bank cards', async () => {
    await h.pipeline.handle(tag('08:11:22:33'));
    expect(kinds()).toEqual(['rejected']);
  });

  it('does not pause the playback when the tag is taken away', async () => {
    h.settings.pauseOnTagRemoved = true;
    await h.pipeline.handle({ type: 'tag_lost', source: 'simulator' });
    expect(h.playback.pause).not.toHaveBeenCalled();
    expect(kinds()).toEqual(['tag_lost']);
  });

  it('reports a failing lookup as an error', async () => {
    h.lookup.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['error']);
  });

  it('switching it off returns to normal playing (and the state can be read)', async () => {
    expect(h.pipeline.isEditMode()).toBe(true);
    h.pipeline.setEditMode(false);
    expect(h.pipeline.isEditMode()).toBe(false);
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started']);
  });
});

describe('ScanPipeline: per-tag rescan and removal rules', () => {
  const FOLDER = {
    type: 'local_folder_playlist',
    relativeFolderPath: 'Hoerspiele',
    sortMode: 'name',
    shuffle: false,
    resumeTrackIndex: 2,
    resumePositionMs: 100,
  } as const;

  /** Stores the tag with its own options and scans it twice (second scan after the debounce window). */
  async function scanTwice(action: TagAction): Promise<void> {
    h.mappings.set(NTAG_KEY, makeMapping({ tagKey: NTAG_KEY, label: 'Pumuckl', action }));
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
  }

  it('"stop" stops the playback instead of pausing, whatever the general policy says', async () => {
    await scanTwice({ ...AUDIO, rescanMode: 'stop' });
    expect(kinds()).toEqual(['started', 'controlled']);
    expect(h.outcomes[1]).toMatchObject({ kind: 'controlled', control: 'stop' });
    expect(h.playback.stop).toHaveBeenCalledOnce();
    expect(h.playback.togglePause).not.toHaveBeenCalled();
    expect(h.executed).toHaveLength(1);
    expect(h.history.map((e) => e.outcome)).toEqual(['success', 'success']);
  });

  it('"next" skips to the next track of a playlist', async () => {
    await scanTwice({ ...FOLDER, rescanMode: 'next' });
    expect(h.outcomes[1]).toMatchObject({ kind: 'controlled', control: 'next' });
    expect(h.playback.next).toHaveBeenCalledOnce();
    expect(h.executed).toHaveLength(1);
  });

  it('"restart" starts again from the beginning (fresh) even when the general policy is "ignore"', async () => {
    h.settings.sameTagPolicy = 'ignore';
    await scanTwice({ ...AUDIO, rescanMode: 'restart' });
    expect(kinds()).toEqual(['started', 'restarted']);
    expect(h.executed).toHaveLength(2);
    expect(h.executed[0]?.context).not.toHaveProperty('fresh');
    expect(h.executed[1]?.context).toMatchObject({ fresh: true });
  });

  it('"toggle_pause" pauses even when the general policy is "ignore"', async () => {
    h.settings.sameTagPolicy = 'ignore';
    await scanTwice({ ...AUDIO, rescanMode: 'toggle_pause' });
    expect(kinds()).toEqual(['started', 'toggled']);
    expect(h.playback.togglePause).toHaveBeenCalledOnce();
  });

  it('"ignore" does nothing even when the general policy is "toggle_pause"', async () => {
    await scanTwice({ ...AUDIO, rescanMode: 'ignore' });
    const second = h.outcomes[1];
    expect(second?.kind === 'ignored' && second.reason).toBe('same_tag_policy');
    expect(h.playback.togglePause).not.toHaveBeenCalled();
    expect(h.executed).toHaveLength(1);
  });

  it('without an own rule the general policy still decides', async () => {
    await scanTwice(AUDIO);
    expect(kinds()).toEqual(['started', 'toggled']);
  });

  it('nothing is playing: the tag simply starts, whatever its rule', async () => {
    h.playback.isActive.mockReturnValue(false);
    await scanTwice({ ...AUDIO, rescanMode: 'stop' });
    expect(kinds()).toEqual(['started', 'started']);
    expect(h.playback.stop).not.toHaveBeenCalled();
    expect(h.executed).toHaveLength(2);
  });

  it('after a removal pause the same tag always resumes, also with the rule "ignore"', async () => {
    h.settings.pauseOnTagRemoved = true;
    h.mappings.set(
      NTAG_KEY,
      makeMapping({ tagKey: NTAG_KEY, action: { ...AUDIO, rescanMode: 'ignore' } }),
    );
    await h.pipeline.handle(tag());
    await h.pipeline.handle({ type: 'tag_lost', source: 'web_nfc' });
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'tag_lost', 'toggled']);
  });

  it('a failing stop is reported and recorded', async () => {
    h.playback.stop.mockResolvedValueOnce(err(createError('ERR_MEDIA_CODEC_UNSUPPORTED')));
    await scanTwice({ ...AUDIO, rescanMode: 'stop' });
    expect(kinds()).toEqual(['started', 'error']);
    expect(h.history[1]).toMatchObject({
      outcome: 'error',
      errorCode: 'ERR_MEDIA_CODEC_UNSUPPORTED',
    });
  });

  it('a modifier card ignores rescan rules (it always runs again)', async () => {
    h.mappings.set(
      NTAG_KEY,
      makeMapping({ tagKey: NTAG_KEY, action: { type: 'modifier_admin_mode' } }),
    );
    await h.pipeline.handle(tag());
    h.clock.ms = 5000;
    await h.pipeline.handle(tag());
    expect(kinds()).toEqual(['started', 'started']);
  });

  it('"keep playing" overrides the general pause on removal', async () => {
    h.settings.pauseOnTagRemoved = true;
    h.mappings.set(
      NTAG_KEY,
      makeMapping({ tagKey: NTAG_KEY, action: { ...AUDIO, removeMode: 'continue' } }),
    );
    await h.pipeline.handle(tag());
    await h.pipeline.handle({ type: 'tag_lost', source: 'web_nfc' });
    expect(h.playback.pause).not.toHaveBeenCalled();
    expect(kinds()).toEqual(['started', 'tag_lost']);
  });

  it('"pause" overrides a general setting that keeps playing', async () => {
    h.settings.pauseOnTagRemoved = false;
    h.mappings.set(
      NTAG_KEY,
      makeMapping({ tagKey: NTAG_KEY, action: { ...AUDIO, removeMode: 'pause' } }),
    );
    await h.pipeline.handle(tag());
    await h.pipeline.handle({ type: 'tag_lost', source: 'web_nfc' });
    expect(h.playback.pause).toHaveBeenCalledOnce();
  });

  it('removal of a tag that never ran follows the general setting', async () => {
    h.settings.pauseOnTagRemoved = true;
    await h.pipeline.handle({ type: 'tag_lost', source: 'web_nfc' });
    expect(h.playback.pause).toHaveBeenCalledOnce();
  });

  it('the removal rule of the LAST tag counts, not that of an earlier one', async () => {
    h.settings.pauseOnTagRemoved = false;
    h.mappings.set(
      NTAG_KEY,
      makeMapping({ tagKey: NTAG_KEY, action: { ...AUDIO, removeMode: 'pause' } }),
    );
    h.mappings.set('uid:AABBCCDD', makeMapping({ tagKey: 'uid:AABBCCDD', action: AUDIO }));
    await h.pipeline.handle(tag());
    await h.pipeline.handle(tag('AA:BB:CC:DD'));
    await h.pipeline.handle({ type: 'tag_lost', source: 'web_nfc' });
    expect(h.playback.pause).not.toHaveBeenCalled();
  });
});
