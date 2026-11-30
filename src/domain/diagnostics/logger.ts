import type { LogLevel } from '../config/types';
import type { ErrorCode, TagPlayError } from '../errors';

/** Pflichtenheft 9.2: Ringpuffer der letzten 500 Ereignisse. */
export const DEFAULT_LOG_CAPACITY = 500;
const MAX_MESSAGE_LENGTH = 500;
const MAX_CONTEXT_VALUE_LENGTH = 200;
const LOG_EXPORT_SCHEMA_VERSION = 1;
const REDACTED = '[redacted]';
const REDACTED_NUMBER = '[redacted-number]';

const LEVEL_RANK: Record<LogLevel, number> = { error: 0, warn: 1, info: 2, debug: 3 };

/** Woerter in Kontext-Schluesseln (camelCase/snake_case), deren Werte nie protokolliert werden. */
const SENSITIVE_WORDS: ReadonlySet<string> = new Set([
  'pass',
  'password',
  'pin',
  'pinhash',
  'secret',
  'token',
  'pan',
  'cvv',
  'card',
  'credential',
  'credentials',
  'authorization',
  'auth',
  'content',
  'payload',
]);

/** 13-19 Ziffern (ggf. mit Leerzeichen/Bindestrichen) = moegliche Kartennummer; UIDs ("uid:...") sind ausgenommen. */
const CARD_NUMBER_PATTERN = /(?<!uid:)\b\d(?:[ -]?\d){12,18}\b/gi;

export type LogValue = string | number | boolean | null;
export type LogContext = Readonly<Record<string, LogValue>>;

export interface LogEntry {
  readonly timestamp: string;
  readonly level: LogLevel;
  readonly message: string;
  readonly code: ErrorCode | null;
  readonly context: LogContext;
}

export interface DiagnosticLoggerOptions {
  /** Liefert die aktuelle Stufe (debug.logLevel) - Aenderungen wirken live. */
  getLevel: () => LogLevel;
  now?: () => Date;
  /** Fixed ring-buffer size. Ignored when `getCapacity` is given. */
  capacity?: number;
  /** Live ring-buffer size (pwa.diagnostics.logBufferSize); changes apply on the next log call. */
  getCapacity?: () => number;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function scrub(text: string, max: number): string {
  return truncate(text.replace(CARD_NUMBER_PATTERN, REDACTED_NUMBER), max);
}

function isSensitiveKey(key: string): boolean {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  return words.some((word) => SENSITIVE_WORDS.has(word));
}

function sanitizeContext(context: LogContext): LogContext {
  const clean: Record<string, LogValue> = {};
  for (const [key, value] of Object.entries(context)) {
    if (isSensitiveKey(key)) {
      clean[key] = REDACTED;
    } else {
      clean[key] = typeof value === 'string' ? scrub(value, MAX_CONTEXT_VALUE_LENGTH) : value;
    }
  }
  return clean;
}

/**
 * Datensparsames, ringpufferbegrenztes Diagnoselog. Speichert keine Dateiinhalte, Passwoerter oder
 * Zahlungsdaten: sensible Schluessel und kartenaehnliche Zahlenfolgen werden geschwaerzt.
 */
export class DiagnosticLogger {
  private readonly getLevel: () => LogLevel;
  private readonly now: () => Date;
  private readonly getCapacity: () => number;
  private entries: LogEntry[] = [];

  constructor(options: DiagnosticLoggerOptions) {
    this.getLevel = options.getLevel;
    this.now = options.now ?? (() => new Date());
    const fixed = options.capacity ?? DEFAULT_LOG_CAPACITY;
    this.getCapacity = options.getCapacity ?? (() => fixed);
  }

  log(
    level: LogLevel,
    message: string,
    context: LogContext = {},
    code: ErrorCode | null = null,
  ): void {
    if (LEVEL_RANK[level] > LEVEL_RANK[this.getLevel()]) return;
    this.entries.push({
      timestamp: this.now().toISOString(),
      level,
      message: scrub(message, MAX_MESSAGE_LENGTH),
      code,
      context: sanitizeContext(context),
    });
    // Evict the oldest entries; evaluated on every call so a shrinking config value takes effect at once.
    const capacity = this.getCapacity();
    if (this.entries.length > capacity) {
      this.entries = this.entries.slice(this.entries.length - capacity);
    }
  }

  error(message: string, context?: LogContext): void {
    this.log('error', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log('warn', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log('info', message, context);
  }

  debug(message: string, context?: LogContext): void {
    this.log('debug', message, context);
  }

  /** Protokolliert einen TagPlayError: recoverable -> warn, sonst error. */
  logError(error: TagPlayError, context: LogContext = {}): void {
    const message =
      error.technicalDetail === null ? error.code : `${error.code}: ${error.technicalDetail}`;
    this.log(error.recoverable ? 'warn' : 'error', message, context, error.code);
  }

  getEntries(): readonly LogEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }

  /** Export fuer den Erweiterten Modus (Gate: features.enableDiagnosticLogExport liegt beim Aufrufer). */
  exportJson(): string {
    return JSON.stringify(
      {
        schemaVersion: LOG_EXPORT_SCHEMA_VERSION,
        exportedAt: this.now().toISOString(),
        entries: this.entries,
      },
      null,
      2,
    );
  }
}
