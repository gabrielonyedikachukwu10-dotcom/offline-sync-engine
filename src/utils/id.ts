/**
 * Produces unique identifiers. Library code obtains IDs only through an
 * injected `IdGenerator`, so tests can make them deterministic.
 */
export interface IdGenerator {
  /** Returns a new identifier that has not been returned before. */
  next(): string;
}

/**
 * A cryptographically secure source of random bytes, supplied by the caller.
 *
 * Web Crypto (`globalThis.crypto` in browsers, Node.js 19+, Deno, and Bun)
 * satisfies this interface, as do common React Native polyfills.
 */
export interface RandomSource {
  /** Fills `array` with random bytes in place. */
  getRandomValues(array: Uint8Array): unknown;
}

const UUID_BYTE_LENGTH = 16;
const VERSION_BYTE_INDEX = 6;
const VARIANT_BYTE_INDEX = 8;

/**
 * Creates a generator of random RFC 9562 version 4 UUIDs, such as
 * `"3b241101-e2bb-4255-8caf-4136c566a962"`.
 *
 * Each call to `next()` draws 16 fresh bytes from `random`, so uniqueness is
 * only as strong as the supplied source. Pass a cryptographically secure one.
 */
export function createUuidV4Generator(random: RandomSource): IdGenerator {
  return {
    next: () => {
      const bytes = new Uint8Array(UUID_BYTE_LENGTH);
      random.getRandomValues(bytes);
      return formatUuidV4(bytes);
    },
  };
}

/** Stamps the version and variant bits onto 16 bytes and formats them. */
function formatUuidV4(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (byte, index) =>
    stampByte(byte, index).toString(16).padStart(2, '0')
  ).join('');

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

/** Applies the UUID version 4 and RFC variant bits where they belong. */
function stampByte(byte: number, index: number): number {
  if (index === VERSION_BYTE_INDEX) {
    return (byte & 0x0f) | 0x40;
  }
  if (index === VARIANT_BYTE_INDEX) {
    return (byte & 0x3f) | 0x80;
  }
  return byte;
}
