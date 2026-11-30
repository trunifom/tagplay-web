import type { PinHasher } from '../domain/parental/pin';

const ALGORITHM_TAG = 'pbkdf2-sha256';
const SALT_BYTES = 16;
const HASH_BITS = 256;
/** Same upper bound as the setting pwa.parental.pinHashIterations. */
const MAX_ITERATIONS = 1_000_000;

/** Minimal subset of WebCrypto used here (also available in Node for tests). */
export interface CryptoLike {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
  subtle: {
    importKey(
      format: 'raw',
      keyData: BufferSource,
      algorithm: string,
      extractable: boolean,
      usages: string[],
    ): Promise<CryptoKey>;
    deriveBits(
      algorithm: { name: string; salt: BufferSource; iterations: number; hash: string },
      baseKey: CryptoKey,
      length: number,
    ): Promise<ArrayBuffer>;
  };
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array | null {
  try {
    const binary = atob(text);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    // Not valid base64: a damaged stored hash simply never matches.
    return null;
  }
}

/** Compares without leaking where the first difference is. */
function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  a.forEach((value, index) => {
    diff |= value ^ (b[index] ?? 0);
  });
  return diff === 0;
}

/**
 * PBKDF2-SHA256 PIN hasher. Stored form: `pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>`; the iteration
 * count is part of the string, so changing the setting never invalidates existing PINs. A 4-digit PIN has
 * only 10 000 possibilities: the hash protects against casual reading of the stored value, the real
 * protection against guessing is the attempt limiter of the gate.
 */
export class Pbkdf2PinHasher implements PinHasher {
  constructor(
    private readonly crypto: CryptoLike,
    private readonly getIterations: () => number,
  ) {}

  private async derive(pin: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
    const key = await this.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(pin),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    return this.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
      key,
      HASH_BITS,
    );
  }

  async hash(pin: string): Promise<string> {
    const salt = this.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iterations = this.getIterations();
    const bits = await this.derive(pin, salt, iterations);
    return [ALGORITHM_TAG, iterations, toBase64(salt), toBase64(new Uint8Array(bits))].join('$');
  }

  async verify(pin: string, stored: string): Promise<boolean> {
    const [tag, iterationText, saltText, hashText] = stored.split('$');
    const iterations = Number(iterationText);
    // The count comes from stored (possibly edited) data: an absurd value must not freeze the app.
    if (tag !== ALGORITHM_TAG || !Number.isInteger(iterations)) return false;
    if (iterations < 1 || iterations > MAX_ITERATIONS) return false;
    const salt = fromBase64(saltText ?? '');
    const expected = fromBase64(hashText ?? '');
    if (salt === null || expected === null) return false;
    const actual = new Uint8Array(await this.derive(pin, salt, iterations));
    return constantTimeEqual(actual, expected);
  }
}
