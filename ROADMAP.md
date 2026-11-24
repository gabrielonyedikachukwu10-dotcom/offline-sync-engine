# ROADMAP.md

Step-by-step build plan for `offline-sync-engine`. Milestones are small and
sequential. Each one has deliverables, verification commands, and a **review
checkpoint** that must pass before the next milestone starts.

**Standard verification (run at every milestone):**

```bash
npm run typecheck
npm run lint
npm test
```

Status key: `[ ]` not started, `[~]` in progress, `[x]` approved.

---

## Milestone 0: Project scaffolding

**Goal:** an empty but fully working TypeScript toolchain.

**Deliverables**

- `package.json` with scripts: `build`, `typecheck`, `lint`, `test`, `format`
- `tsconfig.json` (`strict: true`) and `tsconfig.build.json`
- ESLint, Prettier, EditorConfig, Vitest config, `.gitignore`
- `LICENSE`, minimal `README.md`, `AGENTS.md`, `ROADMAP.md`
- Empty `src/index.ts` and one trivial passing test
- `.github/workflows/ci.yml` running typecheck, lint, and test

**Verification**

- Standard verification passes on a clean checkout
- `tsconfig.json` contains `"strict": true`
- CI is green on a pull request

**Review checkpoint:** [ ] Toolchain approved

---

## Milestone 1: Core types

**Goal:** the shared vocabulary of the engine, with no behavior.

**Deliverables**

- `src/types/operation.ts`: `Operation` (id, entity type, entity id, kind
  `create | update | delete`, payload, createdAt, sequence) and `OperationStatus`
  (`pending | in-flight | acknowledged | rejected`) as a discriminated union
- `src/types/record.ts`: record metadata (id, version, deleted flag)
- `src/types/sync.ts`: push and pull request/result shapes
- `src/types/errors.ts`: typed errors and error codes
- Types exported through `src/types/index.ts`

**Verification**

- Standard verification passes
- Type-level tests (e.g. `expectTypeOf`) confirm the unions are exhaustive
- No runtime logic besides error classes

**Review checkpoint:** [ ] Types reviewed line by line. Naming and shapes are
hard to change later, so be strict here.

---

## Milestone 2: Utilities (clock and ID generation)

**Goal:** make time and randomness injectable.

**Deliverables**

- `src/utils/clock.ts`: `Clock` interface and a system clock
- `src/utils/id.ts`: `IdGenerator` interface and a default implementation
- `tests/helpers/fake-clock.ts` and a deterministic fake ID generator

**Verification**

- Standard verification passes
- Search confirms no direct `Date.now()`, `new Date()`, `Math.random()`, or
  `crypto.randomUUID()` outside `utils/`

**Review checkpoint:** [ ] Determinism approach approved

---

## Milestone 3: Storage adapter and in-memory adapter

**Goal:** the persistence contract, plus a reference implementation.

**Deliverables**

- `src/storage/storage-adapter.ts`: `StorageAdapter` interface (read and write
  operations, read and write records, atomic batch writes, sync cursor storage)
- `src/storage/memory-adapter.ts`: in-memory implementation
- `tests/contract/storage-adapter.contract.ts`: reusable suite any adapter must pass
- `docs/storage-adapters.md`: how to write an adapter

**Verification**

- Standard verification passes
- The memory adapter passes the full contract suite
- The interface has no vendor-specific types or environment APIs

**Review checkpoint:** [ ] Interface approved. Check that it can plausibly be
implemented on SQLite, IndexedDB, and AsyncStorage without changes.

---

## Milestone 4: Outbox queue

**Goal:** an ordered, persistent, crash-safe queue of local changes.

**Deliverables**

- `src/outbox/operation-factory.ts`: builds valid operations with stable IDs and
  monotonically increasing sequence numbers
- `src/outbox/outbox.ts`: `enqueue`, `peekBatch`, `markInFlight`, `acknowledge`,
  `reject`, `releaseToPending`, `recoverInFlight`
- Unit tests over the memory adapter

**Verification**

- Standard verification passes
- Tests prove: FIFO order per entity, stable IDs across retries, operations
  survive "restart" (new Outbox over the same adapter), `in-flight` operations
  recover to `pending`, and nothing is removed before confirmation

**Review checkpoint:** [ ] Invariants 1, 2, 3, 4, 6, and 7 each have a
failing-if-broken test

---

## Milestone 5: Transport contract and test double

**Goal:** define how the engine talks to any backend, without implementing one.

**Deliverables**

- `src/transport/transport.ts`: `Transport` interface with `push(operations)` and
  `pull(cursor)` callbacks and typed results (per-operation ack, reject, or retryable failure)
- `tests/helpers/fake-transport.ts`: scriptable failures, delays, duplicate
  delivery, and partial success
- `docs/transport.md`: the contract a backend must honor (idempotency by operation ID)

**Verification**

- Standard verification passes
- The fake transport can simulate every outcome listed in the contract
- No `fetch`, `XMLHttpRequest`, or other network API anywhere in `src/`

**Review checkpoint:** [ ] Contract approved. Confirm it works for REST,
GraphQL, and WebSocket backends.

---

## Milestone 6: Conflict resolution

**Goal:** pluggable, deterministic conflict handling.

**Deliverables**

- `src/conflict/resolver.ts`: `ConflictResolver` interface (local operation,
  remote record, base version) returning a typed resolution
- Built-in strategies: `last-write-wins`, `server-wins`, `client-wins`
- Support for a custom resolver supplied by the app developer
- `docs/conflict-resolution.md`

**Verification**

- Standard verification passes
- Same inputs always produce the same output (invariant 5)
- Tie-breaking rules are documented and tested
- Strategies do not depend on the system clock

**Review checkpoint:** [ ] Resolution outcomes reviewed against real scenarios
(concurrent edit, edit versus delete, delete versus delete)

---

## Milestone 7: Retry policy and events

**Goal:** resilient failure handling and observability.

**Deliverables**

- `src/engine/retry.ts`: exponential backoff with jitter (using the injected ID
  or random source), max attempts, and error classification into retryable,
  permanent, and auth/offline
- `src/engine/events.ts`: small typed event emitter with no Node-only dependency
  (e.g. `sync:start`, `sync:success`, `sync:error`, `operation:rejected`, `conflict:resolved`)

**Verification**

- Standard verification passes
- Backoff tests use the fake clock only (no real timers)
- Event emitter is tested for subscribe, unsubscribe, and error isolation

**Review checkpoint:** [ ] Retry and event semantics approved

---

## Milestone 8: Sync engine orchestration

**Goal:** wire everything together into the public `SyncEngine`.

**Deliverables**

- `src/engine/sync-engine.ts`: `start`, `stop`, `syncNow`, `status`, `on`
- Push phase: batch pending operations, send, handle ack, reject, and retry
- Pull phase: fetch remote changes from the stored cursor and apply them
- Conflict phase: invoke the configured resolver when local and remote diverge
- Guard against concurrent sync runs (one run at a time)
- Startup recovery of `in-flight` operations
- `src/index.ts` exporting the public API explicitly

**Verification**

- Standard verification passes
- Engine depends only on interfaces (`StorageAdapter`, `Transport`, `Clock`,
  `IdGenerator`, `ConflictResolver`)
- Calling `syncNow()` twice concurrently results in a single run

**Review checkpoint:** [ ] Full flow walked through: offline write, reconnect,
push, pull, conflict, ack

---

## Milestone 9: Integration and failure-injection tests

**Goal:** prove the invariants hold under realistic failure.

**Deliverables**

- `tests/integration/` scenarios using the engine, memory adapter, and fake transport:
  - offline writes then reconnect
  - network drops mid-batch (partial success)
  - duplicate delivery of the same operation
  - crash and restart with `in-flight` operations
  - concurrent edit conflicts for each built-in strategy
  - permanent rejection of an operation
- A coverage report

**Verification**

- Standard verification passes
- Every invariant in `AGENTS.md` section 6 maps to at least one named test
- Coverage target agreed with the maintainer (suggested: 90%+ on `src/`)

**Review checkpoint:** [ ] Invariant-to-test mapping reviewed

---

## Milestone 10: Documentation and example

**Goal:** a developer can adopt the library in under 15 minutes.

**Deliverables**

- Complete `README.md`: problem statement, install, quick start, API overview, limitations
- `docs/architecture.md` with a data-flow diagram
- `examples/basic-node/`: runnable example using the memory adapter and a fake backend
- `CONTRIBUTING.md`, issue templates, and PR template
- TSDoc on every public export

**Verification**

- Standard verification passes
- The example runs from a clean clone with the documented commands
- Every code snippet in the docs compiles

**Review checkpoint:** [ ] Docs reviewed by someone who has not seen the code

---

## Milestone 11: Release 0.1.0

**Goal:** a publishable, versioned package.

**Deliverables**

- Build output (ESM, plus CJS if needed) and type declarations
- `package.json` `exports`, `files`, and `types` fields verified
- `CHANGELOG.md` and a version tag
- `npm pack --dry-run` reviewed

**Verification**

- Standard verification passes
- The packed tarball installs and imports in a scratch project
- Only intended files are included in the package

**Review checkpoint:** [ ] Release approved

---

## After 0.1.0 (not in scope yet)

Optional adapters (IndexedDB, SQLite) in separate repos or packages, framework
bindings, field-level merge, and compaction of acknowledged operations. Each
needs its own proposal before any work begins.
