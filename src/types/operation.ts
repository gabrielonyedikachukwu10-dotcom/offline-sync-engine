import type { JsonObject } from './json.js';
import type { EntityId, EntityType } from './record.js';

/**
 * Stable unique identifier of an operation. It is assigned once at creation
 * and reused on every retry so the backend can deduplicate deliveries.
 */
export type OperationId = string;

/** Fields shared by every operation. All are immutable after creation. */
interface OperationBase {
  readonly id: OperationId;
  readonly entityType: EntityType;
  readonly entityId: EntityId;
  /** Creation time in epoch milliseconds, read from the injected `Clock`. */
  readonly createdAt: number;
  /** Monotonically increasing local sequence number defining send order. */
  readonly sequence: number;
}

/** Creates an entity with the given payload. */
export interface CreateOperation extends OperationBase {
  readonly kind: 'create';
  readonly payload: JsonObject;
}

/**
 * Updates an entity. The meaning of the payload (full replacement or partial
 * change set) is defined by the application and its backend; the engine
 * treats it as opaque.
 */
export interface UpdateOperation extends OperationBase {
  readonly kind: 'update';
  readonly payload: JsonObject;
}

/** Deletes an entity. A delete is an explicit tombstone and has no payload. */
export interface DeleteOperation extends OperationBase {
  readonly kind: 'delete';
}

/** An immutable local change, discriminated by `kind`. */
export type Operation = CreateOperation | UpdateOperation | DeleteOperation;

/** The kind of change an operation represents. */
export type OperationKind = Operation['kind'];

/** Why the backend permanently refused an operation. */
export interface OperationRejection {
  readonly code: string;
  readonly message: string;
}

/**
 * Lifecycle state of an operation in the outbox, discriminated by `state`.
 *
 * Status lives apart from the `Operation` itself: an operation never changes,
 * only its status and retry metadata (`attempts`) do.
 */
export type OperationStatus =
  | { readonly state: 'pending'; readonly attempts: number }
  | { readonly state: 'in-flight'; readonly attempts: number }
  | { readonly state: 'acknowledged'; readonly attempts: number }
  | {
      readonly state: 'rejected';
      readonly attempts: number;
      readonly rejection: OperationRejection;
    };

/** The name of an operation lifecycle state. */
export type OperationState = OperationStatus['state'];
