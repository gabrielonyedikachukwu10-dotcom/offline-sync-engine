import type {
  EntityId,
  EntityType,
  Operation,
  OperationId,
  OperationState,
  OperationStatus,
  SyncCursor,
  SyncRecord,
} from '../types/index.js';

/**
 * An outbox operation paired with its mutable lifecycle status.
 *
 * The inner `operation` is immutable after creation; only `status` changes as
 * the engine sends, retries, acknowledges, or rejects the operation.
 */
export interface StoredOperation {
  readonly operation: Operation;
  readonly status: OperationStatus;
}

/** Optional criteria for filtering stored operations. */
export interface OperationFilter {
  /** Include only operations whose status state is in this list. */
  readonly states?: readonly OperationState[];
  /** Include only operations targeting this entity type. */
  readonly entityType?: EntityType;
  /** Include only operations targeting this entity ID. */
  readonly entityId?: EntityId;
  /** Maximum number of matching operations to return. Must be a non-negative integer. */
  readonly limit?: number;
}

/**
 * A single persistence mutation executed inside {@link StorageAdapter.batch}.
 */
export type StorageMutation =
  | { readonly kind: 'putOperation'; readonly entry: StoredOperation }
  | { readonly kind: 'putRecord'; readonly record: SyncRecord }
  | { readonly kind: 'setCursor'; readonly cursor: SyncCursor | null };

/**
 * Persistence contract for `offline-sync-engine`.
 *
 * All operations, local records, and the sync cursor are persisted through this
 * interface. Implementations must wrap storage failures in `SyncError` with
 * code `'STORAGE_ERROR'`, avoid leaking mutable object references across
 * calls, and execute {@link StorageAdapter.batch} atomically.
 */
export interface StorageAdapter {
  /**
   * Reads a single stored operation by its ID, or `null` if not found.
   */
  getOperation(id: OperationId): Promise<StoredOperation | null>;

  /**
   * Lists stored operations ordered by `operation.sequence` ascending.
   *
   * When `filter` is provided, only operations matching all specified criteria
   * are returned.
   */
  listOperations(filter?: OperationFilter): Promise<readonly StoredOperation[]>;

  /**
   * Inserts or updates a stored operation keyed by `entry.operation.id`.
   */
  putOperation(entry: StoredOperation): Promise<void>;

  /**
   * Reads a single record by `(entityType, entityId)`, or `null` if not found.
   */
  getRecord(
    entityType: EntityType,
    entityId: EntityId
  ): Promise<SyncRecord | null>;

  /**
   * Lists stored records, optionally filtered by `entityType`, ordered
   * deterministically by `(entityType, entityId)`.
   */
  listRecords(entityType?: EntityType): Promise<readonly SyncRecord[]>;

  /**
   * Inserts or updates a live record or explicit tombstone keyed by
   * `(record.entityType, record.entityId)`.
   */
  putRecord(record: SyncRecord): Promise<void>;

  /**
   * Reads the stored sync cursor, or `null` if no cursor has been persisted.
   */
  getCursor(): Promise<SyncCursor | null>;

  /**
   * Persists the sync cursor, or clears it when `cursor` is `null`.
   */
  setCursor(cursor: SyncCursor | null): Promise<void>;

  /**
   * Applies a sequence of mutations atomically: either all mutations take
   * effect in order, or none are persisted on failure.
   */
  batch(mutations: readonly StorageMutation[]): Promise<void>;
}
