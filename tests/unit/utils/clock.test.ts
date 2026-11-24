import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSystemClock } from '../../../src/utils/index.js';

describe('createSystemClock', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports the time from Date.now in epoch milliseconds', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);

    expect(createSystemClock().now()).toBe(1_700_000_000_000);
  });

  it('reads the time on every call rather than once at creation', () => {
    vi.spyOn(Date, 'now').mockReturnValueOnce(1).mockReturnValueOnce(2);
    const clock = createSystemClock();

    expect([clock.now(), clock.now()]).toEqual([1, 2]);
  });
});
