// The contract between the offline materializer (writer) and the Worker
// (reader) for everything computed in TypeScript: player records (primary
// position, percentiles, comparisons) and position statistics. Search,
// typeahead and other lookups query D1 directly (src/data/queries.ts).
//
// A publish overwrites records in place and deletes the ones a build no longer
// produces. Nothing makes that atomic: each record reaches the edge on its own
// schedule (see RECORD_CACHE_TTL in src/server/kv.ts), so for a while after a
// publish a page can combine records from before and after it. Data changes a
// handful of times a year, so that's accepted.

import { readOnly } from 'lifetimes';

import type { Comparison, Percentile, Player, PlayerId, PositionId, PositionStatistics } from '../domain/types.ts';

/**
 * A KV key name that also carries, at the type level only, the type of the
 * record stored under it. Readers and writers take a KvKey<T>, so a key can't
 * be read or written as the wrong record type.
 */
export interface KvKey<T> {
  readonly name: string;
  /** Phantom: never set at runtime. */
  readonly record?: T;
}

const key = <T>(name: string): KvKey<T> => ({ name });

export const kvKeys = readOnly({
  meta: () => key<MetaRecord>('meta'),
  player: (id: PlayerId) => key<PlayerRecord>(`player/${id}`),
  stats: (pos: PositionId) => key<StatsRecord>(`stats/${pos}`),
  comparisons: (id: PlayerId) => key<ComparisonsRecord>(`comparisons/${id}`),
});

export interface MetaRecord {
  generatedAt: string;
  /** Positions with at least one listed player (v_roster), in canonical order. */
  positions: PositionId[];
  playerCount: number;
}

/** `player/{id}`: everything needed to render a player page with one read. */
export interface PlayerRecord {
  player: Player;
  /** Percentiles at every position that has a roster, eligible or not. */
  percentiles: Partial<Record<PositionId, Percentile[]>>;
  /** Comparable players at each eligible position that has a roster. */
  comparisons: Partial<Record<PositionId, Comparison[]>>;
}

/** `stats/{pos}` */
export type StatsRecord = PositionStatistics;

/**
 * `comparisons/{id}`: a player's comparable players at every position that has
 * a roster but that they aren't listed at, as [playerId, score] pairs, most
 * similar first. Kept out of the player record, and down to ids and scores,
 * because most views are at a listed position and shouldn't pay to read these;
 * the comparable players' summaries and percentiles come from their own
 * player records.
 */
export type ComparisonsRecord = Partial<Record<PositionId, Array<[PlayerId, number]>>>;
