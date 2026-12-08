// SQL the Worker runs against D1 at request time. Each builder returns SQL
// plus positional parameters, and each has a parser for its rows, so the exact
// same query runs in the Worker (D1) and in tests (node:sqlite). The domain
// rules these rely on (eligibility, best measurements, who's listed) live in
// the views defined in migrations/.

import { readOnly } from 'lifetimes';

import { getMeasurableById } from '../domain/measurables.ts';
import { SEARCH_PAGE_SIZE, type DraftRange, type SearchOptions } from '../domain/search.ts';
import type { Measurement, PlayerId, PlayerSummary, PositionKey } from '../domain/types.ts';
import { integer, optionalInteger, optionalReal, optionalText, real, text, type Row } from './rows.ts';

export interface Query {
  sql: string;
  params: Array<string | number | null>;
}

// Aliases are distinctive on purpose: inside an ORDER BY expression SQLite
// resolves a bare \`name\` to a table column (t_school.name) before an alias.
const PLAYER_COLUMNS = `
  p.id as player_key,
  p.canonical_name as player_id,
  p.first_name || ' ' || p.last_name as player_name,
  p.draft_year as draft,
  s.name as school`;

/** Source-table fields only; `primary` is joined from the player's KV record. */
const parsePlayerSummary = (row: Row): PlayerSummary => {
  const school = optionalText(row, 'school');
  return {
    id: text(row, 'player_id'),
    key: integer(row, 'player_key'),
    name: text(row, 'player_name'),
    draft: integer(row, 'draft'),
    // An empty school is no school.
    ...(school === null || school === '' ? {} : { school }),
  };
};

// --- Search ---------------------------------------------------------------------

export interface SearchRow {
  player: PlayerSummary;
  /** The player's best result for the sorted-by measurable, if any. */
  sortedBy?: Measurement;
}

/**
 * One page of players listed at a position within a draft-class range, plus
 * one extra row to tell whether another page exists. Sort semantics match the
 * original site: by name, DESC means A→Z (a historical quirk kept for URL
 * compatibility); by measurable, players without the result sort last, by
 * name. Ties fall back to player key.
 */
export const searchQuery = (positionKey: PositionKey, options: SearchOptions): Query => {
  const measurable = options.measurable === undefined ? undefined : getMeasurableById(options.measurable);
  const nameOrder = options.sort === 'DESC' ? 'asc' : 'desc';
  const valueOrder = options.sort === 'ASC' ? 'asc' : 'desc';
  const order = measurable
    ? `b.measurement is null, b.measurement ${valueOrder}, case when b.measurement is null then player_name end ${nameOrder}, p.id`
    : `player_name ${nameOrder}, p.id`;
  return {
    sql: `
      select ${PLAYER_COLUMNS}${measurable ? ', b.measurable_id, b.measurement, b.source' : ''}
      from v_roster r
      join t_player p on p.id = r.player_id
      left join t_school s on s.id = p.school_id
      ${measurable ? 'left join v_best_measurement b on b.player_id = p.id and b.measurable_id = ?' : ''}
      where r.position_key = ? and p.draft_year between ? and ?
      order by ${order}
      limit ? offset ?`,
    params: [
      ...(measurable ? [measurable.key] : []),
      positionKey,
      options.beginYear,
      options.endYear,
      SEARCH_PAGE_SIZE + 1,
      SEARCH_PAGE_SIZE * (options.page - 1),
    ],
  };
};

export const parseSearchRows = (rows: readonly Row[]): { rows: SearchRow[]; hasNextPage: boolean } => ({
  hasNextPage: rows.length > SEARCH_PAGE_SIZE,
  rows: rows.slice(0, SEARCH_PAGE_SIZE).map((row) => {
    const result: SearchRow = { player: parsePlayerSummary(row) };
    const measurement = 'measurement' in row ? optionalReal(row, 'measurement') : null;
    if (measurement !== null) {
      result.sortedBy = { measurableKey: integer(row, 'measurable_id'), measurement, source: integer(row, 'source') };
    }
    return result;
  }),
});

// --- Draft classes --------------------------------------------------------------

/**
 * The span of draft classes search covers: listed players only, so pending and
 * novelty entries don't stretch it. Everyone listed is on the ATH roster.
 */
export const draftRangeQuery = (athKey: PositionKey): Query => ({
  sql: `
    select min(p.draft_year) as first_draft, max(p.draft_year) as last_draft
    from v_roster r
    join t_player p on p.id = r.player_id
    where r.position_key = ?`,
  params: [athKey],
});

/** Null when nobody is listed. */
export const parseDraftRangeRow = (row: Row | null): DraftRange | null => {
  if (row === null) return null;
  const first = optionalInteger(row, 'first_draft');
  const last = optionalInteger(row, 'last_draft');
  return first === null || last === null ? null : { first, last };
};

// --- Typeahead ------------------------------------------------------------------

// Name matching ignores case, spaces and punctuation. D1 has no regex, so
// punctuation is a fixed list: everything that appears in names today, plus
// typographic quotes.
const PUNCTUATION = readOnly(["'", '’', '‘', '.', ',', '-', '"', '`', '(', ')']);
const stripPunctuation = (expr: string) =>
  PUNCTUATION.reduce((e, ch) => `replace(${e}, '${ch.replaceAll("'", "''")}', '')`, expr);
/** "Ja'Marr Chase" → "JAMARRCHASE" */
const searchKey = (expr: string) => `upper(replace(${stripPunctuation(expr)}, ' ', ''))`;
/** "Ja'Marr Chase" → " JAMARR CHASE " (each name part, space-delimited) */
const nameParts = (expr: string) => `' ' || upper(${stripPunctuation(expr)}) || ' '`;

const NAME = `p.first_name || ' ' || p.last_name`;

/**
 * Players whose name contains the query, ranked: a whole name part matching
 * exactly ("luck" → Andrew Luck), then a name part starting with it, then any
 * other match. Within a rank, newest draft class first. Includes players of
 * every status.
 */
export const typeaheadQuery = (query: string, limit = 5): Query => ({
  sql: `
    with q as (select ${searchKey('?')} as term)
    select ${PLAYER_COLUMNS},
      case
        when instr(${nameParts(NAME)}, ' ' || q.term || ' ') > 0 then 0
        when substr(${searchKey(NAME)}, 1, length(q.term)) = q.term
          or instr(${nameParts(NAME)}, ' ' || q.term) > 0 then 1
        else 2
      end as rank
    from t_player p
    cross join q
    left join t_school s on s.id = p.school_id
    where q.term <> '' and instr(${searchKey(NAME)}, q.term) > 0
    order by rank, draft desc, player_name, p.id
    limit ?`,
  params: [query, limit],
});

export const parseTypeaheadRows = (rows: readonly Row[]): PlayerSummary[] => rows.map((row) => parsePlayerSummary(row));

// --- Comparisons ----------------------------------------------------------------

export interface RosterPlayer {
  player: PlayerSummary;
  measurements: Measurement[];
}

/** Every listed player at a position with their best measurements, in player-key order. */
export const rosterMeasurementsQuery = (positionKey: PositionKey): Query => ({
  sql: `
    select ${PLAYER_COLUMNS}, b.measurable_id, b.measurement, b.source
    from v_roster r
    join t_player p on p.id = r.player_id
    left join t_school s on s.id = p.school_id
    left join v_best_measurement b on b.player_id = p.id
    where r.position_key = ?
    order by p.id, b.measurable_id`,
  params: [positionKey],
});

export const parseRosterRows = (rows: readonly Row[]): RosterPlayer[] => {
  const players = new Map<number, RosterPlayer>();
  for (const row of rows) {
    const key = integer(row, 'player_key');
    let entry = players.get(key);
    if (!entry) players.set(key, (entry = { player: parsePlayerSummary(row), measurements: [] }));
    const measurableKey = optionalInteger(row, 'measurable_id');
    if (measurableKey !== null) {
      entry.measurements.push({ measurableKey, measurement: real(row, 'measurement'), source: integer(row, 'source') });
    }
  }
  return [...players.values()];
};

// --- Lookups --------------------------------------------------------------------

/** Canonical id for a pre-2017 numeric player URL. */
export const legacyIdQuery = (oldId: number): Query => ({
  sql: 'select canonical_name as player_id from t_player where oldid = ? order by id limit 1',
  params: [oldId],
});

export const parseLegacyIdRow = (row: Row | null): PlayerId | null => (row ? text(row, 'player_id') : null);

/** A player straight from the source tables, for ones added since the last publish. */
export const unpublishedPlayerQuery = (id: PlayerId): Query => ({
  sql: `select ${PLAYER_COLUMNS} from t_player p left join t_school s on s.id = p.school_id where p.canonical_name = ?`,
  params: [id],
});

export const parseUnpublishedPlayerRow = (row: Row | null): PlayerSummary | null =>
  row ? parsePlayerSummary(row) : null;
