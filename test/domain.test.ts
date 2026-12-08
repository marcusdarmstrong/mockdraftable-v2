import { describe, expect, it } from 'vitest';

import { nearest, similarityScore } from '../src/domain/comparisons.ts';
import { formatMeasurement, getMeasurableById, orderMeasurements } from '../src/domain/measurables.ts';
import { ancestorsOf, childrenOf, defaultPosition, getPositionById, positions } from '../src/domain/positions.ts';
import { canonicalNameCandidates } from '../src/domain/slugs.ts';
import { percentile } from '../src/domain/statistics.ts';
import type { Measurement } from '../src/domain/types.ts';
import {
  buildComparisonPool,
  buildDistributions,
  computePositionStatistics,
  nearestPlayers,
  percentilesAt,
} from '../src/domain/views.ts';

const measurable = (id: string) => getMeasurableById(id)!;
const pos = (id: string) => getPositionById(id)!;

describe('formatMeasurement', () => {
  it('formats heights in feet and eighths', () => {
    expect(formatMeasurement(76, measurable('height'))).toBe(`6' 4"`);
    expect(formatMeasurement(73.625, measurable('height'))).toBe(`6' 1⅝"`);
  });
  it('formats other units', () => {
    expect(formatMeasurement(32.375, measurable('arms'))).toBe('32⅜"');
    expect(formatMeasurement(4.41, measurable('40yd'), { nonCombine: true })).toBe('4.41s*');
    expect(formatMeasurement(225, measurable('weight'))).toBe('225 lbs');
    expect(formatMeasurement(24, measurable('bench'))).toBe('24 reps');
  });
  it('renders non-eighth fractions without float noise', () => {
    // The original printed 9.3 % 1 as ".3000000000000007".
    expect(formatMeasurement(9.3, measurable('hands'))).toBe('9.3"');
  });
});

describe('orderMeasurements', () => {
  it('sorts by key with bench press last', () => {
    const ms = [9, 8, 1, 12].map((k) => ({ measurableKey: k, measurement: 1, source: 1 }));
    expect(orderMeasurements(ms).map((m) => m.measurableKey)).toEqual([1, 8, 12, 9]);
  });
});

// Which positions a player counts toward is the v_player_position view
// (test/sql.test.ts); these lists are in that view's implied_order.
const implied = (...ids: string[]) => ids.map((id) => pos(id));

describe('defaultPosition', () => {
  it('picks the most specific shared primary position', () => {
    expect(defaultPosition(implied('ATH', 'HB', 'RB', 'BALL', 'SKILL')).id).toBe('HB');
  });
  it('keeps the more specific position when one primary key prefixes another', () => {
    expect(defaultPosition(implied('ATH', 'FB', 'RB', 'BALL', 'SKILL')).id).toBe('FB');
  });
  it('defaults DL/LB hybrids to EDGE', () => {
    // The original compared `id.charAt === '6'` (a function to a string), so this never fired.
    expect(defaultPosition(implied('ATH', 'DE', 'DL', '34B', 'LB', 'EDGE')).id).toBe('EDGE');
  });
  it('resolves shared prefixes that are not positions', () => {
    // K (801) + P (802) share "80", which isn't a position; the original threw.
    expect(defaultPosition([pos('ATH'), pos('ST'), pos('K'), pos('P')]).id).toBe('ST');
  });
  it('falls back to the first non-ATH position', () => {
    expect(defaultPosition(implied('ATH', 'QB', 'SKILL', 'CB', 'DB')).id).toBe('QB');
  });
});

describe('position hierarchy', () => {
  it('walks the hierarchy', () => {
    expect(ancestorsOf(pos('X')).map((p) => p.id)).toEqual(['ATH', 'SKILL', 'BALL', 'WR', 'OR']);
    expect(childrenOf(pos('ATH')).map((p) => p.id)).toEqual(['SKILL', 'OL', 'DL', 'EDGE', 'LB', 'DB', 'ST']);
    // Special teams children have 3-digit keys under a 1-digit group.
    expect(childrenOf(pos('ST')).map((p) => p.id)).toContain('K');
    expect(childrenOf(pos('OT')).map((p) => p.id)).toEqual(['LT', 'SWT', 'RT']);
  });
  it('gives every position a unique id', () => {
    // Ids appear in URLs; Swing Tackle and Special Teams once both used 'ST'.
    const ids = positions.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('percentile', () => {
  const sorted = Float64Array.from([4.4, 4.5, 4.5, 4.6, 4.7]);
  it('averages ties', () => {
    expect(percentile(sorted, 4.5, measurable('vertical'))).toBe(Math.round((99 * 2) / 5));
  });
  it('inverts timed drills', () => {
    expect(percentile(sorted, 4.4, measurable('40yd'))).toBe(Math.round((99 * 4.5) / 5));
  });
  it('handles values not exactly representable in float32', () => {
    // The original stored distributions as Float32Array, so 4.41 never tied with itself.
    const xs = Float64Array.from([4.41, 4.41, 4.41, 4.41]);
    expect(percentile(xs, 4.41, measurable('40yd'))).toBe(50);
  });
  it('is 0 for an empty distribution', () => {
    expect(percentile(new Float64Array(), 5, measurable('40yd'))).toBe(0);
  });
});

describe('comparisons', () => {
  it('scores identical players 99', () => {
    expect(similarityScore(0)).toBe(99);
  });
  it('keeps the true top-k regardless of scan order', () => {
    // The original dropped the 11th candidate scanned, whatever its score.
    const z = (v: number) => Float64Array.from([v]);
    const far = (value: number) => ({ value, z: z(100 + value) });
    // The best candidate is the 11th scanned.
    const candidates = [...Array.from({ length: 10 }, (_, i) => far(i)), { value: 10, z: z(0) }, far(11)];
    expect(nearest(z(0), candidates, 10)[0]!.value).toBe(10);
  });
  it('finds the nearest players at a position, excluding the player', () => {
    const player = (id: string, forty: number, weight: number) => ({
      id,
      measurements: [
        { measurableKey: 2, measurement: weight, source: 1 },
        { measurableKey: 8, measurement: forty, source: 1 },
      ],
    });
    const roster = [player('a', 4.4, 190), player('b', 4.41, 191), player('c', 4.9, 230), player('d', 4.6, 200)];
    const stats = computePositionStatistics(buildDistributions(roster));
    const found = nearestPlayers(roster[0]!, buildComparisonPool(roster, stats));
    expect(found.map((n) => n.id)).toEqual(['b', 'd', 'c']);
    expect(found[0]!.score).toBeGreaterThan(found[2]!.score);
  });
});

describe('percentilesAt', () => {
  it('scores any player against a position, including ones not listed there', () => {
    const listed = [4.4, 4.5, 4.6, 4.7].map((forty) => ({
      measurements: [{ measurableKey: 8, measurement: forty, source: 1 }],
    }));
    const outsider: Measurement[] = [
      { measurableKey: 8, measurement: 4.45, source: 1 },
      // nobody at the position has a weight
      { measurableKey: 2, measurement: 300, source: 1 },
    ];
    expect(percentilesAt(outsider, buildDistributions(listed))).toEqual([
      { measurableKey: 8, percentile: Math.round((99 * 3) / 4) },
      { measurableKey: 2, percentile: 0 },
    ]);
  });
});

describe('canonicalNameCandidates', () => {
  it('slugifies and falls back to draft year suffixes', () => {
    expect(canonicalNameCandidates("Ja'Marr", 'Chase', 2021)).toEqual([
      'jamarr-chase',
      'jamarr-chase-2021',
      'jamarr-chase-2021-2',
      'jamarr-chase-2021-3',
      'jamarr-chase-2021-4',
      'jamarr-chase-2021-5',
    ]);
    expect(canonicalNameCandidates('Van', 'Der Berg', 2020)[0]).toBe('van-der-berg');
  });
});
