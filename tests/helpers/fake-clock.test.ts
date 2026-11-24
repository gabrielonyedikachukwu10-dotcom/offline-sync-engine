import { describe, expect, it } from 'vitest';
import type { Clock } from '../../src/utils/index.js';
import { FakeClock } from './fake-clock.js';

describe('FakeClock', () => {
  it('satisfies the Clock interface and starts at the given time', () => {
    const clock: Clock = new FakeClock(500);

    expect(clock.now()).toBe(500);
  });

  it('starts at zero by default and only moves when told to', () => {
    const clock = new FakeClock();

    expect([clock.now(), clock.now()]).toEqual([0, 0]);
  });

  it('advances forward by the given milliseconds', () => {
    const clock = new FakeClock(1_000);

    clock.advance(250);
    clock.advance(0);

    expect(clock.now()).toBe(1_250);
  });

  it('rejects negative or non-finite advances', () => {
    const clock = new FakeClock();

    expect(() => clock.advance(-1)).toThrow(RangeError);
    expect(() => clock.advance(Number.NaN)).toThrow(RangeError);
    expect(() => clock.advance(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(clock.now()).toBe(0);
  });

  it('can jump backwards to simulate clock skew', () => {
    const clock = new FakeClock(1_000);

    clock.set(400);

    expect(clock.now()).toBe(400);
  });
});
