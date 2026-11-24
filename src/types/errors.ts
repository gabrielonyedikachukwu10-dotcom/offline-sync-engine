/**
 * Machine-readable categories of domain failure.
 *
 * - `STORAGE_ERROR`: the `StorageAdapter` failed to read or write.
 * - `TRANSPORT_ERROR`: the `Transport` failed in a way that may succeed on retry.
 * - `OFFLINE`: the backend is unreachable.
 * - `UNAUTHORIZED`: the backend refused the caller's credentials.
 * - `OPERATION_REJECTED`: the backend permanently refused an operation.
 * - `INVALID_OPERATION`: an operation failed local validation.
 * - `CONFLICT_RESOLUTION_FAILED`: a conflict resolver threw or returned an invalid result.
 */
export type SyncErrorCode =
  | 'STORAGE_ERROR'
  | 'TRANSPORT_ERROR'
  | 'OFFLINE'
  | 'UNAUTHORIZED'
  | 'OPERATION_REJECTED'
  | 'INVALID_OPERATION'
  | 'CONFLICT_RESOLUTION_FAILED';

/** Options accepted by {@link SyncError}. */
export interface SyncErrorOptions {
  /** The underlying error or value that caused this failure. */
  readonly cause?: unknown;
}

/**
 * The single error type thrown or emitted for domain failures. Callers branch
 * on `code` rather than on subclasses or message text.
 */
export class SyncError extends Error {
  public override readonly name = 'SyncError';
  public readonly code: SyncErrorCode;

  public constructor(
    code: SyncErrorCode,
    message: string,
    options?: SyncErrorOptions
  ) {
    super(message, options);
    this.code = code;
  }
}
