import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  JsonObject,
  LiveRecord,
  RecordVersion,
  SyncRecord,
  TombstoneRecord,
} from '../../../src/types/index.js';

function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`);
}

function readData(record: SyncRecord): JsonObject | null {
  switch (record.deleted) {
    case false:
      return record.data;
    case true:
      return null;
    default:
      return assertNever(record);
  }
}

const metadata = {
  entityType: 'todo',
  entityId: 'todo-1',
  version: 'v1',
} as const;

describe('SyncRecord', () => {
  it('uses an opaque string version', () => {
    expectTypeOf<RecordVersion>().toEqualTypeOf<string>();
  });

  it('is exhaustively switchable on the deleted flag', () => {
    const records: readonly SyncRecord[] = [
      { ...metadata, deleted: false, data: { title: 'Buy milk' } },
      { ...metadata, deleted: true },
    ];

    expect(records.map(readData)).toEqual([{ title: 'Buy milk' }, null]);
  });

  it('requires data on a live record', () => {
    expectTypeOf<LiveRecord['data']>().toEqualTypeOf<JsonObject>();

    // @ts-expect-error a live record without data must not compile
    const missingData: LiveRecord = { ...metadata, deleted: false };
    expectTypeOf(missingData).toEqualTypeOf<LiveRecord>();
  });

  it('represents deletion as an explicit tombstone without data (invariant 7)', () => {
    expectTypeOf<TombstoneRecord>().not.toHaveProperty('data');

    const tombstone: TombstoneRecord = {
      ...metadata,
      deleted: true,
      // @ts-expect-error a tombstone must not carry data
      data: {},
    };
    expectTypeOf(tombstone).toEqualTypeOf<TombstoneRecord>();
  });
});
