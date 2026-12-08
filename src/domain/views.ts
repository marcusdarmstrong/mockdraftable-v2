// Per-position derived data.
//
// Offline, the materializer uses all of this to precompute percentiles for
// every (player, position) pair and comparisons for every (player, eligible
// position) pair. Online, the Worker only ever runs nearestPlayers(), for the
// rare player viewed against a position they aren't listed at; percentiles are
// always read, never computed.

import { nearest, zVector, type Candidate } from './comparisons.ts';
import { allMeasurables, getMeasurableByKey } from './measurables.ts';
import { distributionStatistics, percentile } from './statistics.ts';
import type { Comparison, MeasurableKey, Measurement, Percentile, PlayerId, PositionStatistics } from './types.ts';

/** Ascending-sorted measurements per measurable at a position. Offline only. */
export type Distributions = Map<MeasurableKey, Float64Array>;

export const COMPARISON_COUNT = 10;

export const buildDistributions = (players: Iterable<{ measurements: readonly Measurement[] }>): Distributions => {
  const columns = new Map<MeasurableKey, number[]>();
  for (const { measurements } of players) {
    for (const { measurableKey, measurement } of measurements) {
      let column = columns.get(measurableKey);
      if (!column) columns.set(measurableKey, (column = []));
      column.push(measurement);
    }
  }
  return new Map([...columns].map(([key, values]) => [key, Float64Array.from(values).toSorted()]));
};

export const computePositionStatistics = (distributions: ReadonlyMap<MeasurableKey, ArrayLike<number>>) => {
  const stats: PositionStatistics = {};
  for (const { key } of allMeasurables) {
    const values = distributions.get(key);
    if (values && values.length > 0) stats[key] = distributionStatistics(values);
  }
  return stats;
};

/** Percentiles of a player's measurements against a position's distributions (0 where it has none). */
export const percentilesAt = (measurements: readonly Measurement[], distributions: Distributions): Percentile[] =>
  measurements.flatMap(({ measurableKey, measurement }) => {
    const measurable = getMeasurableByKey(measurableKey);
    if (!measurable) return [];
    const distribution = distributions.get(measurableKey);
    return [{ measurableKey, percentile: distribution ? percentile(distribution, measurement, measurable) : 0 }];
  });

/** Percentiles at a position nobody is listed at: all zero. */
export const zeroPercentiles = (measurements: readonly Measurement[]): Percentile[] =>
  measurements.map(({ measurableKey }) => ({ measurableKey, percentile: 0 }));

/** A listed player at a position, as far as finding comparable players goes. */
export interface ComparisonCandidate {
  id: PlayerId;
  measurements: readonly Measurement[];
}

/** What finding comparable players needs: the position's stats and every listed player's z-scores. */
export interface ComparisonPool {
  stats: PositionStatistics;
  candidates: Array<Candidate<PlayerId>>;
}

/** Candidates should be in a stable order (player key); it breaks ties between equally similar players. */
export const buildComparisonPool = (
  candidates: Iterable<ComparisonCandidate>,
  stats: PositionStatistics,
): ComparisonPool => ({
  stats,
  candidates: Array.from(candidates, ({ id, measurements }) => ({ value: id, z: zVector(measurements, stats) })),
});

/** The players most similar to `player` at a position, most similar first, with 0-99 scores. */
export const nearestPlayers = (
  player: ComparisonCandidate,
  pool: ComparisonPool,
  count = COMPARISON_COUNT,
): Array<{ id: PlayerId; score: number }> =>
  nearest(
    zVector(player.measurements, pool.stats),
    pool.candidates.filter((c) => c.value !== player.id),
    count,
  ).map(({ value, score }) => ({ id: value, score }));

/** Everything a player page shows for one position. */
export interface PlayerPositionView {
  percentiles: Percentile[];
  comparisons: Comparison[];
}
