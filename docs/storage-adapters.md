# Storage Adapters

`offline-sync-engine` delegates all local persistence to a `StorageAdapter`. Core never imports SQLite, IndexedDB, AsyncStorage, or filesystem APIs; your application supplies an adapter matching the host environment.

## Contract Overview

Every `StorageAdapter` manages three pieces of state:

1. **Outbox operations** (`StoredOperation = { operation, status }`):
   - `getOperation(id)`
   - `listOperations(filter?)`
   - `putOperation(entry)`
2. **Synchronized records** (`SyncRecord = LiveRecord | TombstoneRecord`):
   - `getRecord(entityType, entityId)`
   - `listRecords(entityType?)`
   - `putRecord(record)`
3. **Sync cursor** (`SyncCursor | null`):
   - `getCursor()`
   - `setCursor(cursor)`
4. **Atomic batch writes**:
   - `batch(mutations)`

## Behavioral Requirements

Adapters must satisfy these rules so sync invariants hold:

1. **Sequence ordering:** `listOperations` must always return entries sorted by `operation.sequence` ascending.
2. **Filter semantics:**
   - Filter by `states`, `entityType`, `entityId`, and `limit` when provided.
   - Return `[]` immediately if `states` is `[]` or `limit` is `0`.
   - Reject negative or non-integer `limit` values with `new SyncError('STORAGE_ERROR', ...)`.
3. **Composite record key:** Records are keyed by `(entityType, entityId)`, never by `entityId` alone.
4. **Deterministic record listing:** `listRecords` returns records sorted by `(entityType, entityId)` ascending.
5. **Explicit tombstones:** `TombstoneRecord` (`deleted: true`, no `data` field) is persisted via `putRecord` just like a `LiveRecord`. Do not drop `deleted: true` entries from storage.
6. **Atomic batches:** `batch(mutations)` must commit all mutations in order or roll back all of them on failure. A partial batch commit risks corrupting the sync cursor or losing an outbox operation.
7. **Reference isolation:** Never share mutable object references between caller inputs, internal caches, and read results (JSON serialization or deep cloning achieves this).
8. **Typed errors:** Wrap underlying database exceptions in `new SyncError('STORAGE_ERROR', message, { cause })`.

## Mapping to Common Storage Backends

The interface is intentionally minimal so it maps cleanly onto mobile, browser, and desktop stores:

### SQLite

Use three tables:

- `operations (id TEXT PRIMARY KEY, entity_type TEXT, entity_id TEXT, sequence INTEGER, state TEXT, payload_json TEXT)` with an index on `(sequence)` and `(state, sequence)`.
- `records (entity_type TEXT, entity_id TEXT, version TEXT, deleted INTEGER, data_json TEXT, PRIMARY KEY (entity_type, entity_id))`.
- `sync_meta (key TEXT PRIMARY KEY, value TEXT)` storing `'cursor'`.

Implement `batch(mutations)` inside `BEGIN IMMEDIATE ... COMMIT` (rolling back on error).

### IndexedDB

Use three object stores:

- `operations` (`keyPath: 'operation.id'`, indexes on `operation.sequence`, `status.state`, and `[operation.entityType, operation.entityId]`).
- `records` (`keyPath: ['entityType', 'entityId']`, index on `entityType`).
- `meta` (key `'cursor'`).

Implement `batch(mutations)` inside a single `db.transaction(['operations', 'records', 'meta'], 'readwrite')` transaction.

### React Native AsyncStorage

Store serialized JSON entries by key prefix:

- `op:<operationId>`
- `rec:<entityType>:<entityId>` (using length-prefixed or JSON-encoded key segments so colons in IDs cannot collide)
- `meta:cursor`

Implement `batch(mutations)` using `multiSet` / `multiRemove` after staging all serialized entries (serialize writes through a promise queue so concurrent operations do not interleave).

## Verifying a Custom Adapter

Import `defineStorageAdapterContract` from `tests/contract/storage-adapter.contract.ts` in your Vitest suite:

```ts
import { defineStorageAdapterContract } from '../tests/contract/storage-adapter.contract.js';

defineStorageAdapterContract('MyCustomAdapter', {
  create: () => createMyAdapter(),
  destroy: () => cleanupMyAdapter(),
});
```

Passing the full contract suite is required for every `StorageAdapter` implementation.
