import type { Clock } from '../../src/utils/index.js';

/**
 * A manually controlled clock for deterministic tests. Time only moves when a
 * test calls `advance` or `set`.
 */
export class FakeClock implements Clock {
  private current: number;

  public constructor(start = 0) {
    this.current = start;
  }

  public now(): number {
    return this.current;
  }

  /** Moves time forward by `ms` milliseconds. */
  public advance(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) {
      throw new RangeError(`advance() needs a finite, non-negative ms: ${ms}`);
    }
    this.current += ms;
  }

  /** Jumps to an absolute time. May move backwards to simulate clock skew. */
  public set(ms: number): void {
    this.current = ms;
  }
}
