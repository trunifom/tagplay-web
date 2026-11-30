import { beforeAll, describe, expect, it } from 'vitest';
import { composeLayered, createSanitizeContext } from '../../src/domain/config/project-config';
import { sanitizeOverrides } from '../../src/domain/config/sanitize';
import type { SanitizeContext } from '../../src/domain/config/sanitize';
import type { JsonObject } from '../../src/domain/json';
import { loadBundle } from './helpers';

let ctx: SanitizeContext;

beforeAll(() => {
  ctx = createSanitizeContext(composeLayered(loadBundle(), 'prod'));
});

function codes(input: unknown, context: SanitizeContext = ctx): string[] {
  return sanitizeOverrides(input, context).issues.map((i) => i.code);
}

describe('sanitizeOverrides: gueltige Werte', () => {
  it('uebernimmt gueltige Overrides unveraendert', () => {
    const input = { nfc: { debounceMs: 1500, sameTagPolicy: 'restart' }, ui: { mode: 'simple' } };
    const result = sanitizeOverrides(input, ctx);
    expect(result.clean).toEqual(input);
    expect(result.issues).toEqual([]);
  });

  it('akzeptiert Werte exakt auf den Grenzen', () => {
    const input = {
      nfc: { debounceMs: 500 },
      storage: { historyMaxEntries: 2000 },
      kids: { maxVolumePercent: 10 },
      ui: { simple: { buttonSizeScale: 1.5, gridColumns: 3, minTouchTargetDp: 64 } },
    };
    expect(sanitizeOverrides(input, ctx).issues).toEqual([]);
  });

  it('erlaubt Feature-Flags als Overrides', () => {
    expect(sanitizeOverrides({ features: { enableTagSimulator: true } }, ctx).issues).toEqual([]);
  });

  it('akzeptiert string und null fuer Referenz null (pinHash)', () => {
    expect(sanitizeOverrides({ kids: { pinHash: 'abc' } }, ctx).issues).toEqual([]);
    expect(sanitizeOverrides({ kids: { pinHash: null } }, ctx).issues).toEqual([]);
    expect(codes({ kids: { pinHash: 5 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });

  it('liefert fuer leere Eingabe ein leeres Ergebnis', () => {
    expect(sanitizeOverrides({}, ctx)).toEqual({ clean: {}, issues: [] });
  });

  it('kopiert Eingaben (keine geteilten Referenzen)', () => {
    const input = { nfc: { debounceMs: 1500 } };
    const result = sanitizeOverrides(input, ctx);
    (result.clean['nfc'] as JsonObject)['debounceMs'] = 1;
    expect(input.nfc.debounceMs).toBe(1500);
  });
});

describe('sanitizeOverrides: Grenzwert-Fallback', () => {
  it('verwirft Werte ausserhalb des Bereichs mit ERR_CONFIG_VALUE_OUT_OF_RANGE', () => {
    for (const value of [100, 499, 5001, 99999]) {
      const result = sanitizeOverrides({ nfc: { debounceMs: value } }, ctx);
      expect(result.clean).toEqual({});
      expect(result.issues.map((i) => i.code)).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
      expect(result.issues[0]?.technicalDetail).toContain('nfc.debounceMs');
    }
  });

  it('prueft Lautstaerke- und Verlaufsgrenzen aus dem Schema', () => {
    expect(codes({ kids: { maxVolumePercent: 9 } })).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(codes({ kids: { maxVolumePercent: 101 } })).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(codes({ storage: { historyMaxEntries: 49 } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ storage: { historyMaxEntries: 2001 } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
  });

  it('prueft Enums aus dem Schema', () => {
    expect(codes({ ui: { theme: 'neon' } })).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(codes({ ui: { mode: 'expert' } })).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(codes({ kids: { parentalGateType: 'retina' } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ debug: { logLevel: 'trace' } })).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
  });

  it('prueft Wertebereiche des Einstellungskatalogs (Pflichtenheft 6.2)', () => {
    expect(codes({ ui: { simple: { buttonSizeScale: 0.9 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ ui: { simple: { buttonSizeScale: 1.6 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ ui: { simple: { gridColumns: 4 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ ui: { simple: { minTouchTargetDp: 63 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ media: { youtubeOpenMode: 'popup' } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
  });

  it('behaelt gueltige Nachbarwerte, wenn ein Wert verworfen wird', () => {
    const result = sanitizeOverrides(
      { nfc: { debounceMs: 100, sameTagPolicy: 'ignore' }, ui: { mode: 'simple' } },
      ctx,
    );
    expect(result.clean).toEqual({ nfc: { sameTagPolicy: 'ignore' }, ui: { mode: 'simple' } });
    expect(result.issues).toHaveLength(1);
  });

  it('nutzt dynamische Grenzen aus nfc.profiles.json', () => {
    const layered: JsonObject = {
      nfc: { debounceMs: 2000 },
      nfcProfiles: { debounceBoundsMs: { min: 1000, max: 3000, default: 2000 } },
    };
    const custom = createSanitizeContext(layered);
    expect(codes({ nfc: { debounceMs: 800 } }, custom)).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(codes({ nfc: { debounceMs: 3500 } }, custom)).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(codes({ nfc: { debounceMs: 1500 } }, custom)).toEqual([]);
  });
});

describe('sanitizeOverrides: Struktur- und Typfehler', () => {
  it('meldet Typfehler als ERR_CONFIG_SCHEMA_INVALID', () => {
    expect(codes({ nfc: { debounceMs: '2000' } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ nfc: { debounceMs: 1500.5 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ ui: { animationsEnabled: 'yes' } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ features: { enableTagSimulator: 1 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });

  it('weist nicht-endliche und nicht-serialisierbare Werte ab', () => {
    expect(codes({ nfc: { debounceMs: Number.NaN } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ nfc: { debounceMs: Number.POSITIVE_INFINITY } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
    expect(codes({ nfc: { debounceMs: undefined } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ nfc: { debounceMs: () => 1 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });

  it('weist unbekannte Schluessel ab', () => {
    expect(codes({ nfc: { doesNotExist: 1 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ unknownRoot: { a: 1 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });

  it('weist code-only Bereiche ab (themes, layout, nfcProfiles, schemaVersion)', () => {
    expect(codes({ themes: { light: { primary: '#000000' } } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
    expect(codes({ layout: { borderRadiusSimpleDp: 1 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ nfcProfiles: { randomUidPrefixHex: '09' } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
    expect(codes({ schemaVersion: 2 })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });

  it('weist Objekt/Blatt-Verwechslungen ab', () => {
    expect(codes({ nfc: 5 })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ ui: { simple: 3 } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ nfc: { debounceMs: { a: 1 } } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ nfc: [1] })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });

  it('weist Nicht-Objekte als Gesamteingabe ab', () => {
    for (const input of [null, 5, 'x', [1], undefined]) {
      const result = sanitizeOverrides(input, ctx);
      expect(result.clean).toEqual({});
      expect(result.issues.map((i) => i.code)).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    }
  });

  it('blockt gefaehrliche Schluessel (Prototype Pollution)', () => {
    const malicious = JSON.parse(
      '{"__proto__":{"polluted":true},"nfc":{"constructor":1,"debounceMs":1500}}',
    ) as unknown;
    const result = sanitizeOverrides(malicious, ctx);
    expect(result.clean).toEqual({ nfc: { debounceMs: 1500 } });
    expect(result.issues.map((i) => i.code)).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('prueft Arrays elementweise auf primitive JSON-Werte', () => {
    const custom = createSanitizeContext({ ui: { tags: ['a'], plain: 1 } });
    expect(codes({ ui: { tags: ['b', 'c'] } }, custom)).toEqual([]);
    expect(codes({ ui: { tags: 'b' } }, custom)).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ ui: { tags: [{ a: 1 }] } }, custom)).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ ui: { tags: [undefined] } }, custom)).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ ui: { plain: [1] } }, custom)).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });
});

describe('sanitizeOverrides: web-only pwa settings', () => {
  it('accepts valid pwa overrides', () => {
    const input = {
      pwa: {
        storage: { quotaWarnPercent: 90, requestPersistentStorage: false },
        backup: {
          defaultImportMode: 'overwrite',
          maxImportFileMb: 25,
          fileNamePrefix: 'my-backup_1',
        },
        history: { pageSize: 100 },
        diagnostics: { logBufferSize: 1000 },
        input: { qrScanIntervalMs: 500, qrFormats: ['qr_code', 'ean_13'] },
      },
    };
    expect(sanitizeOverrides(input, ctx)).toEqual({ clean: input, issues: [] });
  });

  it('rejects out-of-range and malformed pwa values with the right error class', () => {
    expect(codes({ pwa: { storage: { quotaWarnPercent: 0 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { storage: { quotaWarnPercent: 100 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { backup: { defaultImportMode: 'delete_all' } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { backup: { fileNamePrefix: 'bad name!' } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { backup: { maxImportFileMb: 0 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { history: { pageSize: 5 } } })).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(codes({ pwa: { diagnostics: { logBufferSize: 10 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { input: { qrScanIntervalMs: 10 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { input: { qrFormats: 'qr_code' } } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
    expect(codes({ pwa: { input: { unknownKey: 1 } } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
  });
});

describe('sanitizeOverrides: pwa.media settings', () => {
  it('accepts valid media overrides', () => {
    const input = {
      pwa: {
        media: {
          audioExtensions: ['mp3', 'flac'],
          folderScanMaxDepth: 8,
          folderScanMaxFiles: 500,
          opfsCacheEnabled: false,
          opfsCacheMaxFileMb: 10.5,
          positionStateMinDurationSec: 0,
          defaultSortMode: 'name_desc',
        },
      },
    };
    expect(sanitizeOverrides(input, ctx)).toEqual({ clean: input, issues: [] });
  });

  it('rejects invalid media values', () => {
    expect(codes({ pwa: { media: { audioExtensions: [] } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { media: { audioExtensions: ['MP3'] } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { media: { videoExtensions: [1] } } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
    expect(codes({ pwa: { media: { folderScanMaxDepth: 0 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { media: { folderScanMaxFiles: 5 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { media: { opfsCacheMaxFileMb: 0 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { media: { defaultSortMode: 'random' } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { media: { opfsCacheEnabled: 'yes' } } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
  });
});

describe('sanitizeOverrides: pwa.youtube / modifiers / share', () => {
  it('accepts valid values', () => {
    const input = {
      pwa: {
        youtube: {
          useIntentLinks: false,
          embedWidthPx: 640,
          embedHeightPx: 360,
          embedAutoplay: false,
        },
        modifiers: { sleepTimerPresetsMin: [5, 90] },
        share: { enabled: false },
      },
    };
    expect(sanitizeOverrides(input, ctx)).toEqual({ clean: input, issues: [] });
  });

  it('enforces the YouTube minimum embed size of 200x200 px (no hidden players)', () => {
    expect(codes({ pwa: { youtube: { embedWidthPx: 199 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { youtube: { embedHeightPx: 1 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { youtube: { embedWidthPx: 200, embedHeightPx: 200 } } })).toEqual([]);
    expect(codes({ pwa: { youtube: { embedWidthPx: 5000 } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
  });

  it('validates the sleep timer presets element by element', () => {
    expect(codes({ pwa: { modifiers: { sleepTimerPresetsMin: [] } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { modifiers: { sleepTimerPresetsMin: [0] } } })).toEqual([
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(codes({ pwa: { modifiers: { sleepTimerPresetsMin: [1.5] } } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
    expect(codes({ pwa: { modifiers: { sleepTimerPresetsMin: ['a'] } } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
  });

  it('rejects non-boolean flags', () => {
    expect(codes({ pwa: { share: { enabled: 'yes' } } })).toEqual(['ERR_CONFIG_SCHEMA_INVALID']);
    expect(codes({ pwa: { youtube: { embedPrivacyMode: 1 } } })).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
    ]);
  });
});
