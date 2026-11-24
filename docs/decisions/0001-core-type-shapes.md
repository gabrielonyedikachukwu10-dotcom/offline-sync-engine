# ADR 0001: Core type shapes

- **Status:** Proposed (Milestone 1 review)
- **Date:** 2026-11-24

## Context

Milestone 1 defines the vocabulary every later module depends on. Naming and
shapes are expensive to change later, so the non-obvious choices are recorded
here.

## Decisions

1. **Payloads and record data are JSON (`JsonObject`).** Every storage adapter
   and transport must be able to persist and send them without custom
   serialization. Arbitrary `unknown` payloads would push that problem onto
   every adapter.
2. **Deletes are a payload-less variant.** `DeleteOperation` has no `payload`
   field and `TombstoneRecord` has no `data` field. Invariant 7 (deletes are
   explicit tombstones) is enforced by the compiler, not by convention.
3. **Status is separate from the operation.** `Operation` is fully `readonly`
   and never changes. `OperationStatus` holds the mutable lifecycle state and
   retry metadata (`attempts`). This is the split invariant 6 requires.
4. **Versions and cursors are opaque strings.** The engine only compares
   versions for equality and never interprets cursors, so numbers, ETags, and
   hashes all fit.
5. **`createdAt` is epoch milliseconds (`number`).** It is read from the
   injected `Clock`, serializes trivially, and avoids `Date` objects in
   persisted data.
6. **One error class, many codes.** `SyncError` carries a `SyncErrorCode`.
   Callers branch on `code`, which is exhaustively checkable, instead of on a
   class hierarchy.
7. **Push results use `outcome`, not `status`.** This avoids confusion with
   `OperationStatus`. A duplicate delivery is reported as `acknowledged`.

## Consequences

- Non-JSON values (such as `Date`, `Map`, or binary data) must be encoded by the
  application before they enter the engine.
- The meaning of an update payload (full replacement or partial change set) is
  left to the application and its backend.
