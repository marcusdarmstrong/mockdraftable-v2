// Precomputes what the site needs but SQL can't reasonably compute, and writes
// it out as KV bulk upload files: each player's primary position, their
// percentiles and comparable players at every position, and per-position
// statistics.
//
// Inputs come from the D1 views in migrations/ (eligibility, best measurements,
// roster membership): the same rules the Worker's search queries use, so the
// two can't disagree.
//
//   node scripts/materialize.ts [--local | --remote | --snapshot file.sql]
//
// Output: .materialized/{manifest.json, kv-NNN.json}, replacing the previous
// build's files. Publish with scripts/publish.ts.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';

import {
  kvKeys,
  type ComparisonsRecord,
  type KvKey,
  type MetaRecord,
  type PlayerRecord,
} from '../src/data/kv-schema.ts';
import { integer, optionalText, real, text } from '../src/data/rows.ts';
import { orderMeasurements } from '../src/domain/measurables.ts';
import {
  defaultPosition,
  getPositionById,
  getPositionByKey,
  positions,
  sortPositionIds,
} from '../src/domain/positions.ts';
import type { Percentile, Player, PlayerId, PlayerStatus, PositionId } from '../src/domain/types.ts';
import { toSummary } from '../src/domain/types.ts';
import {
  buildComparisonPool,
  buildDistributions,
  computePositionStatistics,
  nearestPlayers,
  percentilesAt,
} from '../src/domain/views.ts';
import { resolveTarget, targetOptions } from './lib/cli.ts';
import { openSnapshot } from './lib/snapshot.ts';

const { values } = parseArgs({
  options: {
    ...targetOptions,
    snapshot: { type: 'string' },
    out: { type: 'string', default: '.materialized' },
  },
});
const target = resolveTarget(
  values,
  'Usage: node scripts/materialize.ts [--local | --remote | --snapshot <file.sql|file.sqlite>] [--out dir]',
);

const timed = <T>(label: string, fn: () => T): T => {
  const start = performance.now();
  const result = fn();
  console.log(`  ${label}: ${Math.round(performance.now() - start)}ms`);
  return result;
};

const db = openSnapshot({ snapshot: values.snapshot, target });

const toStatus = (status: number): PlayerStatus => (status === 1 ? 'PENDING' : status === 2 ? 'NOVELTY' : 'OKAY');
const positionId = (key: number): PositionId => {
  const position = getPositionByKey(key);
  if (!position) throw new Error(`t_position has key ${key}, which src/domain/positions.ts doesn't define`);
  return position.id;
};

// Eligibility, best measurements and roster membership come from the SQL views
// in migrations/, the same ones the Worker queries for search.
console.log('Loading source data');
const { playerRows, eligibility, best, rosterRows } = timed('query', () => ({
  playerRows: db
    .prepare(
      `select p.id as player_key, p.canonical_name as player_id, p.first_name || ' ' || p.last_name as player_name,
              p.draft_year as draft, s.name as school, p.status as status
         from t_player p left join t_school s on p.school_id = s.id
        order by p.id`,
    )
    .all(),
  eligibility: Map.groupBy(
    db
      .prepare('select player_id, position_key from v_player_position order by player_id, implied_order')
      .all()
      .map((r) => ({ player: integer(r, 'player_id'), position: positionId(integer(r, 'position_key')) })),
    (r) => r.player,
  ),
  best: Map.groupBy(
    db
      .prepare('select player_id, measurable_id, measurement, source from v_best_measurement')
      .all()
      .map((r) => ({
        player: integer(r, 'player_id'),
        measurement: {
          measurableKey: integer(r, 'measurable_id'),
          measurement: real(r, 'measurement'),
          source: integer(r, 'source'),
        },
      })),
    (r) => r.player,
  ),
  rosterRows: db
    .prepare('select position_key, player_id from v_roster order by position_key, player_id')
    .all()
    .map((r) => ({ position: positionId(integer(r, 'position_key')), player: integer(r, 'player_id') })),
}));

console.log('Building players');
const players = timed('players', () =>
  playerRows.map((row): Player => {
    const key = integer(row, 'player_key');
    const school = optionalText(row, 'school');
    const all = (eligibility.get(key) ?? []).map((r) => r.position);
    const player: Player = {
      id: text(row, 'player_id'),
      key,
      name: text(row, 'player_name'),
      draft: integer(row, 'draft'),
      status: toStatus(integer(row, 'status')),
      positions: { primary: defaultPosition(all.map((id) => getPositionById(id)!)).id, all },
      measurements: orderMeasurements((best.get(key) ?? []).map((r) => r.measurement)),
    };
    // Left out of the JSON entirely when absent (or empty).
    if (school !== null && school !== '') player.school = school;
    return player;
  }),
);
const playersByKey = new Map(players.map((p) => [p.key, p]));
const playersById = new Map(players.map((p) => [p.id, p]));

console.log('Computing position distributions');
const rosters = timed('distributions', () => {
  const listed = Map.groupBy(rosterRows, (r) => r.position);
  return new Map(
    sortPositionIds([...listed.keys()]).map((pos) => {
      const roster = listed.get(pos)!.map((r) => playersByKey.get(r.player)!);
      const distributions = buildDistributions(roster);
      const stats = computePositionStatistics(distributions);
      return [pos, { distributions, stats, pool: buildComparisonPool(roster, stats) }];
    }),
  );
});

console.log('Computing percentiles for every player at every position');
// playerId → position → percentiles. Precomputed for all pairs (not just
// eligible ones) so the Worker never computes a percentile.
const percentiles = timed('percentiles', () => {
  const result = new Map<PlayerId, Partial<Record<PositionId, Percentile[]>>>();
  for (const player of players) {
    const byPosition: Partial<Record<PositionId, Percentile[]>> = {};
    for (const [pos, { distributions }] of rosters) byPosition[pos] = percentilesAt(player.measurements, distributions);
    result.set(player.id, byPosition);
  }
  return result;
});

console.log('Computing comparisons at eligible positions');
const playerRecords: PlayerRecord[] = timed('comparisons', () =>
  players.map((player) => {
    const comparisons: PlayerRecord['comparisons'] = {};
    for (const pos of player.positions.all) {
      const pool = rosters.get(pos)?.pool;
      if (!pool) continue;
      comparisons[pos] = nearestPlayers(player, pool).map(({ id, score }) => ({
        score,
        player: toSummary(playersById.get(id)!),
        percentiles: percentiles.get(id)![pos]!,
      }));
    }
    return { player, percentiles: percentiles.get(player.id)!, comparisons };
  }),
);

console.log('Computing comparisons at every other position');
// For viewing a player against a position they aren't listed at (a WR among
// slot receivers), so the Worker never scans a roster.
const otherComparisons = timed('other comparisons', () =>
  players.map((player): [PlayerId, ComparisonsRecord] => {
    const record: ComparisonsRecord = {};
    for (const [pos, { pool }] of rosters) {
      if (player.positions.all.includes(pos)) continue;
      record[pos] = nearestPlayers(player, pool).map(({ id, score }) => [id, score]);
    }
    return [player.id, record];
  }),
);

const meta: MetaRecord = {
  generatedAt: new Date().toISOString(),
  positions: sortPositionIds(positions.map((p) => p.id).filter((id) => rosters.has(id))),
  playerCount: players.length,
};

// --- Write KV bulk files ---------------------------------------------------

const entries: Array<{ key: string; value: string }> = [];
const put = <T>(key: KvKey<T>, value: NoInfer<T>) => entries.push({ key: key.name, value: JSON.stringify(value) });

put(kvKeys.meta(), meta);
for (const record of playerRecords) put(kvKeys.player(record.player.id), record);
for (const [id, record] of otherComparisons) put(kvKeys.comparisons(id), record);
for (const [pos, { stats }] of rosters) put(kvKeys.stats(pos), stats);

const KV_MAX_VALUE_BYTES = 25 * 1024 * 1024;
const MAX_ENTRIES_PER_FILE = 5_000;
const MAX_BYTES_PER_FILE = 50 * 1024 * 1024;

const outDir = values.out;
mkdirSync(outDir, { recursive: true });
// Only this build's files may be left for publish to read.
for (const file of readdirSync(outDir)) {
  if (file === 'manifest.json' || /^kv-\d+\.json$/u.test(file)) rmSync(join(outDir, file));
}

const files: string[] = [];
let chunk: typeof entries = [];
let chunkBytes = 0;
let totalBytes = 0;
let largest = { key: '', bytes: 0 };
const flush = () => {
  if (chunk.length === 0) return;
  const file = `kv-${String(files.length).padStart(3, '0')}.json`;
  writeFileSync(join(outDir, file), JSON.stringify(chunk));
  files.push(file);
  chunk = [];
  chunkBytes = 0;
};
for (const entry of entries) {
  const bytes = Buffer.byteLength(entry.value);
  if (bytes > KV_MAX_VALUE_BYTES) throw new Error(`${entry.key} is ${bytes} bytes, over the KV value limit`);
  if (bytes > largest.bytes) largest = { key: entry.key, bytes };
  if (chunk.length >= MAX_ENTRIES_PER_FILE || chunkBytes + bytes > MAX_BYTES_PER_FILE) flush();
  chunk.push(entry);
  chunkBytes += bytes;
  totalBytes += bytes;
}
flush();

writeFileSync(
  join(outDir, 'manifest.json'),
  JSON.stringify({ generatedAt: meta.generatedAt, keys: entries.length, bytes: totalBytes, files }, null, 2),
);

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)}MB`;
console.log(`
Materialized
  players:   ${players.length} (${players.filter((p) => p.status === 'OKAY').length} listed)
  positions: ${meta.positions.length} with rosters
  KV keys:   ${entries.length} in ${files.length} file(s), ${mb(totalBytes)} total
  largest:   ${largest.key} (${mb(largest.bytes)})
  output:    ${outDir}

Publish with: npm run data:publish -- ${target === 'remote' ? '--remote' : '--local'}`);
