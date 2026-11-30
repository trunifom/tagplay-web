import { describe, expect, it } from 'vitest';
import errorsSchema from '../../schemas/errors.v1.schema.json';
import { ERROR_CATALOG, ERROR_CODES, createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';

describe('Fehlermodell (errors.v1.schema.json)', () => {
  it('deckt exakt die Codes des geteilten Schemas ab', () => {
    expect([...ERROR_CODES].sort()).toEqual([...errorsSchema.properties.code.enum].sort());
  });

  it('verwendet nur Kategorien aus dem Schema', () => {
    const categories = new Set<string>(errorsSchema.properties.category.enum);
    for (const code of ERROR_CODES) {
      expect(categories.has(ERROR_CATALOG[code].category)).toBe(true);
    }
  });

  it('erzeugt einen vollstaendigen TagPlayError', () => {
    const e = createError('ERR_NFC_RANDOM_UID', 'uid:08A1B2C3');
    expect(e).toEqual({
      code: 'ERR_NFC_RANDOM_UID',
      category: 'nfc',
      recoverable: true,
      userMessageKey: 'error.ERR_NFC_RANDOM_UID',
      technicalDetail: 'uid:08A1B2C3',
    });
  });

  it('setzt technicalDetail standardmaessig auf null', () => {
    expect(createError('ERR_CONFIG_SCHEMA_INVALID').technicalDetail).toBeNull();
  });

  it('liefert fuer jeden Code die Pflichtfelder des Schemas', () => {
    for (const code of ERROR_CODES) {
      const e = createError(code);
      for (const field of errorsSchema.required) {
        expect(e).toHaveProperty(field);
      }
    }
  });
});

describe('Result', () => {
  it('ok() und err() bilden die Diskriminierung ab', () => {
    const good = ok(42);
    const bad = err(createError('ERR_CONFIG_VALUE_OUT_OF_RANGE'));
    expect(good).toEqual({ ok: true, value: 42 });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe('ERR_CONFIG_VALUE_OUT_OF_RANGE');
  });
});
