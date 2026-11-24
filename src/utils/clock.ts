/**
 * Source of the current time. Library code reads time only through an
 * injected `Clock`, so tests can control it precisely.
 */
export interface Clock {
  /** Returns the current time in epoch milliseconds. */
  now(): number;
}

/**
 * Creates a clock backed by the system wall clock (`Date.now()`).
 *
 * Wall-clock time can jump backwards (for example after an NTP adjustment),
 * so callers must not assume successive readings are monotonic.
 */
export function createSystemClock(): Clock {
  return { now: () => Date.now() };
}
