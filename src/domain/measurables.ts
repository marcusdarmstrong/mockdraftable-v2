import { readOnly } from 'lifetimes';

import type { Measurable, MeasurableId, MeasurableKey, Measurement, Sort, Unit } from './types.ts';
import { COMBINE_SOURCE } from './types.ts';

const define = (id: MeasurableId, key: MeasurableKey, name: string, unit: Unit): Measurable => ({
  id,
  key,
  name,
  unit,
});

export const allMeasurables: readonly Measurable[] = readOnly(() => [
  define('height', 1, 'Height', 'INCHES'),
  define('weight', 2, 'Weight', 'POUNDS'),
  define('wingspan', 3, 'Wingspan', 'INCHES'),
  define('arms', 4, 'Arm Length', 'INCHES'),
  define('hands', 5, 'Hand Size', 'INCHES'),
  define('10yd', 6, '10 Yard Split', 'SECONDS'),
  define('20yd', 7, '20 Yard Split', 'SECONDS'),
  define('40yd', 8, '40 Yard Dash', 'SECONDS'),
  define('bench', 9, 'Bench Press', 'REPS'),
  define('vertical', 10, 'Vertical Jump', 'INCHES'),
  define('broad', 11, 'Broad Jump', 'INCHES'),
  define('3cone', 12, '3-Cone Drill', 'SECONDS'),
  define('20ss', 13, '20 Yard Shuttle', 'SECONDS'),
  define('60ss', 14, '60 Yard Shuttle', 'SECONDS'),
]);

const byKey = readOnly(() => new Map(allMeasurables.map((x) => [x.key, x])));
const byId = readOnly(() => new Map(allMeasurables.map((x) => [x.id, x])));

export const getMeasurableByKey = (key: MeasurableKey): Measurable | undefined => byKey.get(key);
export const getMeasurableById = (id: MeasurableId): Measurable | undefined => byId.get(id);

/** Lower is better for timed drills, higher is better for everything else. */
export const defaultSort = (unit: Unit): Sort => (unit === 'SECONDS' ? 'ASC' : 'DESC');

/** Whether `a` is a better result than `b` for the given measurable. */
export const isBetter = (measurable: Measurable, a: number, b: number): boolean =>
  defaultSort(measurable.unit) === 'ASC' ? a < b : a > b;

/** Display order: by measurable key, except bench press goes last. */
export const orderMeasurements = <T extends { measurableKey: MeasurableKey }>(ms: T[]): T[] =>
  ms.toSorted((a, b) => {
    if (a.measurableKey === b.measurableKey) return 0;
    if (a.measurableKey === 9) return 1;
    if (b.measurableKey === 9) return -1;
    return a.measurableKey - b.measurableKey;
  });

const EIGHTHS = readOnly(['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞']);

/** Renders the fractional part of an inch measurement: eighths as glyphs, otherwise decimals. */
const fraction = (value: number): string => {
  const frac = Math.round((value - Math.floor(value)) * 1000) / 1000;
  if (frac === 0) return '';
  const eighths = frac * 8;
  if (Number.isInteger(eighths)) return EIGHTHS[eighths] ?? '';
  // ".3"
  return String(frac).slice(1);
};

export const formatMeasurement = (
  value: number,
  measurable: Measurable | undefined,
  options: { nonCombine?: boolean } = {},
): string => {
  let formatted = String(value);
  switch (measurable?.unit) {
    case 'INCHES':
      if (measurable.id === 'height') {
        formatted = `${Math.floor(value / 12)}' ${Math.floor(value % 12)}${fraction(value)}"`;
      } else {
        formatted = `${Math.floor(value)}${fraction(value)}"`;
      }
      break;
    case 'SECONDS':
      formatted = `${value}s`;
      break;
    case 'POUNDS':
      formatted = `${value} lbs`;
      break;
    case 'REPS':
      formatted = `${value} reps`;
      break;
    case undefined:
      // Unknown measurable: the bare number.
      break;
  }
  return options.nonCombine === true ? `${formatted}*` : formatted;
};

export const isNonCombine = (m: Measurement): boolean => m.source !== COMBINE_SOURCE;
