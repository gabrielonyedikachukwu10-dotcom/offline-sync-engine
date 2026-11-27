import {
  SyncError,
  type EntityId,
  type EntityType,
  type JsonArray,
  type JsonObject,
  type JsonValue,
  type Operation,
  type OperationId,
  type OperationStatus,
  type SyncCursor,
  type SyncRecord,
} from '../types/index.js';
import type {
  OperationFilter,
  StorageAdapter,
  StorageMutation,
  StoredOperation,
} from './storage-adapter.js';

/**
 * In-memory reference implementation of {@link StorageAdapter}.
 *
 * Deep-clones values on every read and write so caller mutations cannot corrupt
 * stored state, matching the isolation of serialized database adapters.
 */
export class MemoryStorageAdapter implements StorageAdapter {
  private readonly operations = new Map<OperationId, StoredOperation>();
  private readonly records = new Map<string, SyncRecord>();
  private cursor: SyncCursor | null = null;

  public getOperation(id: OperationId): Promise<StoredOperation | null> {
    const entry = this.operations.get(id);
    return Promise.resolve(entry ? cloneStoredOperation(entry) : null);
  }

  public listOperations(
    filter?: OperationFilter
  ): Promise<readonly StoredOperation[]> {
    if (filter?.limit !== undefined) {
      if (!Number.isInteger(filter.limit) || filter.limit < 0) {
        return Promise.reject(
          new SyncError(
            'STORAGE_ERROR',
            `Invalid operation filter limit: ${filter.limit}`
          )
        );
      }
      if (filter.limit === 0) {
        return Promise.resolve([]);
      }
    }

    if (filter?.states !== undefined && filter.states.length === 0) {
      return Promise.resolve([]);
    }

    const allowedStates =
      filter?.states !== undefined ? new Set(filter.states) : null;

    const matching: StoredOperation[] = [];
    for (const entry of this.operations.values()) {
      if (allowedStates !== null && !allowedStates.has(entry.status.state)) {
        continue;
      }
      if (
        filter?.entityType !== undefined &&
        entry.operation.entityType !== filter.entityType
      ) {
        continue;
      }
      if (
        filter?.entityId !== undefined &&
        entry.operation.entityId !== filter.entityId
      ) {
        continue;
      }
      matching.push(cloneStoredOperation(entry));
    }

    matching.sort((a, b) => a.operation.sequence - b.operation.sequence);

    if (filter?.limit !== undefined) {
      return Promise.resolve(matching.slice(0, filter.limit));
    }

    return Promise.resolve(matching);
  }

  public putOperation(entry: StoredOperation): Promise<void> {
    this.operations.set(entry.operation.id, cloneStoredOperation(entry));
    return Promise.resolve();
  }

  public getRecord(
    entityType: EntityType,
    entityId: EntityId
  ): Promise<SyncRecord | null> {
    const record = this.records.get(makeRecordKey(entityType, entityId));
    return Promise.resolve(record ? cloneRecord(record) : null);
  }

  public listRecords(entityType?: EntityType): Promise<readonly SyncRecord[]> {
    const result: SyncRecord[] = [];
    for (const record of this.records.values()) {
      if (entityType !== undefined && record.entityType !== entityType) {
        continue;
      }
      result.push(cloneRecord(record));
    }

    result.sort((a, b) => {
      const typeOrder = compareStrings(a.entityType, b.entityType);
      if (typeOrder !== 0) {
        return typeOrder;
      }
      return compareStrings(a.entityId, b.entityId);
    });

    return Promise.resolve(result);
  }

  public putRecord(record: SyncRecord): Promise<void> {
    const key = makeRecordKey(record.entityType, record.entityId);
    this.records.set(key, cloneRecord(record));
    return Promise.resolve();
  }

  public getCursor(): Promise<SyncCursor | null> {
    return Promise.resolve(this.cursor);
  }

  public setCursor(cursor: SyncCursor | null): Promise<void> {
    this.cursor = cursor;
    return Promise.resolve();
  }

  public batch(mutations: readonly StorageMutation[]): Promise<void> {
    if (mutations.length === 0) {
      return Promise.resolve();
    }

    const stagedOperations = new Map<OperationId, StoredOperation>();
    const stagedRecords = new Map<string, SyncRecord>();
    let nextCursor = this.cursor;

    try {
      for (const mutation of mutations) {
        switch (mutation.kind) {
          case 'putOperation':
            stagedOperations.set(
              mutation.entry.operation.id,
              cloneStoredOperation(mutation.entry)
            );
            break;
          case 'putRecord':
            stagedRecords.set(
              makeRecordKey(
                mutation.record.entityType,
                mutation.record.entityId
              ),
              cloneRecord(mutation.record)
            );
            break;
          case 'setCursor':
            nextCursor = mutation.cursor;
            break;
        }
      }
    } catch (error: unknown) {
      return Promise.reject(
        error instanceof SyncError
          ? error
          : new SyncError('STORAGE_ERROR', 'Failed to apply storage batch', {
              cause: error,
            })
      );
    }

    for (const [id, entry] of stagedOperations) {
      this.operations.set(id, entry);
    }
    for (const [key, record] of stagedRecords) {
      this.records.set(key, record);
    }
    this.cursor = nextCursor;

    return Promise.resolve();
  }
}

function makeRecordKey(entityType: EntityType, entityId: EntityId): string {
  return JSON.stringify([entityType, entityId]);
}

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function isJsonArray(value: JsonArray | JsonObject): value is JsonArray {
  return Array.isArray(value);
}

function cloneJsonValue(value: JsonValue): JsonValue {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (isJsonArray(value)) {
    return value.map(cloneJsonValue);
  }
  return cloneJsonObject(value);
}

function cloneJsonObject(obj: JsonObject): JsonObject {
  const copy: Record<string, JsonValue> = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== undefined) {
      copy[key] = cloneJsonValue(val);
    }
  }
  return copy;
}

function cloneOperation(op: Operation): Operation {
  switch (op.kind) {
    case 'create':
    case 'update':
      return {
        id: op.id,
        entityType: op.entityType,
        entityId: op.entityId,
        kind: op.kind,
        payload: cloneJsonObject(op.payload),
        createdAt: op.createdAt,
        sequence: op.sequence,
      };
    case 'delete':
      return {
        id: op.id,
        entityType: op.entityType,
        entityId: op.entityId,
        kind: 'delete',
        createdAt: op.createdAt,
        sequence: op.sequence,
      };
  }
}

function cloneStatus(status: OperationStatus): OperationStatus {
  switch (status.state) {
    case 'pending':
    case 'in-flight':
    case 'acknowledged':
      return { state: status.state, attempts: status.attempts };
    case 'rejected':
      return {
        state: 'rejected',
        attempts: status.attempts,
        rejection: {
          code: status.rejection.code,
          message: status.rejection.message,
        },
      };
  }
}

function cloneStoredOperation(entry: StoredOperation): StoredOperation {
  return {
    operation: cloneOperation(entry.operation),
    status: cloneStatus(entry.status),
  };
}

function cloneRecord(record: SyncRecord): SyncRecord {
  if (record.deleted) {
    return {
      entityType: record.entityType,
      entityId: record.entityId,
      version: record.version,
      deleted: true,
    };
  }
  return {
    entityType: record.entityType,
    entityId: record.entityId,
    version: record.version,
    deleted: false,
    data: cloneJsonObject(record.data),
  };
}
