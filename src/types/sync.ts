import type {
  Operation,
  OperationId,
  OperationRejection,
} from './operation.js';
import type { RecordVersion, SyncRecord } from './record.js';

/**
 * Opaque position in the backend's change feed. Only the backend interprets
 * it; the engine stores it and sends it back on the next pull.
 */
export type SyncCursor = string;

/** A batch of operations to send to the backend, in send order. */
export interface PushRequest {
  readonly operations: readonly Operation[];
}

/**
 * The backend's verdict on one pushed operation, discriminated by `outcome`.
 *
 * - `acknowledged`: applied (or already applied, for a duplicate delivery).
 * - `rejected`: permanently refused; retrying will not help.
 * - `retryable`: not applied this time; safe to send again later.
 */
export type PushOperationResult =
  | {
      readonly outcome: 'acknowledged';
      readonly operationId: OperationId;
      readonly version: RecordVersion;
    }
  | {
      readonly outcome: 'rejected';
      readonly operationId: OperationId;
      readonly rejection: OperationRejection;
    }
  | {
      readonly outcome: 'retryable';
      readonly operationId: OperationId;
      readonly message: string;
    };

/** The name of a push outcome. */
export type PushOutcome = PushOperationResult['outcome'];

/** The backend's response to a push, with one result per operation. */
export interface PushResult {
  readonly results: readonly PushOperationResult[];
}

/** A request for remote changes made after `cursor`. */
export interface PullRequest {
  /** `null` requests changes from the beginning of the feed. */
  readonly cursor: SyncCursor | null;
}

/** A page of remote changes and the cursor to resume from. */
export interface PullResult {
  readonly changes: readonly SyncRecord[];
  readonly cursor: SyncCursor;
  /** `true` when more changes are available beyond this page. */
  readonly hasMore: boolean;
}
