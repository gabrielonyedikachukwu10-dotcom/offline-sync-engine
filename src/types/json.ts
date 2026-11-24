/**
 * JSON-compatible value types.
 *
 * Operation payloads and record data are restricted to JSON so that every
 * `StorageAdapter` (SQLite, IndexedDB, AsyncStorage, in-memory) and every
 * `Transport` can persist and send them without custom serialization.
 */

/** A JSON primitive value. */
export type JsonPrimitive = string | number | boolean | null;

/** Any JSON value, deeply readonly. */
export type JsonValue = JsonPrimitive | JsonArray | JsonObject;

/** A readonly JSON array. */
export type JsonArray = readonly JsonValue[];

/** A readonly JSON object with string keys. */
export type JsonObject = { readonly [key: string]: JsonValue };
