# ADR 0003: Storage adapter contract

- **Status:** Proposed (Milestone 3 review)
- **Date:** 2026-11-27

## Context

`offline-sync-engine` must run across Node, browsers, and mobile runtimes
without coupling core logic to SQLite, IndexedDB, or key-value stores.

## Decisions

1. **Upsert primitives (`putOperation` and `putRecord`) rather than separate
   create/update methods.** Adapters only need to implement one write path for
   operations and one for records. Immutability of operation identity and
   payload is enforced by the outbox layer rather than requiring a
   read-before-write in every database adapter.
2. **Discriminated `StorageMutation[]` for atomic `batch`.** Using an explicit
   array of `{ kind: 'putOperation' | 'putRecord' | 'setCursor' }` variants
   avoids optional-property ambiguity under `exactOptionalPropertyTypes` and
   gives clear sequential semantics when multiple mutations touch the same key.
3. **No `deleteOperation` or `deleteRecord` on `StorageAdapter`.** Deletes of
   records are explicit tombstones (`putRecord` with `deleted: true`). Outbox
   operations transition to `acknowledged` or `rejected` status, and outbox
   compaction is explicitly deferred past `0.1.0`.
4. **Deterministic read ordering.** `listOperations` sorts by
   `operation.sequence` ascending and `listRecords` sorts by
   `(entityType, entityId)` so all adapters exhibit identical ordering.

## Consequences

- `StorageAdapter` maps directly to SQLite transactions, IndexedDB readwrite
  transactions, and AsyncStorage `multiSet`/`multiRemove`.
- `MemoryStorageAdapter` deep-clones JSON payloads and records on read and write
  so in-memory tests exhibit the same isolation as serialized databases.
