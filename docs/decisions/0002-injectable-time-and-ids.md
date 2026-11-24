# ADR 0002: Injectable time and IDs

- **Status:** Proposed (Milestone 2 review)
- **Date:** 2026-11-24

## Context

Sync behaviour (retry timing, operation timestamps, operation IDs) must be
reproducible in tests, and the core must not depend on any specific runtime.

## Decisions

1. **`Clock` exposes one method, `now(): number`** (epoch milliseconds). The
   system clock wraps `Date.now()`, which is standard ECMAScript and available
   everywhere. It is wall-clock time and may move backwards. Scheduling
   (timers) is deliberately not part of `Clock` yet; it belongs to the retry
   milestone.
2. **`IdGenerator` exposes one method, `next(): string`.** The default
   implementation produces RFC 9562 version 4 UUIDs, a format every backend can
   store and index for deduplication.
3. **The random source is supplied by the caller.** `createUuidV4Generator`
   takes a `RandomSource` (anything with `getRandomValues`) instead of looking
   up `globalThis.crypto` itself. This follows AGENTS.md section 5: anything
   environment-specific comes from the caller. Web Crypto satisfies the
   interface directly; React Native apps pass a polyfill. The library has no
   hidden fallback to `Math.random`, so it can never silently weaken ID
   uniqueness.
4. **Lint enforces the boundary.** ESLint rejects `Date.now`, `new Date`,
   `Math.random`, `crypto.randomUUID`, and `crypto.getRandomValues` anywhere in
   `src/` outside `src/utils/`.

## Consequences

- Callers write `createUuidV4Generator(crypto)` (or pass a polyfill) once at
  setup.
- Tests use `FakeClock` and `FakeIdGenerator` from `tests/helpers/`.
