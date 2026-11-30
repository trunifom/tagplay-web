/** QR format for tags without NFC: `tagplay://uid/<HEX>` (Pflichtenheft 8.1). */
const QR_PATTERN = /^tagplay:\/\/uid\/([0-9A-Fa-f]{8,20})$/;

/**
 * Extracts the UID from a TagPlay QR payload. Returns `null` for anything else (foreign QR codes, URLs,
 * wrong hex length) - the QR adapter ignores those instead of reporting an error for every frame.
 * The UID is returned as an upper-case hex string; further validation happens in `normalizeTag`.
 */
export function parseTagplayQr(rawValue: string): string | null {
  const match = QR_PATTERN.exec(rawValue.trim());
  const hex = match?.[1];
  // Whole bytes only: an odd number of hex digits cannot be a UID.
  return hex !== undefined && hex.length % 2 === 0 ? hex.toUpperCase() : null;
}
