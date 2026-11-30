import { describe, expect, it } from 'vitest';
import fixtures from '../../test-fixtures/nfc-uids.fixtures.json';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import { admitTag, normalizeTag } from '../../src/domain/nfc/normalizer';
import type { NfcProfiles } from '../../src/domain/nfc/normalizer';
import { loadBundle } from './helpers';

const profiles: NfcProfiles = toEffective(composeLayered(loadBundle(), 'prod')).nfcProfiles;

const NFC_V = 'android.nfc.tech.NfcV';

describe('normalizeTag: geteilte Fixtures (nfc-uids.fixtures.json)', () => {
  for (const testCase of fixtures.cases) {
    it(testCase.name, () => {
      const result = normalizeTag(
        {
          uid: testCase.input,
          techList: testCase.techList,
          isRawAndroidBytes: testCase.isRawAndroidBytes,
        },
        profiles,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.tagKey).toBe(testCase.expectedTagKey);
      expect(result.value.isRandomUid).toBe(testCase.expectedRandomUid);
      if ('expectedTechHint' in testCase) {
        expect(result.value.techHint).toBe(testCase.expectedTechHint);
      }

      const admitted = admitTag(result.value, true);
      if ('expectedError' in testCase) {
        expect(admitted.ok).toBe(false);
        if (!admitted.ok) expect(admitted.error.code).toBe(testCase.expectedError);
      } else {
        expect(admitted.ok).toBe(true);
      }
    });
  }
});

describe('normalizeTag: Bereinigung und Eingabeformate', () => {
  it('entfernt Trennzeichen und Leerzeichen und wandelt in Grossbuchstaben um', () => {
    for (const uid of [
      '00-11-22-33-44-55-66',
      '00:11:22:33:44:55:66',
      '00 11 22 33 44 55 66',
      '00112233445566',
    ]) {
      const result = normalizeTag({ uid }, profiles);
      expect(result.ok && result.value.tagKey).toBe('uid:00112233445566');
    }
    const lower = normalizeTag({ uid: 'ab:cd:ef:01' }, profiles);
    expect(lower.ok && lower.value.uidHex).toBe('ABCDEF01');
  });

  it('nimmt Byte-Arrays und Uint8Array entgegen', () => {
    const fromArray = normalizeTag({ uid: [0x04, 0x85, 0xc8, 0x5a, 0x40, 0x2b, 0x80] }, profiles);
    const fromTyped = normalizeTag({ uid: new Uint8Array([0x1a, 0x2b, 0x3c, 0x4d]) }, profiles);
    expect(fromArray.ok && fromArray.value.tagKey).toBe('uid:0485C85A402B80');
    expect(fromTyped.ok && fromTyped.value.tagKey).toBe('uid:1A2B3C4D');
  });

  it('meldet die Byte-Laenge', () => {
    const result = normalizeTag({ uid: '04-85-c8-5a-40-2b-80' }, profiles);
    expect(result.ok && result.value.byteLength).toBe(7);
  });

  it('weist ungueltige Eingaben typisiert ab', () => {
    const invalid: Array<string | number[]> = [
      '',
      '   ',
      '--::',
      'ZZ:11:22:33',
      'ABC',
      '0102',
      '00112233445566778899AA',
      [],
      [0x01, 0x02],
      [256, 1, 2, 3],
      [-1, 1, 2, 3],
      [1.5, 1, 2, 3],
    ];
    for (const uid of invalid) {
      const result = normalizeTag({ uid }, profiles);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('ERR_NFC_UNSUPPORTED');
    }
  });
});

describe('normalizeTag: ISO-15693-Byte-Reihenfolge (NfcV)', () => {
  const lsbFirst = 'E7:21:01:35:32:03:04:E0';

  it('invertiert rohe Android-NfcV-Bytes (LSB-first -> MSB-first)', () => {
    const result = normalizeTag(
      { uid: lsbFirst, techList: [NFC_V], isRawAndroidBytes: true },
      profiles,
    );
    expect(result.ok && result.value.tagKey).toBe('uid:E0040332350121E7');
  });

  it('invertiert nicht, wenn die Bytes nicht roh von Android stammen', () => {
    const result = normalizeTag(
      { uid: 'E0:04:03:32:35:01:21:E7', techList: [NFC_V], isRawAndroidBytes: false },
      profiles,
    );
    expect(result.ok && result.value.tagKey).toBe('uid:E0040332350121E7');
  });

  it('invertiert nicht ohne NfcV in der techList', () => {
    const result = normalizeTag(
      { uid: lsbFirst, techList: ['android.nfc.tech.NfcA'], isRawAndroidBytes: true },
      profiles,
    );
    expect(result.ok && result.value.tagKey).toBe('uid:E7210135320304E0');
  });

  it('invertiert nicht ohne techList, auch wenn die Bytes roh sind', () => {
    const result = normalizeTag({ uid: lsbFirst, isRawAndroidBytes: true }, profiles);
    expect(result.ok && result.value.tagKey).toBe('uid:E7210135320304E0');
  });

  it('respektiert das Profil-Flag iso15693ReverseByteOrderOnAndroid', () => {
    const off: NfcProfiles = { ...profiles, iso15693ReverseByteOrderOnAndroid: false };
    const result = normalizeTag({ uid: lsbFirst, techList: [NFC_V], isRawAndroidBytes: true }, off);
    expect(result.ok && result.value.tagKey).toBe('uid:E7210135320304E0');
  });
});

describe('normalizeTag: Random-UID-Erkennung (EMV-Schutz)', () => {
  it('erkennt exakt 4 Byte mit Praefix 08', () => {
    const result = normalizeTag({ uid: '08:A1:B2:C3' }, profiles);
    expect(result.ok && result.value.isRandomUid).toBe(true);
  });

  it('erkennt 7-Byte-UIDs mit Praefix 08 NICHT als Random UID', () => {
    const result = normalizeTag({ uid: '08:11:22:33:44:55:66' }, profiles);
    expect(result.ok && result.value.isRandomUid).toBe(false);
  });

  it('erkennt 4-Byte-UIDs mit anderem Praefix nicht als Random UID', () => {
    const result = normalizeTag({ uid: '1A:2B:3C:4D' }, profiles);
    expect(result.ok && result.value.isRandomUid).toBe(false);
    const nearMiss = normalizeTag({ uid: '80:A1:B2:C3' }, profiles);
    expect(nearMiss.ok && nearMiss.value.isRandomUid).toBe(false);
  });

  it('nutzt Laenge und Praefix aus nfc.profiles.json', () => {
    const custom: NfcProfiles = { ...profiles, randomUidByteLength: 7, randomUidPrefixHex: '09' };
    expect(normalizeTag({ uid: '09112233445566' }, custom).ok).toBe(true);
    const random = normalizeTag({ uid: '09112233445566' }, custom);
    expect(random.ok && random.value.isRandomUid).toBe(true);
    const old = normalizeTag({ uid: '08A1B2C3' }, custom);
    expect(old.ok && old.value.isRandomUid).toBe(false);
  });
});

describe('admitTag', () => {
  it('blockiert Random UIDs mit ERR_NFC_RANDOM_UID, wenn rejectRandomUid08 aktiv ist', () => {
    const tag = normalizeTag({ uid: '08A1B2C3' }, profiles);
    if (!tag.ok) throw new Error('normalize failed');
    const admitted = admitTag(tag.value, true);
    expect(admitted.ok).toBe(false);
    if (!admitted.ok) {
      expect(admitted.error.code).toBe('ERR_NFC_RANDOM_UID');
      expect(admitted.error.category).toBe('nfc');
    }
  });

  it('laesst Random UIDs durch, wenn rejectRandomUid08 deaktiviert ist', () => {
    const tag = normalizeTag({ uid: '08A1B2C3' }, profiles);
    if (!tag.ok) throw new Error('normalize failed');
    expect(admitTag(tag.value, false)).toEqual({ ok: true, value: tag.value });
  });
});

describe('normalizeTag: techHint', () => {
  const hint = (uid: string, techList?: string[]): string | undefined => {
    const result = normalizeTag({ uid, techList }, profiles);
    return result.ok ? result.value.techHint : undefined;
  };

  it('klassifiziert anhand der techList', () => {
    expect(hint('04112233445566', ['android.nfc.tech.NfcA', 'android.nfc.tech.Ndef'])).toBe(
      'NFC_A_NTAG',
    );
    expect(hint('1A2B3C4D', ['android.nfc.tech.NfcA', 'android.nfc.tech.MifareClassic'])).toBe(
      'NFC_A_MIFARE_CLASSIC',
    );
    expect(hint('08A1B2C3', ['android.nfc.tech.NfcA', 'android.nfc.tech.IsoDep'])).toBe(
      'ISO_DEP_CARD',
    );
    expect(hint('E0040332350121E7', [NFC_V])).toBe('ISO_15693_SLIX_L');
    expect(hint('E0070332350121E7', [NFC_V])).toBe('ISO_15693');
    expect(hint('04112233445566', ['android.nfc.tech.NfcA'])).toBe('NFC_A_GENERIC');
    expect(hint('01020304', ['android.nfc.tech.NfcB'])).toBe('NFC_B');
    expect(hint('0102030405060708', ['android.nfc.tech.NfcF'])).toBe('NFC_F');
    expect(hint('01020304', ['android.nfc.tech.Unknown'])).toBe('UNKNOWN');
  });

  it('leitet ohne techList (Web NFC) aus Laenge und Praefix ab', () => {
    expect(hint('04112233445566')).toBe('NFC_A_NTAG');
    expect(hint('E0040332350121E7')).toBe('ISO_15693_SLIX_L');
    expect(hint('01020304')).toBe('UNKNOWN');
    expect(hint('0102030405060708')).toBe('UNKNOWN');
  });

  it('klassifiziert Tonies auch bei LSB-first-Eingabe nach der Inversion', () => {
    const result = normalizeTag(
      { uid: 'E721013532030' + '4E0', techList: [NFC_V], isRawAndroidBytes: true },
      profiles,
    );
    expect(result.ok && result.value.techHint).toBe('ISO_15693_SLIX_L');
  });
});
