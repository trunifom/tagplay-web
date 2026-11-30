import type { EffectiveConfig } from '../config/types';
import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';

/** Rules from config/nfc.profiles.json (random UID, ISO 15693 inversion, Tonie prefix). */
export type NfcProfiles = EffectiveConfig['nfcProfiles'];

export type TechHint =
  | 'NFC_A_NTAG'
  | 'NFC_A_MIFARE_CLASSIC'
  | 'NFC_A_GENERIC'
  | 'NFC_B'
  | 'NFC_F'
  | 'ISO_15693_SLIX_L'
  | 'ISO_15693'
  | 'ISO_DEP_CARD'
  | 'UNKNOWN';

export interface TagUidInput {
  /** Hex string (with/without separators, any letter case) or raw bytes. */
  uid: string | ArrayLike<number>;
  /** Android `tag.techList`; not available with Web NFC. */
  techList?: readonly string[];
  /** true if the bytes come directly from Android `Tag.getId()` (NfcV: LSB-first). */
  isRawAndroidBytes?: boolean;
}

export interface NormalizedTag {
  /** Canonical key `uid:<UPPERCASE-HEX>`. */
  tagKey: string;
  uidHex: string;
  byteLength: number;
  isRandomUid: boolean;
  techHint: TechHint;
}

const TECH_NFC_A = 'android.nfc.tech.NfcA';
const TECH_NFC_B = 'android.nfc.tech.NfcB';
const TECH_NFC_F = 'android.nfc.tech.NfcF';
const TECH_NFC_V = 'android.nfc.tech.NfcV';
const TECH_NDEF = 'android.nfc.tech.Ndef';
const TECH_ISO_DEP = 'android.nfc.tech.IsoDep';
const TECH_MIFARE_CLASSIC = 'android.nfc.tech.MifareClassic';

/** backup.v1.schema.json: tagKey pattern `uid:[0-9A-F]{8,20}` = 4 to 10 bytes. */
const MIN_UID_BYTES = 4;
const MAX_UID_BYTES = 10;
const NTAG_UID_BYTES = 7;
const UID_SEPARATORS = /[\s:-]/g;
const HEX_BYTES = /^(?:[0-9A-F]{2})+$/;

function toHex(uid: string | ArrayLike<number>): string | null {
  if (typeof uid === 'string') {
    const hex = uid.replace(UID_SEPARATORS, '').toUpperCase();
    return HEX_BYTES.test(hex) ? hex : null;
  }
  const bytes = Array.from(uid);
  if (!bytes.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) return null;
  return bytes
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function reverseBytes(hex: string): string {
  return (hex.match(/../g) as string[]).reverse().join(''); // hex is not empty and has an even length
}

function classify(
  hex: string,
  techList: readonly string[] | undefined,
  profiles: NfcProfiles,
): TechHint {
  const byteLength = hex.length / 2;
  const isSlixL = hex.startsWith(profiles.tonieSlixLPrefixHex.toUpperCase());
  if (techList === undefined) {
    // Web NFC only delivers the serial number: derived from length and prefix.
    if (byteLength === NTAG_UID_BYTES) return 'NFC_A_NTAG';
    return isSlixL ? 'ISO_15693_SLIX_L' : 'UNKNOWN';
  }
  if (techList.includes(TECH_MIFARE_CLASSIC)) return 'NFC_A_MIFARE_CLASSIC';
  if (techList.includes(TECH_ISO_DEP)) return 'ISO_DEP_CARD';
  if (techList.includes(TECH_NFC_V)) return isSlixL ? 'ISO_15693_SLIX_L' : 'ISO_15693';
  if (techList.includes(TECH_NFC_A)) {
    return techList.includes(TECH_NDEF) ? 'NFC_A_NTAG' : 'NFC_A_GENERIC';
  }
  if (techList.includes(TECH_NFC_B)) return 'NFC_B';
  if (techList.includes(TECH_NFC_F)) return 'NFC_F';
  return 'UNKNOWN';
}

/**
 * Canonical tag normalization (spec 5.1): byte-order correction for NfcV, cleanup,
 * `uid:` prefix, random UID detection and chip classification. Reads the UID only.
 * Invalid inputs yield ERR_NFC_UNSUPPORTED (the catalog has no more specific code).
 */
export function normalizeTag(input: TagUidInput, profiles: NfcProfiles): Result<NormalizedTag> {
  const parsed = toHex(input.uid);
  const byteLength = parsed === null ? 0 : parsed.length / 2;
  if (parsed === null || byteLength < MIN_UID_BYTES || byteLength > MAX_UID_BYTES) {
    return err(createError('ERR_NFC_UNSUPPORTED', 'invalid or unsupported UID'));
  }

  const invert =
    input.isRawAndroidBytes === true &&
    profiles.iso15693ReverseByteOrderOnAndroid &&
    (input.techList?.includes(TECH_NFC_V) ?? false);
  const uidHex = invert ? reverseBytes(parsed) : parsed;

  return ok({
    tagKey: `uid:${uidHex}`,
    uidHex,
    byteLength,
    isRandomUid:
      byteLength === profiles.randomUidByteLength &&
      uidHex.startsWith(profiles.randomUidPrefixHex.toUpperCase()),
    techHint: classify(uidHex, input.techList, profiles),
  });
}

/** Admission: blocks ISO 14443-3 random UIDs (e.g. EMV cards) when `nfc.rejectRandomUid08` is active. */
export function admitTag(tag: NormalizedTag, rejectRandomUid08: boolean): Result<NormalizedTag> {
  if (rejectRandomUid08 && tag.isRandomUid) {
    return err(createError('ERR_NFC_RANDOM_UID', tag.tagKey));
  }
  return ok(tag);
}
