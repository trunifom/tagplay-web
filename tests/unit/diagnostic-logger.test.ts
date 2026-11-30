import { describe, expect, it } from 'vitest';
import { DEFAULT_LOG_CAPACITY, DiagnosticLogger } from '../../src/domain/diagnostics/logger';
import type { LogLevel } from '../../src/domain/config/types';
import { createError } from '../../src/domain/errors';

const FIXED = new Date('2026-11-30T09:00:00.000Z');

function make(
  level: LogLevel = 'debug',
  capacity?: number,
): { logger: DiagnosticLogger; setLevel: (l: LogLevel) => void } {
  let current = level;
  const logger = new DiagnosticLogger({ getLevel: () => current, now: () => FIXED, capacity });
  return { logger, setLevel: (l) => (current = l) };
}

describe('DiagnosticLogger: Ringpuffer', () => {
  it('begrenzt standardmaessig auf die letzten 500 Ereignisse', () => {
    expect(DEFAULT_LOG_CAPACITY).toBe(500);
    const { logger } = make();
    for (let i = 0; i < 520; i += 1) logger.info(`event ${i}`);
    const entries = logger.getEntries();
    expect(entries).toHaveLength(500);
    expect(entries[0]?.message).toBe('event 20');
    expect(entries[499]?.message).toBe('event 519');
  });

  it('verdraengt die aeltesten Eintraege bei kleiner Kapazitaet', () => {
    const { logger } = make('debug', 3);
    for (const n of [1, 2, 3, 4, 5]) logger.info(`e${n}`);
    expect(logger.getEntries().map((e) => e.message)).toEqual(['e3', 'e4', 'e5']);
  });

  it('clear() leert den Puffer', () => {
    const { logger } = make();
    logger.info('x');
    logger.clear();
    expect(logger.getEntries()).toEqual([]);
  });

  it('liefert Kopien (Aussen kann den Puffer nicht veraendern)', () => {
    const { logger } = make();
    logger.info('x', { a: 1 });
    const first = logger.getEntries();
    (first as unknown[]).length = 0;
    expect(logger.getEntries()).toHaveLength(1);
  });
});

describe('DiagnosticLogger: Log-Level aus der Config', () => {
  it('filtert nach der konfigurierten Stufe', () => {
    const { logger, setLevel } = make('warn');
    logger.error('e');
    logger.warn('w');
    logger.info('i');
    logger.debug('d');
    expect(logger.getEntries().map((e) => e.level)).toEqual(['error', 'warn']);
    setLevel('error');
    logger.warn('w2');
    logger.error('e2');
    expect(logger.getEntries().map((e) => e.message)).toEqual(['e', 'w', 'e2']);
  });

  it('protokolliert bei "debug" alle Stufen (Live-Aenderung wirkt sofort)', () => {
    const { logger, setLevel } = make('error');
    logger.debug('d1');
    setLevel('debug');
    logger.debug('d2');
    expect(logger.getEntries().map((e) => e.message)).toEqual(['d2']);
  });
});

describe('DiagnosticLogger: Eintraege', () => {
  it('traegt Zeitstempel, Level, Code und Kontext', () => {
    const { logger } = make();
    logger.warn('hallo', { tagKey: 'uid:04112233445566', count: 2, ok: true, none: null });
    expect(logger.getEntries()).toEqual([
      {
        timestamp: '2026-11-30T09:00:00.000Z',
        level: 'warn',
        message: 'hallo',
        code: null,
        context: { tagKey: 'uid:04112233445566', count: 2, ok: true, none: null },
      },
    ]);
  });

  it('nutzt ohne Uhr-Injektion die Systemzeit', () => {
    const logger = new DiagnosticLogger({ getLevel: () => 'debug' });
    logger.info('x');
    expect(Number.isNaN(Date.parse(logger.getEntries()[0]?.timestamp ?? ''))).toBe(false);
  });

  it('logError mappt recoverable auf warn und nicht-recoverable auf error', () => {
    const { logger } = make();
    logger.logError(createError('ERR_NFC_RANDOM_UID', 'uid:08A1B2C3'));
    logger.logError(createError('ERR_DB_MIGRATION_FAILED'));
    const [a, b] = logger.getEntries();
    expect(a).toMatchObject({ level: 'warn', code: 'ERR_NFC_RANDOM_UID' });
    expect(a?.message).toContain('uid:08A1B2C3');
    expect(b).toMatchObject({ level: 'error', code: 'ERR_DB_MIGRATION_FAILED' });
    expect(b?.message).toBe('ERR_DB_MIGRATION_FAILED');
  });
});

describe('DiagnosticLogger: Datensparsamkeit', () => {
  it('schwaerzt sensible Kontext-Schluessel', () => {
    const { logger } = make();
    logger.info('x', {
      pin: '1234',
      pinHash: 'abc',
      password: 'pw',
      apiToken: 't',
      fileContent: 'secret bytes',
      card_number: '4111',
      authorization: 'Bearer x',
      relativePath: 'Hoerspiele/a.mp3',
      mapping: 'ok',
    });
    expect(logger.getEntries()[0]?.context).toEqual({
      pin: '[redacted]',
      pinHash: '[redacted]',
      password: '[redacted]',
      apiToken: '[redacted]',
      fileContent: '[redacted]',
      card_number: '[redacted]',
      authorization: '[redacted]',
      relativePath: 'Hoerspiele/a.mp3',
      mapping: 'ok',
    });
  });

  it('schwaerzt kartenaehnliche Zahlenfolgen in Meldung und Kontext', () => {
    const { logger } = make();
    logger.info('Karte 4111 1111 1111 1111 gelesen', { note: '5500-0000-0000-0004' });
    const entry = logger.getEntries()[0];
    expect(entry?.message).toBe('Karte [redacted-number] gelesen');
    expect(entry?.context['note']).toBe('[redacted-number]');
  });

  it('laesst UIDs und kurze Zahlen unveraendert', () => {
    const { logger } = make();
    logger.info('uid:0485C85A402B80 nach 12345 ms');
    expect(logger.getEntries()[0]?.message).toBe('uid:0485C85A402B80 nach 12345 ms');
  });

  it('kuerzt lange Texte', () => {
    const { logger } = make();
    logger.info('x'.repeat(1000), { long: 'y'.repeat(1000) });
    const entry = logger.getEntries()[0];
    expect(entry?.message.length).toBeLessThanOrEqual(501);
    expect(entry?.message.endsWith('…')).toBe(true);
    expect(String(entry?.context['long']).length).toBeLessThanOrEqual(201);
  });
});

describe('DiagnosticLogger: Export', () => {
  it('exportiert versioniertes JSON ohne Rohdaten', () => {
    const { logger } = make();
    logger.warn('w', { password: 'geheim', n: 1 });
    const parsed = JSON.parse(logger.exportJson()) as {
      schemaVersion: number;
      exportedAt: string;
      entries: Array<{ message: string }>;
    };
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.exportedAt).toBe('2026-11-30T09:00:00.000Z');
    expect(parsed.entries).toHaveLength(1);
    expect(JSON.stringify(parsed)).not.toContain('geheim');
  });
});

describe('DiagnosticLogger: config-driven capacity', () => {
  it('follows getCapacity live (a shrinking value evicts old entries on the next log)', () => {
    let capacity = 5;
    const logger = new DiagnosticLogger({ getLevel: () => 'debug', getCapacity: () => capacity });
    for (const n of [1, 2, 3, 4, 5]) logger.info(`e${n}`);
    capacity = 2;
    logger.info('e6');
    expect(logger.getEntries().map((e) => e.message)).toEqual(['e5', 'e6']);
  });
});
