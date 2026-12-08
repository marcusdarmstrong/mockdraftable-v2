// Core domain types shared by the Worker and the offline materializer.
// This module (and everything in src/domain) must stay free of runtime
// dependencies so it can run unmodified under Node (type stripping) and workerd.

/** Canonical URL slug, e.g. "andrew-luck". */
export type PlayerId = string;
/** t_player.id */
export type PlayerKey = number;
/** E.g. "QB". */
export type PositionId = string;
/** Hierarchical key, e.g. 2212 (HB) is under 221 (RB). */
export type PositionKey = number;
/** URL-facing id, e.g. "40yd". */
export type MeasurableId = string;
/** t_measurement.measurable_id */
export type MeasurableKey = number;
export type SchoolKey = number;

export type Sort = 'ASC' | 'DESC';
export type Unit = 'SECONDS' | 'INCHES' | 'REPS' | 'POUNDS';
export type PlayerStatus = 'OKAY' | 'PENDING' | 'NOVELTY';
export type PositionType = 'GROUP' | 'PRIMARY' | 'ROLE';

/** t_measurement.source: 1 = NFL combine, 2 = pro day, 3 = other weigh-in, ... */
export type MeasurementSource = number;
export const COMBINE_SOURCE: MeasurementSource = 1;

export interface Measurement {
  measurableKey: MeasurableKey;
  measurement: number;
  source: MeasurementSource;
}

export interface PlayerPositions {
  primary: PositionId;
  all: PositionId[];
}

export interface Player {
  id: PlayerId;
  key: PlayerKey;
  name: string;
  draft: number;
  school?: string;
  status: PlayerStatus;
  positions: PlayerPositions;
  /** Best measurement per measurable, ordered for display (see orderMeasurements). */
  measurements: Measurement[];
}

/** The subset of a player needed to render them in a list. */
export interface PlayerSummary {
  id: PlayerId;
  key: PlayerKey;
  name: string;
  draft: number;
  school?: string;
  /** Computed by the materializer; absent for players added since the last publish. */
  primary?: PositionId;
}

export interface Position {
  id: PositionId;
  key: PositionKey;
  abbreviation: string;
  name: string;
  plural: string;
  type: PositionType;
  /** Any CSS color. */
  color: string;
}

export interface Measurable {
  id: MeasurableId;
  key: MeasurableKey;
  name: string;
  unit: Unit;
}

export interface Percentile {
  measurableKey: MeasurableKey;
  percentile: number;
}

export interface DistributionStatistics {
  count: number;
  mean: number;
  stddev: number;
}

export type PositionStatistics = Partial<Record<MeasurableKey, DistributionStatistics>>;

export interface Comparison {
  /** 0-99 similarity score. */
  score: number;
  player: PlayerSummary;
  /** The comparable player's percentiles at the position being compared. */
  percentiles: Percentile[];
}

export const toSummary = (p: Player): PlayerSummary => ({
  id: p.id,
  key: p.key,
  name: p.name,
  draft: p.draft,
  ...(p.school === undefined ? {} : { school: p.school }),
  primary: p.positions.primary,
});
