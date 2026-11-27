import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  StorageAdapter,
  StoredOperation,
} from '../../src/storage/index.js';
import {
  SyncError,
  type CreateOperation,
  type DeleteOperation,
  type LiveRecord,
  type TombstoneRecord,
  type UpdateOperation,
} from '../../src/types/index.js';

/** Factory for creating and optionally tearing down an adapter per test. */
export interface StorageAdapterContractOptions {
  /** Creates a fresh, empty adapter instance for a single test case. */
  readonly create: () => StorageAdapter | Promise<StorageAdapter>;
  /** Optional cleanup hook run after each test case. */
  readonly destroy?: (adapter: StorageAdapter) => void | Promise<void>;
}

/**
 * Registers the shared Vitest contract suite for a {@link StorageAdapter}.
 *
 * Every adapter implementation must pass this suite to verify ordering,
 * filtering, explicit tombstones, cursor persistence, reference isolation,
 * and atomic batch writes.
 */
export function defineStorageAdapterContract(
  adapterName: string,
  options:
    | StorageAdapterContractOptions
    | (() => StorageAdapter | Promise<StorageAdapter>)
): void {
  describe(`${adapterName} (StorageAdapter contract)`, () => {
    let adapter: StorageAdapter;

    beforeEach(async () => {
      adapter =
        typeof options === 'function'
          ? await options()
          : await options.create();
    });

    afterEach(async () => {
      if (typeof options !== 'function' && options.destroy !== undefined) {
        await options.destroy(adapter);
      }
    });

    describe('operations', () => {
      it('returns null when an operation does not exist', async () => {
        expect(await adapter.getOperation('missing-op')).toBeNull();
      });

      it('returns an empty list when no operations are stored', async () => {
        expect(await adapter.listOperations()).toEqual([]);
      });

      it('stores and retrieves create, update, and delete operations', async () => {
        const createOp: CreateOperation = {
          id: 'op-1',
          entityType: 'todo',
          entityId: 'todo-1',
          kind: 'create',
          payload: { title: 'Buy milk', tags: ['groceries'] },
          createdAt: 1_000,
          sequence: 1,
        };
        const updateOp: UpdateOperation = {
          id: 'op-2',
          entityType: 'todo',
          entityId: 'todo-1',
          kind: 'update',
          payload: { done: true },
          createdAt: 2_000,
          sequence: 2,
        };
        const deleteOp: DeleteOperation = {
          id: 'op-3',
          entityType: 'todo',
          entityId: 'todo-1',
          kind: 'delete',
          createdAt: 3_000,
          sequence: 3,
        };

        const entries: readonly StoredOperation[] = [
          { operation: createOp, status: { state: 'pending', attempts: 0 } },
          { operation: updateOp, status: { state: 'in-flight', attempts: 1 } },
          {
            operation: deleteOp,
            status: {
              state: 'rejected',
              attempts: 2,
              rejection: { code: 'CONFLICT', message: 'deleted on server' },
            },
          },
        ];

        for (const entry of entries) {
          await adapter.putOperation(entry);
        }

        expect(await adapter.getOperation('op-1')).toEqual(entries[0]);
        expect(await adapter.getOperation('op-2')).toEqual(entries[1]);
        const retrievedDelete = await adapter.getOperation('op-3');
        expect(retrievedDelete).toEqual(entries[2]);
        expect(retrievedDelete?.operation).not.toHaveProperty('payload');
      });

      it('lists operations sorted by sequence ascending regardless of insertion order', async () => {
        const op3: StoredOperation = {
          operation: {
            id: 'op-3',
            entityType: 'todo',
            entityId: 'todo-2',
            kind: 'delete',
            createdAt: 3_000,
            sequence: 3,
          },
          status: { state: 'pending', attempts: 0 },
        };
        const op1: StoredOperation = {
          operation: {
            id: 'op-1',
            entityType: 'todo',
            entityId: 'todo-1',
            kind: 'create',
            payload: { title: 'First' },
            createdAt: 1_000,
            sequence: 1,
          },
          status: { state: 'pending', attempts: 0 },
        };
        const op2: StoredOperation = {
          operation: {
            id: 'op-2',
            entityType: 'todo',
            entityId: 'todo-1',
            kind: 'update',
            payload: { title: 'Second' },
            createdAt: 2_000,
            sequence: 2,
          },
          status: { state: 'pending', attempts: 0 },
        };

        await adapter.putOperation(op3);
        await adapter.putOperation(op1);
        await adapter.putOperation(op2);

        const listed = await adapter.listOperations();
        expect(listed.map((entry) => entry.operation.id)).toEqual([
          'op-1',
          'op-2',
          'op-3',
        ]);
      });

      it('updates an existing operation status without creating duplicates', async () => {
        const operation: CreateOperation = {
          id: 'op-1',
          entityType: 'todo',
          entityId: 'todo-1',
          kind: 'create',
          payload: { title: 'Write tests' },
          createdAt: 1_000,
          sequence: 1,
        };

        await adapter.putOperation({
          operation,
          status: { state: 'pending', attempts: 0 },
        });
        await adapter.putOperation({
          operation,
          status: { state: 'in-flight', attempts: 1 },
        });
        await adapter.putOperation({
          operation,
          status: { state: 'acknowledged', attempts: 1 },
        });

        const listed = await adapter.listOperations();
        expect(listed).toHaveLength(1);
        expect(listed[0]?.status).toEqual({
          state: 'acknowledged',
          attempts: 1,
        });
      });

      it('filters operations by states, entityType, entityId, and limit', async () => {
        const entries: readonly StoredOperation[] = [
          {
            operation: {
              id: 'op-1',
              entityType: 'todo',
              entityId: 'todo-1',
              kind: 'create',
              payload: { title: 'A' },
              createdAt: 1_000,
              sequence: 1,
            },
            status: { state: 'acknowledged', attempts: 1 },
          },
          {
            operation: {
              id: 'op-2',
              entityType: 'todo',
              entityId: 'todo-1',
              kind: 'update',
              payload: { title: 'B' },
              createdAt: 2_000,
              sequence: 2,
            },
            status: { state: 'pending', attempts: 0 },
          },
          {
            operation: {
              id: 'op-3',
              entityType: 'note',
              entityId: 'note-1',
              kind: 'create',
              payload: { body: 'hello' },
              createdAt: 3_000,
              sequence: 3,
            },
            status: { state: 'in-flight', attempts: 1 },
          },
          {
            operation: {
              id: 'op-4',
              entityType: 'todo',
              entityId: 'todo-2',
              kind: 'delete',
              createdAt: 4_000,
              sequence: 4,
            },
            status: { state: 'pending', attempts: 2 },
          },
        ];

        for (const entry of entries) {
          await adapter.putOperation(entry);
        }

        expect(
          (await adapter.listOperations({ states: ['pending'] })).map(
            (e) => e.operation.id
          )
        ).toEqual(['op-2', 'op-4']);

        expect(
          (
            await adapter.listOperations({ states: ['pending', 'in-flight'] })
          ).map((e) => e.operation.id)
        ).toEqual(['op-2', 'op-3', 'op-4']);

        expect(await adapter.listOperations({ states: [] })).toEqual([]);

        expect(
          (await adapter.listOperations({ entityType: 'todo' })).map(
            (e) => e.operation.id
          )
        ).toEqual(['op-1', 'op-2', 'op-4']);

        expect(
          (
            await adapter.listOperations({
              entityType: 'todo',
              entityId: 'todo-1',
              states: ['pending'],
            })
          ).map((e) => e.operation.id)
        ).toEqual(['op-2']);

        expect(
          (await adapter.listOperations({ states: ['pending'], limit: 1 })).map(
            (e) => e.operation.id
          )
        ).toEqual(['op-2']);

        expect(await adapter.listOperations({ limit: 0 })).toEqual([]);
      });

      it('rejects negative or non-integer limits with SyncError STORAGE_ERROR', async () => {
        await expect(
          adapter.listOperations({ limit: -1 })
        ).rejects.toMatchObject({
          name: 'SyncError',
          code: 'STORAGE_ERROR',
        });

        await expect(
          adapter.listOperations({ limit: 1.5 })
        ).rejects.toBeInstanceOf(SyncError);
      });

      it('isolates stored operations from caller mutations', async () => {
        const nested = { nested: { count: 1 } };
        const entry: StoredOperation = {
          operation: {
            id: 'op-1',
            entityType: 'todo',
            entityId: 'todo-1',
            kind: 'create',
            payload: nested,
            createdAt: 1_000,
            sequence: 1,
          },
          status: { state: 'pending', attempts: 0 },
        };

        await adapter.putOperation(entry);
        nested.nested.count = 999;

        const firstRead = await adapter.getOperation('op-1');
        expect(firstRead?.operation).toMatchObject({
          payload: { nested: { count: 1 } },
        });

        if (firstRead && firstRead.operation.kind === 'create') {
          Object.assign(firstRead.operation.payload, { mutated: true });
        }

        const secondRead = await adapter.getOperation('op-1');
        expect(secondRead?.operation).toMatchObject({
          payload: { nested: { count: 1 } },
        });
      });
    });

    describe('records', () => {
      it('returns null when a record does not exist', async () => {
        expect(await adapter.getRecord('todo', 'missing')).toBeNull();
      });

      it('returns an empty list when no records are stored', async () => {
        expect(await adapter.listRecords()).toEqual([]);
      });

      it('stores and retrieves live records and explicit tombstones', async () => {
        const live: LiveRecord = {
          entityType: 'todo',
          entityId: 'todo-1',
          version: 'v1',
          deleted: false,
          data: { title: 'Buy milk', items: [1, 2] },
        };
        const tombstone: TombstoneRecord = {
          entityType: 'todo',
          entityId: 'todo-2',
          version: 'v2',
          deleted: true,
        };

        await adapter.putRecord(live);
        await adapter.putRecord(tombstone);

        expect(await adapter.getRecord('todo', 'todo-1')).toEqual(live);
        const storedTombstone = await adapter.getRecord('todo', 'todo-2');
        expect(storedTombstone).toEqual(tombstone);
        expect(storedTombstone).not.toHaveProperty('data');
      });

      it('namespaces records by (entityType, entityId)', async () => {
        const todo: LiveRecord = {
          entityType: 'todo',
          entityId: 'shared-1',
          version: 'v1',
          deleted: false,
          data: { title: 'Todo' },
        };
        const note: LiveRecord = {
          entityType: 'note',
          entityId: 'shared-1',
          version: 'v1',
          deleted: false,
          data: { body: 'Note' },
        };

        await adapter.putRecord(todo);
        await adapter.putRecord(note);

        expect(await adapter.getRecord('todo', 'shared-1')).toEqual(todo);
        expect(await adapter.getRecord('note', 'shared-1')).toEqual(note);
        expect(await adapter.listRecords('todo')).toEqual([todo]);
        expect(await adapter.listRecords('note')).toEqual([note]);
      });

      it('overwrites a record on update and supports tombstone transitions', async () => {
        const created: LiveRecord = {
          entityType: 'todo',
          entityId: 'todo-1',
          version: 'v1',
          deleted: false,
          data: { title: 'Initial' },
        };
        const deleted: TombstoneRecord = {
          entityType: 'todo',
          entityId: 'todo-1',
          version: 'v2',
          deleted: true,
        };

        await adapter.putRecord(created);
        await adapter.putRecord(deleted);

        const current = await adapter.getRecord('todo', 'todo-1');
        expect(current).toEqual(deleted);
        expect(current).not.toHaveProperty('data');
        expect(await adapter.listRecords('todo')).toHaveLength(1);
      });

      it('lists records sorted deterministically by (entityType, entityId)', async () => {
        await adapter.putRecord({
          entityType: 'todo',
          entityId: 'b',
          version: 'v1',
          deleted: false,
          data: {},
        });
        await adapter.putRecord({
          entityType: 'note',
          entityId: 'z',
          version: 'v1',
          deleted: false,
          data: {},
        });
        await adapter.putRecord({
          entityType: 'todo',
          entityId: 'a',
          version: 'v1',
          deleted: false,
          data: {},
        });

        const all = await adapter.listRecords();
        expect(all.map((r) => `${r.entityType}:${r.entityId}`)).toEqual([
          'note:z',
          'todo:a',
          'todo:b',
        ]);
      });

      it('isolates stored records from caller mutations', async () => {
        const data = { nested: { done: false } };
        await adapter.putRecord({
          entityType: 'todo',
          entityId: 'todo-1',
          version: 'v1',
          deleted: false,
          data,
        });
        data.nested.done = true;

        const firstRead = await adapter.getRecord('todo', 'todo-1');
        expect(firstRead).toMatchObject({
          deleted: false,
          data: { nested: { done: false } },
        });

        if (firstRead && !firstRead.deleted) {
          Object.assign(firstRead.data, { mutated: true });
        }

        const secondRead = await adapter.getRecord('todo', 'todo-1');
        expect(secondRead).toMatchObject({
          deleted: false,
          data: { nested: { done: false } },
        });
      });
    });

    describe('sync cursor', () => {
      it('starts as null, stores updates, and can be cleared back to null', async () => {
        expect(await adapter.getCursor()).toBeNull();

        await adapter.setCursor('cursor-1');
        expect(await adapter.getCursor()).toBe('cursor-1');

        await adapter.setCursor('cursor-2');
        expect(await adapter.getCursor()).toBe('cursor-2');

        await adapter.setCursor(null);
        expect(await adapter.getCursor()).toBeNull();
      });
    });

    describe('atomic batch writes', () => {
      it('handles an empty batch without altering existing state', async () => {
        await adapter.setCursor('c-1');
        await adapter.batch([]);
        expect(await adapter.getCursor()).toBe('c-1');
      });

      it('persists mixed operations, records, and cursor updates together', async () => {
        const entry: StoredOperation = {
          operation: {
            id: 'op-1',
            entityType: 'todo',
            entityId: 'todo-1',
            kind: 'create',
            payload: { title: 'Batched' },
            createdAt: 1_000,
            sequence: 1,
          },
          status: { state: 'acknowledged', attempts: 1 },
        };
        const record: LiveRecord = {
          entityType: 'todo',
          entityId: 'todo-1',
          version: 'v1',
          deleted: false,
          data: { title: 'Batched' },
        };

        await adapter.batch([
          { kind: 'putOperation', entry },
          { kind: 'putRecord', record },
          { kind: 'setCursor', cursor: 'cursor-10' },
        ]);

        expect(await adapter.getOperation('op-1')).toEqual(entry);
        expect(await adapter.getRecord('todo', 'todo-1')).toEqual(record);
        expect(await adapter.getCursor()).toBe('cursor-10');
      });

      it('applies multiple mutations to the same target in array order', async () => {
        await adapter.batch([
          { kind: 'setCursor', cursor: 'c1' },
          { kind: 'setCursor', cursor: 'c2' },
          {
            kind: 'putRecord',
            record: {
              entityType: 'todo',
              entityId: 'todo-1',
              version: 'v1',
              deleted: false,
              data: { title: 'First' },
            },
          },
          {
            kind: 'putRecord',
            record: {
              entityType: 'todo',
              entityId: 'todo-1',
              version: 'v2',
              deleted: true,
            },
          },
        ]);

        expect(await adapter.getCursor()).toBe('c2');
        expect(await adapter.getRecord('todo', 'todo-1')).toEqual({
          entityType: 'todo',
          entityId: 'todo-1',
          version: 'v2',
          deleted: true,
        });
      });
    });
  });
}
