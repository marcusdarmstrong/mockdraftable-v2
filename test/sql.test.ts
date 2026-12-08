// The SQL-owned rules (views in migrations/) and the Worker's queries
// (src/data/queries.ts), run against an in-memory SQLite database built from
// the real migrations.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { beforeAll, describe, expect, it } from 'vitest';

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
} from '../src/data/queries.ts';
import { allMeasurables, defaultSort } from '../src/domain/measurables.ts';
import { getPositionByKey, positions } from '../src/domain/positions.ts';
import type { SearchOptions } from '../src/domain/search.ts';

let db: DatabaseSync;
const all = (q: Query) => db.prepare(q.sql).all(...q.params);
const first = (q: Query) => db.prepare(q.sql).get(...q.params) ?? null;

// id, canonical name, first, last, draft, school id, status (1 pending, 2 novelty), old id
const players: Array<[number, string, string, string, number, number | null, number, number | null]> = [
  [1, 'andrew-luck', 'Andrew', 'Luck', 2012, 1, 0, 100],
  [2, 'donatella-luckett', 'Donatella', 'Luckett', 2015, null, 0, null],
  [3, 'marlon-lucky', 'Marlon', 'Lucky', 2009, null, 0, null],
  [4, 'keith-bulluck', 'Keith', 'Bulluck', 2000, null, 0, null],
  [5, 'jamarr-chase', "Ja'Marr", 'Chase', 2021, null, 0, null],
  [6, 'pending-quarterback', 'Pending', 'Quarterback', 2012, null, 1, null],
  [7, 'novelty-quarterback', 'Novelty', 'Quarterback', 1967, null, 2, null],
  [8, 'free-agent', 'Free', 'Agent', 2010, null, 0, null],
  [9, 'mystery-back', 'Mystery', 'Back', 2011, null, 0, null],
  [10, 'fullback-runner', 'Fullback', 'Runner', 2013, null, 0, null],
  [11, 'edge-rusher', 'Edge', 'Rusher', 2014, null, 0, null],
];
// player id, position key (in insertion order: it's the tiebreaker for primary position)
const eligibility: Array<[number, number]> = [
  // QB
  [1, 21],
  // WR
  [2, 223],
  // HB
  [3, 2212],
  // 3-4 OLB...
  [4, 61],
  // ...and one-gap DE
  [4, 42],
  [5, 223],
  [6, 21],
  [7, 21],
  // not a position, but its prefixes are
  [9, 2219],
  // FB...
  [10, 2211],
  // ...and RB
  [10, 221],
  // EDGE explicitly...
  [11, 5],
  // ...and DE
  [11, 42],
];
// id, player, measurable, value, source (1 = combine)
const measurements: Array<[number, number, number, number, number]> = [
  [1, 1, 8, 4.67, 1],
  // faster, at his pro day: best
  [2, 1, 8, 4.6, 2],
  [3, 1, 10, 36, 1],
  // tie: the earlier (combine) result wins
  [4, 1, 10, 36, 2],
  [5, 1, 10, 34, 1],
  [6, 2, 8, 4.5, 1],
  [7, 3, 8, 4.4, 1],
  [8, 9, 8, 4.55, 1],
  [9, 10, 8, 4.7, 1],
  // not a known measurable (legacy wonderlic)
  [10, 1, 15, 30, 1],
];

beforeAll(() => {
  db = new DatabaseSync(':memory:');
  for (const file of readdirSync('migrations')
    .filter((f) => f.endsWith('.sql'))
    .toSorted()) {
    db.exec(readFileSync(join('migrations', file), 'utf8'));
  }
  db.prepare("insert into t_school (id, name) values (1, 'Stanford')").run();
  const insertPlayer = db.prepare(
    'insert into t_player (id, canonical_name, first_name, last_name, draft_year, school_id, status, oldid) values (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  for (const p of players) insertPlayer.run(...p);
  const insertEligibility = db.prepare('insert into t_position_eligibility (player_id, position_id) values (?, ?)');
  for (const e of eligibility) insertEligibility.run(...e);
  const insertMeasurement = db.prepare(
    'insert into t_measurement (id, player_id, measurable_id, measurement, source) values (?, ?, ?, ?, ?)',
  );
  for (const m of measurements) insertMeasurement.run(...m);
});

const positionsOf = (playerId: number) =>
  db
    .prepare('select position_key from v_player_position where player_id = ? order by implied_order')
    .all(playerId)
    .map((r) => getPositionByKey(Number(r['position_key']))!.id);

describe('reference tables', () => {
  it('t_position mirrors src/domain/positions.ts', () => {
    expect(db.prepare('select key, abbreviation from t_position order by key').all()).toEqual(
      positions.map((p) => ({ key: p.key, abbreviation: p.abbreviation })).toSorted((a, b) => a.key - b.key),
    );
  });
  it('t_measurable mirrors src/domain/measurables.ts', () => {
    expect(db.prepare('select key, id, direction from t_measurable order by key').all()).toEqual(
      allMeasurables.map((m) => ({ key: m.key, id: m.id, direction: defaultSort(m.unit) })),
    );
  });
});

describe('v_player_position', () => {
  it('expands listings up the hierarchy, after ATH, most specific first', () => {
    expect(positionsOf(3)).toEqual(['ATH', 'HB', 'RB', 'BALL', 'SKILL']);
  });
  it('follows listings in order, so the first listing wins ties', () => {
    expect(positionsOf(10)).toEqual(['ATH', 'FB', 'RB', 'BALL', 'SKILL']);
  });
  it('adds EDGE for one-gap DEs and 3-4 OLBs, after everything else', () => {
    expect(positionsOf(4)).toEqual(['ATH', '34B', 'LB', 'DE', 'DL', 'EDGE']);
  });
  it('keeps an explicit EDGE listing in its own place', () => {
    expect(positionsOf(11)).toEqual(['ATH', 'EDGE', 'DE', 'DL']);
  });
  it('uses the known prefixes of an unknown position key', () => {
    expect(positionsOf(9)).toEqual(['ATH', 'RB', 'BALL', 'SKILL']);
  });
  it('puts players with no listings at ATH only', () => {
    expect(positionsOf(8)).toEqual(['ATH']);
  });
});

describe('v_roster', () => {
  it('excludes pending and novelty players', () => {
    const qbs = db.prepare('select player_id from v_roster where position_key = 21 order by player_id').all();
    expect(qbs.map((r) => r['player_id'])).toEqual([1]);
  });
});

describe('v_best_measurement', () => {
  const best = (player: number) =>
    db
      .prepare(
        'select measurable_id, measurement, source from v_best_measurement where player_id = ? order by measurable_id',
      )
      .all(player);
  it('takes the fastest time and the highest jump, earliest result winning ties', () => {
    expect(best(1)).toEqual([
      { measurable_id: 8, measurement: 4.6, source: 2 },
      { measurable_id: 10, measurement: 36, source: 1 },
    ]);
  });
});

describe('searchQuery', () => {
  const search = (positionKey: number, options: Partial<SearchOptions> = {}) =>
    parseSearchRows(
      all(searchQuery(positionKey, { beginYear: 1999, endYear: 2030, sort: 'DESC', page: 1, ...options })),
    );
  const names = (r: ReturnType<typeof search>) => r.rows.map((row) => row.player.name);

  it('finds players through the hierarchy', () => {
    expect(names(search(221))).toEqual(['Fullback Runner', 'Marlon Lucky', 'Mystery Back']);
  });
  it('sorts names A→Z for DESC and Z→A for ASC (historical quirk)', () => {
    expect(names(search(223))).toEqual(['Donatella Luckett', "Ja'Marr Chase"]);
    expect(names(search(223, { sort: 'ASC' }))).toEqual(["Ja'Marr Chase", 'Donatella Luckett']);
  });
  it('filters by draft class', () => {
    expect(names(search(221, { beginYear: 2010, endYear: 2012 }))).toEqual(['Mystery Back']);
  });
  it('sorts by a measurable with missing results last, and returns the best result', () => {
    const r = search(1, { measurable: '40yd', sort: 'ASC' });
    expect(names(r).slice(0, 5)).toEqual([
      'Marlon Lucky',
      'Donatella Luckett',
      'Mystery Back',
      'Andrew Luck',
      'Fullback Runner',
    ]);
    expect(r.rows[3]!.sortedBy).toEqual({ measurableKey: 8, measurement: 4.6, source: 2 });
    expect(r.rows.at(-1)!.sortedBy).toBeUndefined();
  });
  it('pages, reporting whether there is more', () => {
    // all listed players
    expect(search(1).rows).toHaveLength(9);
    expect(search(1).hasNextPage).toBe(false);
    expect(search(1, { page: 2 }).rows).toEqual([]);
  });
  it('joins the school', () => {
    expect(search(21).rows[0]!.player).toEqual({
      id: 'andrew-luck',
      key: 1,
      name: 'Andrew Luck',
      draft: 2012,
      school: 'Stanford',
    });
  });
});

describe('typeaheadQuery', () => {
  const find = (query: string, limit?: number) =>
    parseTypeaheadRows(all(typeaheadQuery(query, limit))).map((p) => p.name);

  it('ranks exact name parts, then prefixes, then substrings; newest first within a rank', () => {
    expect(find('luck')).toEqual(['Andrew Luck', 'Donatella Luckett', 'Marlon Lucky', 'Keith Bulluck']);
  });
  it('ignores case, spaces and punctuation', () => {
    expect(find('jamarr')).toEqual(["Ja'Marr Chase"]);
    expect(find("JA'MARR CH")).toEqual(["Ja'Marr Chase"]);
  });
  it('includes players of every status', () => {
    // Newest class first: the pending 2012 player, then the 1967 novelty one.
    expect(find('quarterback')).toEqual(['Pending Quarterback', 'Novelty Quarterback']);
  });
  it('limits results, and finds nothing for an empty query', () => {
    expect(find('luck', 2)).toHaveLength(2);
    expect(find(" '. ")).toEqual([]);
  });
});

describe('draftRangeQuery', () => {
  it('spans listed players only', () => {
    // The 1967 novelty player, the pending 2012 one and the unlisted free agent don't count.
    expect(parseDraftRangeRow(first(draftRangeQuery(1)))).toEqual({ first: 2000, last: 2021 });
  });
  it('is null when nobody is listed', () => {
    expect(parseDraftRangeRow(first(draftRangeQuery(999)))).toBeNull();
  });
});

describe('lookups', () => {
  it('resolves legacy numeric ids', () => {
    expect(parseLegacyIdRow(first(legacyIdQuery(100)))).toBe('andrew-luck');
    expect(parseLegacyIdRow(first(legacyIdQuery(999)))).toBeNull();
  });
  it('reads players from the source tables', () => {
    expect(parseUnpublishedPlayerRow(first(unpublishedPlayerQuery('free-agent')))?.name).toBe('Free Agent');
    expect(parseUnpublishedPlayerRow(first(unpublishedPlayerQuery('nobody')))).toBeNull();
  });
  it('lists a roster with best measurements, including players with none', () => {
    const roster = parseRosterRows(all(rosterMeasurementsQuery(221)));
    expect(roster.map((r) => [r.player.id, r.measurements.map((m) => m.measurement)])).toEqual([
      ['marlon-lucky', [4.4]],
      ['mystery-back', [4.55]],
      ['fullback-runner', [4.7]],
    ]);
  });
});
