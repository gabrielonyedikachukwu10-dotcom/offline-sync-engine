import { describe, expect, it } from 'vitest';
import type { IdGenerator } from '../../src/utils/index.js';
import { FakeIdGenerator } from './fake-id-generator.js';

describe('FakeIdGenerator', () => {
  it('satisfies the IdGenerator interface and counts up from 1', () => {
    const ids: IdGenerator = new FakeIdGenerator();

    expect([ids.next(), ids.next(), ids.next()]).toEqual([
      'id-1',
      'id-2',
      'id-3',
    ]);
  });

  it('uses the given prefix', () => {
    expect(new FakeIdGenerator('op').next()).toBe('op-1');
  });

  it('produces the same sequence for every new instance', () => {
    const first = new FakeIdGenerator('op');
    const second = new FakeIdGenerator('op');

    expect([first.next(), first.next()]).toEqual([
      second.next(),
      second.next(),
    ]);
  });
});
