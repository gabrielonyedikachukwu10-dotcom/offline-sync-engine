import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  Operation,
  PullRequest,
  PushOperationResult,
  PushOutcome,
  PushRequest,
  SyncCursor,
} from '../../../src/types/index.js';

function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`);
}

function describeResult(result: PushOperationResult): string {
  switch (result.outcome) {
    case 'acknowledged':
      return result.version;
    case 'rejected':
      return result.rejection.code;
    case 'retryable':
      return result.message;
    default:
      return assertNever(result);
  }
}

describe('PushOperationResult', () => {
  it('has exactly the outcomes acknowledged, rejected, and retryable', () => {
    expectTypeOf<PushOutcome>().toEqualTypeOf<
      'acknowledged' | 'rejected' | 'retryable'
    >();
  });

  it('is exhaustively switchable on outcome', () => {
    const results: readonly PushOperationResult[] = [
      { outcome: 'acknowledged', operationId: 'op-1', version: 'v2' },
      {
        outcome: 'rejected',
        operationId: 'op-2',
        rejection: { code: 'FORBIDDEN', message: 'not allowed' },
      },
      { outcome: 'retryable', operationId: 'op-3', message: 'timeout' },
    ];

    expect(results.map(describeResult)).toEqual(['v2', 'FORBIDDEN', 'timeout']);
  });

  it('requires the new version on acknowledgement', () => {
    // @ts-expect-error an acknowledgement without a version must not compile
    const missingVersion: PushOperationResult = {
      outcome: 'acknowledged',
      operationId: 'op-1',
    };
    expectTypeOf(missingVersion).toEqualTypeOf<PushOperationResult>();
  });
});

describe('PushRequest', () => {
  it('holds a readonly batch of operations', () => {
    expectTypeOf<PushRequest['operations']>().toEqualTypeOf<
      readonly Operation[]
    >();
    expectTypeOf<PushRequest['operations']>().not.toHaveProperty('push');
  });
});

describe('PullRequest', () => {
  it('accepts a null cursor for a pull from the beginning', () => {
    expectTypeOf<PullRequest['cursor']>().toEqualTypeOf<SyncCursor | null>();

    const initial: PullRequest = { cursor: null };
    expect(initial.cursor).toBeNull();
  });
});
