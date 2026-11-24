import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  CreateOperation,
  DeleteOperation,
  JsonObject,
  Operation,
  OperationKind,
  OperationState,
  OperationStatus,
  UpdateOperation,
} from '../../../src/types/index.js';

function assertNever(value: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(value)}`);
}

function describeOperation(operation: Operation): string {
  switch (operation.kind) {
    case 'create':
      return 'create';
    case 'update':
      return 'update';
    case 'delete':
      return 'delete';
    default:
      return assertNever(operation);
  }
}

function describeStatus(status: OperationStatus): string {
  switch (status.state) {
    case 'pending':
      return 'pending';
    case 'in-flight':
      return 'in-flight';
    case 'acknowledged':
      return 'acknowledged';
    case 'rejected':
      return status.rejection.code;
    default:
      return assertNever(status);
  }
}

const base = {
  id: 'op-1',
  entityType: 'todo',
  entityId: 'todo-1',
  createdAt: 1_000,
  sequence: 1,
} as const;

describe('Operation', () => {
  it('has exactly the kinds create, update, and delete', () => {
    expectTypeOf<OperationKind>().toEqualTypeOf<
      'create' | 'update' | 'delete'
    >();
  });

  it('is exhaustively switchable on kind', () => {
    const operations: readonly Operation[] = [
      { ...base, kind: 'create', payload: { title: 'Buy milk' } },
      { ...base, kind: 'update', payload: { done: true } },
      { ...base, kind: 'delete' },
    ];

    expect(operations.map(describeOperation)).toEqual([
      'create',
      'update',
      'delete',
    ]);
  });

  it('requires a JSON payload on create and update', () => {
    expectTypeOf<CreateOperation['payload']>().toEqualTypeOf<JsonObject>();
    expectTypeOf<UpdateOperation['payload']>().toEqualTypeOf<JsonObject>();

    // @ts-expect-error a create operation without a payload must not compile
    const missingPayload: CreateOperation = { ...base, kind: 'create' };
    expectTypeOf(missingPayload).toEqualTypeOf<CreateOperation>();
  });

  it('represents deletes as explicit tombstones without a payload (invariant 7)', () => {
    expectTypeOf<DeleteOperation>().not.toHaveProperty('payload');

    const tombstone: DeleteOperation = {
      ...base,
      kind: 'delete',
      // @ts-expect-error a delete operation must not carry a payload
      payload: {},
    };
    expectTypeOf(tombstone).toEqualTypeOf<DeleteOperation>();
  });

  it('cannot have its identity or payload mutated (invariant 6)', () => {
    const operation: UpdateOperation = {
      ...base,
      kind: 'update',
      payload: { title: 'Buy milk' },
    };

    // @ts-expect-error operation identity is readonly after creation
    operation.id = 'op-2';
    // @ts-expect-error operation sequence is readonly after creation
    operation.sequence = 2;
    // @ts-expect-error the payload reference is readonly after creation
    operation.payload = {};
    // @ts-expect-error payload contents are deeply readonly
    operation.payload['title'] = 'Buy bread';

    expectTypeOf(operation).toEqualTypeOf<UpdateOperation>();
  });
});

describe('OperationStatus', () => {
  it('has exactly the states pending, in-flight, acknowledged, and rejected', () => {
    expectTypeOf<OperationState>().toEqualTypeOf<
      'pending' | 'in-flight' | 'acknowledged' | 'rejected'
    >();
  });

  it('is exhaustively switchable on state', () => {
    const statuses: readonly OperationStatus[] = [
      { state: 'pending', attempts: 0 },
      { state: 'in-flight', attempts: 1 },
      { state: 'acknowledged', attempts: 1 },
      {
        state: 'rejected',
        attempts: 1,
        rejection: { code: 'VALIDATION', message: 'title is required' },
      },
    ];

    expect(statuses.map(describeStatus)).toEqual([
      'pending',
      'in-flight',
      'acknowledged',
      'VALIDATION',
    ]);
  });

  it('carries a rejection only in the rejected state', () => {
    type Rejected = Extract<OperationStatus, { state: 'rejected' }>;
    type Pending = Extract<OperationStatus, { state: 'pending' }>;

    expectTypeOf<Rejected>().toHaveProperty('rejection');
    expectTypeOf<Pending>().not.toHaveProperty('rejection');

    // @ts-expect-error a rejected status without a rejection must not compile
    const missingRejection: OperationStatus = {
      state: 'rejected',
      attempts: 1,
    };
    expectTypeOf(missingRejection).toEqualTypeOf<OperationStatus>();
  });
});
