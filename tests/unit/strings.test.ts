import { describe, expect, it } from 'vitest';
import { ERROR_CODES, createError } from '../../src/domain/errors';
import {
  BACKUP_TEXT,
  ERROR_MESSAGES,
  messageForCode,
  messageForError,
} from '../../src/ui/shared/strings';
import { setLanguage } from '../../src/ui/shared/i18n';

describe('error messages', () => {
  it('has a non-empty German message for every error code', () => {
    for (const code of ERROR_CODES) {
      const message = ERROR_MESSAGES[code];
      expect(message.length, code).toBeGreaterThan(10);
      expect(message, code).not.toContain('ERR_'); // never show raw codes to people
    }
  });

  it('never exposes technical details in the user message', () => {
    const error = createError('ERR_BACKUP_INVALID_JSON', 'mappings[3]: secret label detail');
    expect(messageForError(error)).toBe(ERROR_MESSAGES.ERR_BACKUP_INVALID_JSON);
    expect(messageForError(error)).not.toContain('secret');
  });

  it('gives an unknown code (imported backup, newer app version) a general message, never an empty line', () => {
    const message = messageForCode('ERR_FROM_THE_FUTURE');
    expect(message.length).toBeGreaterThan(10);
    expect(message).not.toContain('ERR_');
    expect(messageForCode('ERR_STORAGE_UNAVAILABLE')).toBe(ERROR_MESSAGES.ERR_STORAGE_UNAVAILABLE);
    try {
      setLanguage('en');
      expect(messageForCode('ERR_FROM_THE_FUTURE')).toContain('Something went wrong');
    } finally {
      setLanguage('de');
    }
  });

  it('explains the random-UID block without jargon about APDUs', () => {
    expect(messageForError(createError('ERR_NFC_RANDOM_UID'))).toContain('Bankkarte');
  });
});

describe('backup texts', () => {
  it('formats counts into readable sentences', () => {
    expect(BACKUP_TEXT.previewAdded(3)).toContain('3');
    expect(BACKUP_TEXT.storageUsed('1.0 MB', '2.0 GB', '0.1')).toBe(
      '1.0 MB von 2.0 GB belegt (0.1 %)',
    );
    expect(BACKUP_TEXT.exportDone('x.json')).toContain('x.json');
  });

  it('describes all three import modes', () => {
    for (const mode of ['merge', 'overwrite', 'replace'] as const) {
      const [name, description] = BACKUP_TEXT.importModes[mode];
      expect(name.length).toBeGreaterThan(3);
      expect(description.length).toBeGreaterThan(10);
    }
  });
});
