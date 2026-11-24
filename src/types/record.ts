import type { JsonObject } from './json.js';

/** Identifies a kind of entity, such as `"todo"` or `"invoice"`. */
export type EntityType = string;

/** Identifies a single entity within its entity type. */
export type EntityId = string;

/**
 * Opaque version token assigned by the backend.
 *
 * The engine only compares versions for equality. It never orders or does
 * arithmetic on them, so numbers, ETags, and hashes all fit once stringified.
 */
export type RecordVersion = string;

/** Sync metadata shared by every record, whether live or deleted. */
export interface RecordMetadata {
  readonly entityType: EntityType;
  readonly entityId: EntityId;
  readonly version: RecordVersion;
  readonly deleted: boolean;
}

/** A record that exists and carries data. */
export interface LiveRecord extends RecordMetadata {
  readonly deleted: false;
  readonly data: JsonObject;
}

/**
 * A deleted record. Deletes are explicit tombstones, never the absence of
 * data, so a tombstone carries no `data` field.
 */
export interface TombstoneRecord extends RecordMetadata {
  readonly deleted: true;
}

/** A record as stored locally or received from the backend. */
export type SyncRecord = LiveRecord | TombstoneRecord;
