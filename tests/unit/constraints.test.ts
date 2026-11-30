import { describe, expect, it } from 'vitest';
import {
  EXTRA_CONSTRAINTS,
  checkConstraint,
  dynamicConstraintsFrom,
} from '../../src/domain/config/constraints';

describe('checkConstraint', () => {
  it('prueft primitive Typen', () => {
    expect(checkConstraint(1, { type: 'integer' })).toBeNull();
    expect(checkConstraint(1.5, { type: 'integer' })?.kind).toBe('type');
    expect(checkConstraint(1.5, { type: 'number' })).toBeNull();
    expect(checkConstraint(Number.NaN, { type: 'number' })?.kind).toBe('type');
    expect(checkConstraint('a', { type: 'string' })).toBeNull();
    expect(checkConstraint(1, { type: 'string' })?.kind).toBe('type');
    expect(checkConstraint(true, { type: 'boolean' })).toBeNull();
    expect(checkConstraint(0, { type: 'boolean' })?.kind).toBe('type');
    expect(checkConstraint(null, { type: 'null' })).toBeNull();
    expect(checkConstraint(0, { type: 'null' })?.kind).toBe('type');
    expect(checkConstraint({ a: 1 }, { type: 'object' })).toBeNull();
    expect(checkConstraint([1], { type: 'object' })?.kind).toBe('type');
    expect(checkConstraint([1], { type: 'array' })).toBeNull();
    expect(checkConstraint({}, { type: 'array' })?.kind).toBe('type');
  });

  it('unterstuetzt Typ-Listen', () => {
    expect(checkConstraint(null, { type: ['string', 'null'] })).toBeNull();
    expect(checkConstraint('x', { type: ['string', 'null'] })).toBeNull();
    expect(checkConstraint(1, { type: ['string', 'null'] })?.kind).toBe('type');
  });

  it('ignoriert unbekannte Typnamen nicht stillschweigend', () => {
    expect(checkConstraint(1, { type: 'banana' })?.kind).toBe('type');
  });

  it('prueft enum und const als Wertebereich', () => {
    expect(checkConstraint('a', { enum: ['a', 'b'] })).toBeNull();
    expect(checkConstraint('c', { enum: ['a', 'b'] })?.kind).toBe('range');
    expect(checkConstraint(1, { const: 1 })).toBeNull();
    expect(checkConstraint(2, { const: 1 })?.kind).toBe('range');
  });

  it('prueft minimum und maximum inklusive der Grenzen', () => {
    const node = { minimum: 10, maximum: 20 };
    expect(checkConstraint(10, node)).toBeNull();
    expect(checkConstraint(20, node)).toBeNull();
    expect(checkConstraint(9, node)?.kind).toBe('range');
    expect(checkConstraint(21, node)?.kind).toBe('range');
  });

  it('wendet minimum/maximum nur auf Zahlen an', () => {
    expect(checkConstraint('abc', { minimum: 10 })).toBeNull();
  });

  it('liefert eine lesbare Detailmeldung', () => {
    expect(checkConstraint(5, { minimum: 10 })?.detail).toContain('>= 10');
    expect(checkConstraint(50, { maximum: 20 })?.detail).toContain('<= 20');
  });
});

describe('EXTRA_CONSTRAINTS (Pflichtenheft 6.2)', () => {
  it('begrenzt buttonSizeScale auf 1.0-1.5 und gridColumns auf 2 oder 3', () => {
    expect(EXTRA_CONSTRAINTS['ui.simple.buttonSizeScale']).toMatchObject({
      minimum: 1,
      maximum: 1.5,
    });
    expect(EXTRA_CONSTRAINTS['ui.simple.gridColumns']).toMatchObject({ enum: [2, 3] });
  });
});

describe('dynamicConstraintsFrom', () => {
  it('leitet debounce-Grenzen aus nfc.profiles.json ab', () => {
    const dyn = dynamicConstraintsFrom({
      nfcProfiles: { debounceBoundsMs: { min: 1000, max: 3000, default: 2000 } },
    });
    expect(dyn['nfc.debounceMs']).toEqual({ type: 'integer', minimum: 1000, maximum: 3000 });
  });

  it('liefert nichts bei fehlenden oder ungueltigen Grenzen', () => {
    expect(dynamicConstraintsFrom({})).toEqual({});
    expect(dynamicConstraintsFrom({ nfcProfiles: { debounceBoundsMs: 5 } })).toEqual({});
    expect(
      dynamicConstraintsFrom({ nfcProfiles: { debounceBoundsMs: { min: 'a', max: 3 } } }),
    ).toEqual({});
    expect(
      dynamicConstraintsFrom({ nfcProfiles: { debounceBoundsMs: { min: 1, max: 'b' } } }),
    ).toEqual({});
  });
});

describe('checkConstraint: string rules', () => {
  it('checks minLength and pattern', () => {
    expect(checkConstraint('abc', { minLength: 3 })).toBeNull();
    expect(checkConstraint('ab', { minLength: 3 })?.kind).toBe('range');
    expect(checkConstraint('ok_1', { pattern: '^[a-z_0-9]+$' })).toBeNull();
    expect(checkConstraint('Not OK', { pattern: '^[a-z_0-9]+$' })?.detail).toContain('must match');
  });

  it('ignores string rules for non-strings', () => {
    expect(checkConstraint(5, { minLength: 3, pattern: '^x$' })).toBeNull();
  });
});

describe('EXTRA_CONSTRAINTS: web-only pwa settings', () => {
  it('covers every pwa leaf of web.defaults.json', () => {
    for (const path of [
      'pwa.storage.requestPersistentStorage',
      'pwa.storage.quotaWarnPercent',
      'pwa.backup.defaultImportMode',
      'pwa.backup.confirmDestructiveImport',
      'pwa.backup.maxImportFileMb',
      'pwa.backup.fileNamePrefix',
      'pwa.history.pageSize',
      'pwa.diagnostics.logBufferSize',
      'pwa.input.qrScanIntervalMs',
      'pwa.input.qrFormats',
      'pwa.input.simulatorRemoveDelayMs',
      'pwa.input.simulatorDoubleTapGapMs',
    ]) {
      expect(EXTRA_CONSTRAINTS[path], path).toBeDefined();
    }
  });
});

describe('checkConstraint: array rules', () => {
  it('checks minItems and the constraint of every item', () => {
    const node = { type: 'array', minItems: 1, items: { type: 'string', pattern: '^[a-z0-9]+$' } };
    expect(checkConstraint(['mp3', 'ogg'], node)).toBeNull();
    expect(checkConstraint([], node)?.detail).toContain('at least 1');
    expect(checkConstraint(['mp3', 'MP3'], node)?.kind).toBe('range');
    expect(checkConstraint(['mp3', 5], node)?.kind).toBe('type');
  });

  it('accepts any array when no array rules are given', () => {
    expect(checkConstraint([1, 'a'], { type: 'array' })).toBeNull();
  });
});
