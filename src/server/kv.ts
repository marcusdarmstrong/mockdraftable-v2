import 'server-only';
import { env } from 'cloudflare:workers';

import type { KvKey } from '../data/kv-schema.ts';

export class DataUnavailableError extends Error {
  constructor() {
    super('KV has no meta record. Run npm run data:build && npm run data:publish.');
  }
}

/**
 * How long an edge location may serve a record without rechecking KV, which is
 * also how long a publish can take to reach every location.
 */
const RECORD_CACHE_TTL_SECONDS = 3_600;

/**
 * Reads a JSON record. Every value was written by scripts/materialize.ts from a
 * value type-checked against the same KvKey<T>.
 */
export const readRecord = <T>(key: KvKey<T>): Promise<T | null> =>
  env.DATA.get<T>(key.name, { type: 'json', cacheTtl: RECORD_CACHE_TTL_SECONDS });
