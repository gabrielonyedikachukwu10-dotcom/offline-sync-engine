import { describe, expect, it } from 'vitest';
import { createUuidV4Generator } from '../../../src/utils/index.js';
import type { RandomSource } from '../../../src/utils/index.js';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A random source that fills every byte with the same value. */
function constantSource(value: number): RandomSource {
  return {
    getRandomValues: (array: Uint8Array) => array.fill(value),
  };
}

/** A random source that fills byte i with (i + offset), offset growing per call. */
function countingSource(): RandomSource & { readonly lengths: number[] } {
  const lengths: number[] = [];
  return {
    lengths,
    getRandomValues: (array: Uint8Array) => {
      const offset = lengths.length;
      lengths.push(array.length);
      array.forEach((_, index) => {
        array[index] = index + offset;
      });
      return array;
    },
  };
}

describe('createUuidV4Generator', () => {
  it('formats bytes as a UUID with version 4 and the RFC variant stamped', () => {
    expect(createUuidV4Generator(constantSource(0x00)).next()).toBe(
      '00000000-0000-4000-8000-000000000000'
    );
    expect(createUuidV4Generator(constantSource(0xff)).next()).toBe(
      'ffffffff-ffff-4fff-bfff-ffffffffffff'
    );
  });

  it('keeps every byte other than the version and variant bits', () => {
    const generator = createUuidV4Generator(countingSource());

    expect(generator.next()).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
  });

  it('draws 16 fresh bytes on every call', () => {
    const source = countingSource();
    const generator = createUuidV4Generator(source);

    const first = generator.next();
    const second = generator.next();

    expect(source.lengths).toEqual([16, 16]);
    expect(first).not.toBe(second);
    expect(first).toMatch(UUID_V4);
    expect(second).toMatch(UUID_V4);
  });
});
