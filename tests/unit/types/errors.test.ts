import { describe, expect, expectTypeOf, it } from 'vitest';
import { SyncError } from '../../../src/types/index.js';
import type { SyncErrorCode } from '../../../src/types/index.js';

describe('SyncError', () => {
  it('has exactly the documented error codes', () => {
    expectTypeOf<SyncErrorCode>().toEqualTypeOf<
      | 'STORAGE_ERROR'
      | 'TRANSPORT_ERROR'
      | 'OFFLINE'
      | 'UNAUTHORIZED'
      | 'OPERATION_REJECTED'
      | 'INVALID_OPERATION'
      | 'CONFLICT_RESOLUTION_FAILED'
    >();
  });

  it('is an Error carrying a name, code, and message', () => {
    const error = new SyncError('OFFLINE', 'backend unreachable');

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(SyncError);
    expect(error.name).toBe('SyncError');
    expect(error.code).toBe('OFFLINE');
    expect(error.message).toBe('backend unreachable');
    expect(error.cause).toBeUndefined();
  });

  it('preserves the underlying cause', () => {
    const cause = new TypeError('disk full');
    const error = new SyncError('STORAGE_ERROR', 'write failed', { cause });

    expect(error.cause).toBe(cause);
  });

  it('does not allow its code to be reassigned', () => {
    const error = new SyncError('OFFLINE', 'backend unreachable');

    // @ts-expect-error the error code is readonly
    error.code = 'UNAUTHORIZED';

    expectTypeOf<SyncError['code']>().toEqualTypeOf<SyncErrorCode>();
  });
});
