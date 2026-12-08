import 'server-only';
import { env } from 'cloudflare:workers';

import { kvKeys, type MetaRecord, type PlayerRecord, type StatsRecord } from '../data/kv-schema.ts';
import {
  draftRangeQuery,
  legacyIdQuery,
  parseDraftRangeRow,
  parseLegacyIdRow,
  parseRosterRows,
  parseSearchRows,
  parseTypeaheadRows,
  parseUnpublishedPlayerRow,
  rosterMeasurementsQuery,
  searchQuery,
  typeaheadQuery,
  unpublishedPlayerQuery,
  type Query,
} from '../data/queries.ts';
import { ATH, getPositionById } from '../domain/positions.ts';
import type { DraftRange, SearchOptions } from '../domain/search.ts';
import {
  toSummary,
  type Comparison,
  type Measurement,
  type Percentile,
  type PlayerId,
  type PlayerSummary,
  type PositionId,
} from '../domain/types.ts';
import { buildComparisonPool, nearestPlayers, zeroPercentiles, type PlayerPositionView } from '../domain/views.ts';
import { DataUnavailableError, readRecord } from './kv.ts';

// Reads come from two places: D1 for anything that's a query over the source
// tables (search, typeahead, lookups), and KV for what the materializer
// computed (player records with primary positions, percentiles and
// comparisons; position statistics).

const all = async (query: Query) =>
  (
    await env.DB.prepare(query.sql)
      .bind(...query.params)
      .all()
  ).results;
const first = (query: Query) =>
  env.DB.prepare(query.sql)
    .bind(...query.params)
    .first();

export const getMeta = async (): Promise<MetaRecord> => {
  const meta = await readRecord(kvKeys.meta());
  if (!meta) throw new DataUnavailableError();
  return meta;
};

/** Live from D1, like search itself, so a newly imported class is searchable at once. */
export const getDraftRange = async (): Promise<DraftRange | null> =>
  parseDraftRangeRow(await first(draftRangeQuery(getPositionById(ATH)!.key)));

export const getStats = (pos: PositionId): Promise<StatsRecord | null> => readRecord(kvKeys.stats(pos));

const getPlayerRecord = (id: PlayerId): Promise<PlayerRecord | null> => readRecord(kvKeys.player(id));

const getPlayerRecords = (ids: readonly PlayerId[]) => Promise.all(ids.map((id) => getPlayerRecord(id)));

/** Fills in what only the materializer knows (primary position) when the player has been published. */
const withPrimary = (player: PlayerSummary, record: PlayerRecord | null): PlayerSummary =>
  record ? { ...player, primary: record.player.positions.primary } : player;

export interface PlayerPage {
  record: PlayerRecord;
  /** True for players added since the last publish, who have no computed data yet. */
  unpublished: boolean;
}

export const getPlayer = async (id: PlayerId): Promise<PlayerPage | null> => {
  const record = await getPlayerRecord(id);
  if (record) return { record, unpublished: false };
  const player = parseUnpublishedPlayerRow(await first(unpublishedPlayerQuery(id)));
  if (!player) return null;
  return {
    unpublished: true,
    record: {
      player: { ...player, status: 'PENDING', positions: { primary: ATH, all: [ATH] }, measurements: [] },
      percentiles: {},
      comparisons: {},
    },
  };
};

export const resolveLegacyId = async (oldId: number): Promise<PlayerId | null> =>
  parseLegacyIdRow(await first(legacyIdQuery(oldId)));

/**
 * A player's percentiles and comparisons at a position. Both are precomputed
 * for the positions the player is listed at, and percentiles for every other
 * position too. Comparisons at any other position (say, a WR viewed against
 * slot receivers) are found on demand from that position's live roster.
 */
export const getPlayerView = async (record: PlayerRecord, pos: PositionId): Promise<PlayerPositionView> => {
  const percentiles = record.percentiles[pos] ?? zeroPercentiles(record.player.measurements);
  const precomputed = record.comparisons[pos];
  const position = getPositionById(pos);
  if (precomputed || !position) return { percentiles, comparisons: precomputed ?? [] };

  const [rows, stats] = await Promise.all([all(rosterMeasurementsQuery(position.key)), getStats(pos)]);
  const roster = parseRosterRows(rows);
  if (!stats || roster.length === 0) return { percentiles, comparisons: [] };
  const pool = buildComparisonPool(
    roster.map(({ player, measurements }) => ({ id: player.id, measurements })),
    stats,
  );
  const nearest = nearestPlayers(record.player, pool);
  const records = await getPlayerRecords(nearest.map((n) => n.id));
  const listed = new Map(roster.map(({ player }) => [player.id, player]));
  const comparisons = nearest.map(({ id, score }, i): Comparison => {
    const comparable = records[i];
    return comparable
      ? { score, player: toSummary(comparable.player), percentiles: comparable.percentiles[pos] ?? [] }
      : { score, player: listed.get(id)!, percentiles: [] };
  });
  return { percentiles, comparisons };
};

export interface SearchResult {
  player: PlayerSummary;
  /** Percentiles at the searched position, once the player has been published. */
  percentiles?: Percentile[] | undefined;
  /** The player's best result for the sorted-by measurable. */
  sortedBy?: Measurement | undefined;
}

export const searchPlayers = async (
  pos: PositionId,
  options: SearchOptions,
): Promise<{ results: SearchResult[]; hasNextPage: boolean } | null> => {
  const position = getPositionById(pos);
  if (!position) return null;
  const { rows, hasNextPage } = parseSearchRows(await all(searchQuery(position.key, options)));
  const records = await getPlayerRecords(rows.map((r) => r.player.id));
  return {
    hasNextPage,
    results: rows.map(({ player, sortedBy }, i) => {
      const record = records[i] ?? null;
      return { player: withPrimary(player, record), percentiles: record?.percentiles[pos], sortedBy };
    }),
  };
};

export const typeahead = async (query: string): Promise<PlayerSummary[]> => {
  const players = parseTypeaheadRows(await all(typeaheadQuery(query)));
  const records = await getPlayerRecords(players.map((p) => p.id));
  return players.map((player, i) => withPrimary(player, records[i] ?? null));
};
