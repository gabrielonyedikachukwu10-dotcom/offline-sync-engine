# AGENTS.md

Rules for any AI code builder working in this repository. Read this file in full
before making changes. If a rule here conflicts with a request, stop and ask.

## 1. Project purpose

`offline-sync-engine` is an offline-first data synchronization engine written in
TypeScript, built for developers who are building applications.

It does exactly this:

1. Records local changes as operations in an ordered, persistent outbox.
2. Sends those operations to a backend when connectivity returns.
3. Pulls remote changes and reconciles conflicts.
4. Guarantees no lost writes, no duplicate application of operations, and
   predictable conflict outcomes.

It is a library. It is not an app, a backend, a database, or a UI toolkit.

## 2. Non-goals (do NOT build these)

- Distributed consensus, leader election, or peer-to-peer replication.
- A server or backend implementation (only the client-side contract for one).
- UI components, React/Vue/Svelte bindings, or framework hooks in core.
- A specific database integration inside core (SQLite, IndexedDB, etc.).
- Authentication, encryption, user management, or analytics.
- A monorepo or multiple packages (single package until the maintainer decides otherwise).
- CRDTs or operational transforms (conflict handling is pluggable instead).

If you believe one of these is needed, raise it in your response and wait for
approval. Do not add it.

## 3. Workflow rules

1. Work on **one roadmap milestone at a time**, in order, from `ROADMAP.md`.
2. Before writing code for a milestone, restate its goal and deliverables in
   2-5 lines and list the files you will create or change.
3. Do not start a milestone until the previous one has passed its review checkpoint.
4. Keep changes small and reviewable: one concern per change.
5. When a milestone is finished, run the verification commands, report the
   results honestly, and **stop for review**. Do not begin the next milestone.
6. Never expand scope silently. If you notice a needed change outside the
   current milestone, note it in your response and leave it alone.
7. If a requirement is ambiguous, ask one concise question or state your
   assumption explicitly. Do not guess silently.

## 4. TypeScript rules

- `strict: true` is mandatory. Never weaken `tsconfig.json` to make code compile.
- No `any`. Use `unknown` and narrow it. If `any` is truly unavoidable, add a
  comment explaining why and flag it in your response.
- No `@ts-ignore` or `@ts-expect-error` without a one-line justification.
- No non-null assertions (`!`) outside tests.
- No unchecked type assertions (`as Foo`) on external or untrusted data.
  Validate and narrow instead.
- Prefer `interface` for public contracts and `type` for unions and utilities.
- Use discriminated unions for states and results (e.g. `OperationStatus`).
- Use `readonly` for data that must not be mutated (operations are immutable once created).
- Use `export type` for type-only exports.
- Public functions and classes need TSDoc comments describing behavior, not restating names.

## 5. Architecture rules

- **Dependency direction** (a module may only import from modules to its left):
  `types` <- `utils` <- `storage` / `transport` / `conflict` <- `outbox` <- `engine`
- `storage/`, `transport/`, and `conflict/` must never import from `engine/` or `outbox/`.
- The core must not import any DOM, Node-only, React Native, or browser API
  (`window`, `localStorage`, `fs`, `process`, etc.). Anything environment-specific
  is supplied by the caller through an interface.
- All persistence goes through `StorageAdapter`. All network activity goes
  through `Transport` callbacks. No exceptions.
- All time access goes through the injected `Clock`. All ID generation goes
  through the injected ID generator. Never call `Date.now()`, `new Date()`,
  `Math.random()`, or `crypto.randomUUID()` directly in library code outside `utils/`.
- Only `src/index.ts` defines the public API. Do not deep-export internals.
- No global mutable state or module-level singletons.

## 6. Sync correctness invariants

These must hold at all times. Any change that could break one needs a test
proving it does not.

1. **No lost writes:** an operation is never removed from the outbox until the
   transport confirms it (acknowledged or permanently rejected).
2. **No duplicate application:** every operation has a stable unique ID, reused
   on every retry, so the backend can deduplicate. Retrying must be safe.
3. **Ordering:** operations for the same entity are sent in the order they were
   created. Ordering across unrelated entities may be relaxed only if documented.
4. **Crash safety:** operations left `in-flight` after a crash or restart are
   recovered to `pending`, never dropped.
5. **Deterministic conflicts:** the same inputs to a conflict resolver always
   produce the same output.
6. **Immutability:** an operation's payload and identity never change after
   creation. Only its status and retry metadata change.
7. **Deletes are explicit:** deletes are operations (tombstones), never the
   absence of data.
8. **No silent failure:** every failure is surfaced through a typed error or an
   emitted event. Never swallow errors with an empty `catch`.

## 7. Testing rules

- Every module ships with tests in the same milestone. No untested code.
- Use Vitest. Tests mirror the `src/` structure under `tests/unit/`.
- Tests must be deterministic: use the fake clock, the fake ID generator, and
  the fake transport. No real timers, network, or randomness.
- Every `StorageAdapter` implementation must pass the shared contract suite in
  `tests/contract/`.
- Every correctness invariant in section 6 needs at least one test that would
  fail if the invariant were broken.
- Cover failure paths: transport errors, crashes mid-sync, duplicate delivery,
  out-of-order responses, and empty queues.
- Never delete, skip, or weaken a test to make a build pass. If a test is wrong,
  explain why and fix it explicitly.

## 8. Code style

- Small, single-purpose functions and modules. Prefer clarity over cleverness.
- Named exports only. No default exports.
- No dead code, commented-out code, or unresolved TODOs. Open an issue note instead.
- Async code uses `async`/`await`. No unhandled promises.
- Error handling uses the typed errors in `src/types/errors.ts`. Do not throw
  plain strings or generic `Error` for domain failures.
- Format with Prettier and lint with ESLint. Do not disable lint rules without
  a one-line justification.

## 9. Dependencies

- Zero runtime dependencies by default. Adding one needs explicit approval and a
  written justification (what it does, why it cannot be written in under ~50 lines).
- Dev dependencies are limited to: `typescript`, `vitest`, `eslint`,
  `typescript-eslint`, `prettier`, and similar tooling. Ask before adding others.
- Never add a dependency to avoid writing a small utility.

## 10. Documentation rules

- Public API changes must update the matching file in `docs/` in the same change.
- Non-obvious design decisions get a short ADR in `docs/decisions/`.
- Keep `README.md` honest: only document what actually exists and works.
- Every behavior described in docs must be backed by a test or a runnable example.

## 11. Review checkpoint protocol

At the end of every milestone, respond with:

1. **Summary:** what was built, in plain language.
2. **Files changed:** a list of created and modified files.
3. **Verification results:** the exact output of `npm run typecheck`, `npm run lint`,
   and `npm test`, including failures.
4. **Invariants touched:** which section 6 invariants the work relates to and which
   tests cover them.
5. **Open questions and assumptions.**
6. **Stop.** Wait for the maintainer to approve before continuing.

Never claim a command passed unless you ran it and saw it pass.

## 12. Definition of done (every milestone)

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm run lint` passes with zero errors
- [ ] `npm test` passes, with new tests for the new code
- [ ] No `any`, no unjustified suppressions, no forbidden imports
- [ ] Public API and docs updated where relevant
- [ ] Scope matches the milestone, with nothing extra added
- [ ] Review checkpoint report delivered

## 13. When in doubt

Choose the simpler design, write the test first, keep the core small, and ask.
