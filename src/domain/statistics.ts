import type { DistributionStatistics, Measurable } from './types.ts';

export const distributionStatistics = (values: ArrayLike<number>): DistributionStatistics => {
  const count = values.length;
  if (count === 0) return { count: 0, mean: 0, stddev: 0 };
  let sum = 0;
  for (let i = 0; i < count; i += 1) sum += values[i]!;
  const mean = sum / count;
  let deviations = 0;
  for (let i = 0; i < count; i += 1) deviations += (values[i]! - mean) ** 2;
  // Population standard deviation, matching the original implementation.
  return { count, mean, stddev: Math.sqrt(deviations / count) };
};

/** Number of values in `sorted` strictly less than `value`. */
const countBelow = (sorted: ArrayLike<number>, value: number): number => {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (sorted[mid]! < value) low = mid + 1;
    else high = mid;
  }
  return low;
};

/** Number of values in `sorted` less than or equal to `value`. */
const countAtOrBelow = (sorted: ArrayLike<number>, value: number): number => {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (sorted[mid]! <= value) low = mid + 1;
    else high = mid;
  }
  return low;
};

/**
 * Percentile (0-99) of `value` within an ascending-sorted distribution, using
 * the midpoint of any ties. Timed drills are inverted so faster is better.
 */
export const percentile = (sorted: ArrayLike<number>, value: number, measurable: Measurable): number => {
  const n = sorted.length;
  if (n === 0) return 0;
  const below = countBelow(sorted, value);
  const ties = countAtOrBelow(sorted, value) - below;
  const rank = below + ties / 2;
  return measurable.unit === 'SECONDS' ? Math.round((99 * (n - rank)) / n) : Math.round((99 * rank) / n);
};
