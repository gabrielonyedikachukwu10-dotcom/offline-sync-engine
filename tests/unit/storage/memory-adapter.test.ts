import { describe, expect, it } from 'vitest';
import { MemoryStorageAdapter } from '../../../src/storage/index.js';
import { SyncError } from '../../../src/types/index.js';
import { defineStorageAdapterContract } from '../../contract/storage-adapter.contract.js';

defineStorageAdapterContract(
  'MemoryStorageAdapter',
  () => new MemoryStorageAdapter()
);

describe('MemoryStorageAdapter atomicity', () => {
  it('leaves prior state untouched if staging a batch throws mid-way', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.setCursor('initial-cursor');
    await adapter.putRecord({
      entityType: 'todo',
      entityId: 'todo-1',
      version: 'v1',
      deleted: false,
      data: { title: 'Original' },
    });

    const explodingPayload: Record<string, string> = {};
    Object.defineProperty(explodingPayload, 'boom', {
      enumerable: true,
      get() {
        throw new Error('simulated failure mid-batch');
      },
    });

    await expect(
      adapter.batch([
        { kind: 'setCursor', cursor: 'partial-cursor' },
        {
          kind: 'putRecord',
          record: {
            entityType: 'todo',
            entityId: 'todo-1',
            version: 'v2',
            deleted: false,
            data: explodingPayload,
          },
        },
      ])
    ).rejects.toBeInstanceOf(SyncError);

    expect(await adapter.getCursor()).toBe('initial-cursor');
    expect(await adapter.getRecord('todo', 'todo-1')).toEqual({
      entityType: 'todo',
      entityId: 'todo-1',
      version: 'v1',
      deleted: false,
      data: { title: 'Original' },
    });
  });
});
