/** The parental PIN always has exactly this many digits (Pflichtenheft 7.2). */
export const PIN_LENGTH = 4;

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/**
 * Hashing seam. The browser implementation uses PBKDF2 (adapters/pin-hasher.ts); the domain only needs these
 * two operations, so it stays free of browser APIs. The PIN itself is never stored or logged.
 */
export interface PinHasher {
  hash(pin: string): Promise<string>;
  /** True when `pin` matches the stored hash. Malformed hashes simply do not match. */
  verify(pin: string, stored: string): Promise<boolean>;
}
