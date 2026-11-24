import type { IdGenerator } from '../../src/utils/index.js';

/**
 * A deterministic ID generator for tests. Returns `"<prefix>-1"`,
 * `"<prefix>-2"`, and so on.
 */
export class FakeIdGenerator implements IdGenerator {
  private count = 0;
  private readonly prefix: string;

  public constructor(prefix = 'id') {
    this.prefix = prefix;
  }

  public next(): string {
    this.count += 1;
    return `${this.prefix}-${this.count}`;
  }
}
