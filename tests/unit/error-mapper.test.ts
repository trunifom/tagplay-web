import { describe, expect, it } from 'vitest';
import { mapDomError } from '../../src/domain/error-mapper';

const dom = (name: string, message = 'x'): DOMException => new DOMException(message, name);

describe('mapDomError: NFC (Web NFC NDEFReader)', () => {
  it('mappt die dokumentierten Fehlertypen', () => {
    expect(mapDomError(dom('NotSupportedError'), 'nfc').code).toBe('ERR_NFC_UNSUPPORTED');
    expect(mapDomError(dom('InvalidStateError'), 'nfc').code).toBe('ERR_NFC_UNSUPPORTED');
    expect(mapDomError(dom('NotAllowedError'), 'nfc').code).toBe('ERR_NFC_PERMISSION_DENIED');
    expect(mapDomError(dom('NotReadableError'), 'nfc').code).toBe('ERR_NFC_DISABLED');
  });

  it('faellt fuer Unbekanntes auf ERR_NFC_UNSUPPORTED zurueck', () => {
    expect(mapDomError(new Error('?'), 'nfc').code).toBe('ERR_NFC_UNSUPPORTED');
  });
});

describe('mapDomError: Medien (FSA/OPFS/Audio)', () => {
  it('mappt die dokumentierten Fehlertypen', () => {
    expect(mapDomError(dom('AbortError'), 'media').code).toBe('ERR_MEDIA_PICKER_ABORTED');
    expect(mapDomError(dom('NotFoundError'), 'media').code).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(mapDomError(dom('NotAllowedError'), 'media').code).toBe('ERR_MEDIA_PERMISSION_REVOKED');
    expect(mapDomError(dom('SecurityError'), 'media').code).toBe('ERR_MEDIA_PERMISSION_REVOKED');
    expect(mapDomError(dom('NotSupportedError'), 'media').code).toBe('ERR_MEDIA_CODEC_UNSUPPORTED');
    expect(mapDomError(dom('EncodingError'), 'media').code).toBe('ERR_MEDIA_CODEC_UNSUPPORTED');
  });

  it('faellt fuer Unbekanntes auf ERR_MEDIA_FILE_NOT_FOUND zurueck', () => {
    expect(mapDomError(new Error('?'), 'media').code).toBe('ERR_MEDIA_FILE_NOT_FOUND');
  });
});

describe('mapDomError: YouTube/Netz, Speicher, Konfiguration', () => {
  it('mappt Netzwerkfehler auf ERR_YT_OFFLINE und Unbekanntes auf ERR_YT_OEMBED_FAILED', () => {
    expect(mapDomError(new TypeError('Failed to fetch'), 'youtube').code).toBe('ERR_YT_OFFLINE');
    expect(mapDomError(dom('NetworkError'), 'youtube').code).toBe('ERR_YT_OFFLINE');
    expect(mapDomError(new Error('boom'), 'youtube').code).toBe('ERR_YT_OEMBED_FAILED');
  });

  it('mappt Quota-Fehler in jedem Kontext auf ERR_STORAGE_QUOTA_EXCEEDED', () => {
    for (const context of ['nfc', 'media', 'youtube', 'storage', 'config'] as const) {
      expect(mapDomError(dom('QuotaExceededError'), context).code).toBe(
        'ERR_STORAGE_QUOTA_EXCEEDED',
      );
    }
  });

  it('nutzt Fallbacks fuer Speicher und Konfiguration', () => {
    expect(mapDomError(new Error('x'), 'storage').code).toBe('ERR_DB_MIGRATION_FAILED');
    expect(mapDomError(new Error('x'), 'config').code).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });
});

describe('mapDomError: technicalDetail', () => {
  it('enthaelt Namen und Meldung', () => {
    expect(mapDomError(dom('NotFoundError', 'Datei fehlt'), 'media').technicalDetail).toBe(
      'NotFoundError: Datei fehlt',
    );
  });

  it('verarbeitet Nicht-Error-Werte, ohne zu werfen', () => {
    expect(mapDomError('text', 'config').technicalDetail).toBe('text');
    expect(mapDomError(null, 'config').technicalDetail).toBe('null');
    expect(mapDomError(undefined, 'config').technicalDetail).toBe('undefined');
    expect(mapDomError({ name: 'QuotaExceededError' }, 'config').code).toBe(
      'ERR_STORAGE_QUOTA_EXCEEDED',
    );
  });

  it('erkennt Dexie-Fehler mit innerem Quota-Fehler', () => {
    const wrapped = Object.assign(new Error('wrapped'), {
      name: 'AbortError',
      inner: dom('QuotaExceededError'),
    });
    expect(mapDomError(wrapped, 'storage').code).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });
});
