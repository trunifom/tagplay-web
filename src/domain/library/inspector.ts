import type { NormalizedTag } from '../nfc/normalizer';

/** The facts shown by the tag inspector (Pflichtenheft 7.3, tab 3). */
export interface TagInspection {
  tagKey: string;
  /** UID as received (MSB first), upper-case hex with ":" between bytes. */
  uidMsb: string;
  /** The same bytes in reverse order (LSB first, how ISO 15693 tags print their UID). */
  uidLsb: string;
  byteLength: number;
  techHint: string;
  isRandomUid: boolean;
  /** Plain-language explanation of the random-UID analysis; `null` when the UID looks stable. */
  randomUidNote: string | null;
}

function toBytes(hex: string): string[] {
  return hex.match(/.{2}/g) ?? [];
}

/**
 * Describes a scanned tag for the inspector. A 4-byte UID starting with 08 is a random UID (bank cards,
 * some phones), which changes with every contact and therefore can never be a reliable tag.
 */
export function inspectTag(tag: NormalizedTag): TagInspection {
  const bytes = toBytes(tag.uidHex);
  return {
    tagKey: tag.tagKey,
    uidMsb: bytes.join(':'),
    uidLsb: [...bytes].reverse().join(':'),
    byteLength: tag.byteLength,
    techHint: tag.techHint,
    isRandomUid: tag.isRandomUid,
    randomUidNote: tag.isRandomUid
      ? 'Die Nummer beginnt mit 08 und hat 4 Bytes: das ist eine Zufalls-UID. Sie ändert sich bei jedem Kontakt (typisch für Bankkarten), daher ist die Karte als Tag ungeeignet.'
      : null,
  };
}
