import { describe, expect, it } from 'vitest';
import sample from '../../test-fixtures/backup-v1.sample.json';
import {
  parseBackupText,
  validateBackup,
  validateHistoryEntry,
  validateMapping,
} from '../../src/domain/backup/validate';
import { makeEnvelope, makeHistory, makeMapping } from './factories';

/** Returns the error code of a failed result, or null when the result is ok. */
const code = (result: { ok: boolean; error?: { code: string } }): string | null =>
  result.ok ? null : (result.error?.code ?? null);

describe('parseBackupText', () => {
  it('parses valid JSON', () => {
    expect(parseBackupText('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
  });

  it('reports broken JSON without echoing the content', () => {
    const result = parseBackupText('{ "label": "geheimer Titel" ');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('ERR_BACKUP_INVALID_JSON');
      expect(result.error.technicalDetail).not.toContain('geheimer');
    }
  });
});

describe('validateBackup: reference sample (test-fixtures/backup-v1.sample.json)', () => {
  it('accepts the shared fixture and keeps all of its data', () => {
    const result = validateBackup(sample);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.mappings).toHaveLength(1);
    expect(result.value.mappings[0]?.tagKey).toBe('uid:E004035012345678');
    expect(result.value.settingsOverrides).toEqual(sample.settingsOverrides);
    expect(result.value.history).toEqual([]);
  });

  it('roundtrips: validating the output again yields the same envelope', () => {
    const first = validateBackup(sample);
    if (!first.ok) throw new Error('fixture must be valid');
    expect(validateBackup(JSON.parse(JSON.stringify(first.value)))).toEqual(first);
  });

  it('accepts the full example of the specification (visual, tagMeta, playbackState, history)', () => {
    const full = makeEnvelope({
      mappings: [
        makeMapping({
          visual: { icon: 'auto_stories', colorToken: 'amber', coverImageRef: null },
          tagMeta: { techHint: 'ISO_15693_SLIX_L', uidByteLength: 8, isSimulated: false },
          playbackState: { lastPositionMs: 314000, lastPlayedAt: '2026-11-29T19:12:00Z' },
        }),
        makeMapping({ playbackState: null, visual: null, tagMeta: null }),
      ],
      history: [makeHistory({ errorCode: 'ERR_NFC_RANDOM_UID', outcome: 'error' })],
    });
    expect(validateBackup(full).ok).toBe(true);
  });
});

describe('validateBackup: envelope errors', () => {
  const valid = (): Record<string, unknown> => ({ ...makeEnvelope() });

  it('rejects non-objects', () => {
    for (const raw of [null, undefined, 5, 'x', []]) {
      expect(code(validateBackup(raw))).toBe('ERR_BACKUP_INVALID_JSON');
    }
  });

  it('distinguishes a foreign schemaVersion from a missing one', () => {
    expect(code(validateBackup({ ...valid(), schemaVersion: 2 }))).toBe(
      'ERR_BACKUP_UNSUPPORTED_SCHEMA',
    );
    expect(code(validateBackup({ ...valid(), schemaVersion: undefined }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code(validateBackup({ ...valid(), schemaVersion: '1' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });

  it('rejects invalid envelope fields', () => {
    expect(code(validateBackup({ ...valid(), exportedAt: 'yesterday' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code(validateBackup({ ...valid(), exportedAt: '2026-11-30T09:00:00' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code(validateBackup({ ...valid(), exportedAt: '2026-13-45T09:00:00Z' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code(validateBackup({ ...valid(), sourcePlatform: 'ios' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code(validateBackup({ ...valid(), appVersion: 1 }))).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code(validateBackup({ ...valid(), settingsOverrides: [] }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code(validateBackup({ ...valid(), mappings: {} }))).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code(validateBackup({ ...valid(), history: 'x' }))).toBe('ERR_BACKUP_INVALID_JSON');
  });

  it('treats a missing history as empty and accepts offset date-times', () => {
    const noHistory = valid();
    delete noHistory['history'];
    const result = validateBackup({ ...noHistory, exportedAt: '2026-11-30T09:00:00.123+01:00' });
    expect(result.ok && result.value.history).toEqual([]);
  });

  it('rejects duplicate ids and tagKeys inside one backup', () => {
    const a = makeMapping();
    const dupId = makeMapping({ id: a.id });
    const dupTag = makeMapping({ tagKey: a.tagKey });
    expect(code(validateBackup(makeEnvelope({ mappings: [a, dupId] })))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code(validateBackup(makeEnvelope({ mappings: [a, dupTag] })))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    const h = makeHistory();
    expect(code(validateBackup(makeEnvelope({ history: [h, h] })))).toBe('ERR_BACKUP_INVALID_JSON');
  });

  it('names the failing array index in the error detail', () => {
    const result = validateBackup(
      makeEnvelope({ mappings: [makeMapping(), makeMapping({ label: '' })] }),
    );
    expect(!result.ok && result.error.technicalDetail).toContain('mappings[1]');
  });

  it('propagates history errors with their index', () => {
    const result = validateBackup(
      makeEnvelope({ history: [makeHistory({ outcome: 'weird' as never })] }),
    );
    expect(!result.ok && result.error.technicalDetail).toContain('history[0]');
  });
});

describe('validateMapping', () => {
  const base = (): Record<string, unknown> => ({ ...makeMapping() });

  it('returns a clean copy without unknown fields', () => {
    const result = validateMapping({
      ...base(),
      hacked: true,
      action: { type: 'modifier_admin_mode', extra: 1 },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).not.toHaveProperty('hacked');
      expect(result.value.action).toEqual({ type: 'modifier_admin_mode' });
    }
  });

  it('rejects non-objects and wrong core fields', () => {
    expect(code(validateMapping(null))).toBe('ERR_BACKUP_INVALID_JSON');
    for (const patch of [
      { id: '' },
      { id: 5 },
      { tagKey: 'uid:ZZ' },
      { tagKey: 'uid:0102' },
      { tagKey: 'text' },
      { label: '' },
      { enabled: 'yes' },
      { createdAt: 'x' },
      { updatedAt: 5 },
      { action: { type: 'nope' } },
    ]) {
      expect(code(validateMapping({ ...base(), ...patch }))).toBe('ERR_BACKUP_INVALID_JSON');
    }
  });

  it('accepts ndef: tag keys', () => {
    expect(validateMapping({ ...base(), tagKey: 'ndef:https://example.org/x' }).ok).toBe(true);
  });

  it('rejects malformed optional blocks', () => {
    for (const patch of [
      { visual: 'x' },
      { visual: { icon: 1, colorToken: 'a' } },
      { visual: { icon: 'a', colorToken: 'b', coverImageRef: 5 } },
      { tagMeta: 'x' },
      { tagMeta: { techHint: 'A', uidByteLength: -1, isSimulated: false } },
      { tagMeta: { techHint: 'A', uidByteLength: 7, isSimulated: 'no' } },
      { playbackState: 'x' },
      { playbackState: { lastPositionMs: -5, lastPlayedAt: '2026-11-29T19:12:00Z' } },
      { playbackState: { lastPositionMs: 5, lastPlayedAt: 'nope' } },
    ]) {
      expect(code(validateMapping({ ...base(), ...patch }))).toBe('ERR_BACKUP_INVALID_JSON');
    }
  });

  it('normalises a missing coverImageRef to null', () => {
    const result = validateMapping({ ...base(), visual: { icon: 'a', colorToken: 'b' } });
    expect(result.ok && result.value.visual).toEqual({
      icon: 'a',
      colorToken: 'b',
      coverImageRef: null,
    });
  });

  it('uses the given path prefix in errors', () => {
    const result = validateMapping({ ...base(), label: '' }, 'mappings[4]');
    expect(!result.ok && result.error.technicalDetail).toContain('mappings[4]: label');
  });
});

describe('validateHistoryEntry', () => {
  const base = (): Record<string, unknown> => ({ ...makeHistory() });

  it('accepts valid rows and normalises missing nullable fields', () => {
    const partial = base();
    delete partial['mappingId'];
    delete partial['errorCode'];
    const result = validateHistoryEntry(partial);
    expect(result.ok && result.value.mappingId).toBeNull();
    expect(result.ok && result.value.errorCode).toBeNull();
  });

  it('rejects malformed rows', () => {
    expect(code(validateHistoryEntry('x'))).toBe('ERR_BACKUP_INVALID_JSON');
    for (const patch of [
      { id: '' },
      { tagKey: 'bad' },
      { mappingId: 5 },
      { labelSnapshot: 5 },
      { triggeredBy: 'telepathy' },
      { outcome: 'maybe' },
      { errorCode: 'ERR_MADE_UP' },
      { scannedAt: 'x' },
    ]) {
      expect(code(validateHistoryEntry({ ...base(), ...patch }))).toBe('ERR_BACKUP_INVALID_JSON');
    }
  });

  it('keeps known error codes', () => {
    const result = validateHistoryEntry({
      ...base(),
      outcome: 'error',
      errorCode: 'ERR_YT_OFFLINE',
    });
    expect(result.ok && result.value.errorCode).toBe('ERR_YT_OFFLINE');
  });
});
