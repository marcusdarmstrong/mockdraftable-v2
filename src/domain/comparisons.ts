import { allMeasurables } from './measurables.ts';
import type { Measurement, PositionStatistics } from './types.ts';

/**
 * A player's measurements as z-scores against a position's distribution, in
 * allMeasurables order. Missing measurements (and measurables with no spread at
 * the position) are imputed at the mean, i.e. z = 0.
 */
export const zVector = (measurements: readonly Measurement[], stats: PositionStatistics): Float64Array => {
  const z = new Float64Array(allMeasurables.length);
  for (const { measurableKey, measurement } of measurements) {
    const index = allMeasurables.findIndex((m) => m.key === measurableKey);
    const s = stats[measurableKey];
    if (index === -1 || !s || s.stddev === 0) continue;
    z[index] = (measurement - s.mean) / s.stddev;
  }
  return z;
};

export const squaredDistance = (a: Float64Array, b: Float64Array): number => {
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d += (a[i]! - b[i]!) ** 2;
  return d;
};

/** Maps a squared z-distance onto a 0-99 similarity score (one decimal place). */
export const similarityScore = (distance: number): number =>
  Math.round(10 * (Math.max(1, 100 * Math.min((1 / distance) ** (1 / 7), 1)) - 1)) / 10;

export interface Candidate<T> {
  value: T;
  z: Float64Array;
}

/**
 * The `k` candidates nearest to `base`, most similar first. Ties keep candidate
 * order. Linear scan with a bounded sorted buffer: O(n·k) worst case, which is
 * negligible for k = 10.
 */
export const nearest = <T>(
  base: Float64Array,
  candidates: Iterable<Candidate<T>>,
  k: number,
): Array<{ value: T; score: number }> => {
  const best: Array<{ value: T; distance: number }> = [];
  for (const { value, z } of candidates) {
    const distance = squaredDistance(base, z);
    if (best.length === k && distance >= best[k - 1]!.distance) continue;
    let i = best.length;
    while (i > 0 && best[i - 1]!.distance > distance) i -= 1;
    best.splice(i, 0, { value, distance });
    if (best.length > k) best.pop();
  }
  return best.map(({ value, distance }) => ({ value, score: similarityScore(distance) }));
};
