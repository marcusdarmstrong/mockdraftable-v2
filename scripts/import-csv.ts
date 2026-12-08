// Imports combine / pro day results from a CSV into D1.
//
//   node scripts/import-csv.ts --year 2026 --source 1 results.csv [--position QB] [--local|--remote] [--commit]
//
// Dry run by default: plans the import against a snapshot of the target
// database, prints what would change, and writes the SQL to .data/. With
// --commit, applies that SQL via `wrangler d1 execute`. Afterwards, rebuild and
// publish the site data (npm run data:build / data:publish).
//
// Columns (case-insensitive; common sheet headers like "NAME:", "Hand Size",
// "40 Yard Dash" are recognized too):
//   name | first,last   school   position   height weight wingspan arm hand
//   split dash bench vert broad cone shuttle
// NFL-style encodings: height 6015 = 6'1 5/8"; arm/hand/wingspan 3148 = 31 4/8";
// broad 10'08 = 128".

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';

import { integer, text } from '../src/data/rows.ts';
import { getMeasurableByKey } from '../src/domain/measurables.ts';
import { getPositionById } from '../src/domain/positions.ts';
import { canonicalNameCandidates } from '../src/domain/slugs.ts';
import { D1_BINDING, fail, resolveTarget, sqlLiteral as q, targetFlag, targetOptions, wrangler } from './lib/cli.ts';
import { openSnapshot } from './lib/snapshot.ts';

const usage = `Usage: node scripts/import-csv.ts --year <draft year> --source <1|2|3> <file.csv>
       [--position <default position>] [--snapshot file.sql] [--local|--remote] [--commit]
Sources: 1 = NFL combine, 2 = pro day, 3 = other weigh-in`;

const { values, positionals } = parseArgs({
  options: {
    ...targetOptions,
    year: { type: 'string' },
    source: { type: 'string' },
    position: { type: 'string' },
    snapshot: { type: 'string' },
    commit: { type: 'boolean', default: false },
  },
  allowPositionals: true,
});
const target = resolveTarget(values, usage);

const draftYear = Number(values.year);
const source = Number(values.source);
const csvPath = positionals[0] ?? fail(`Missing CSV path.\n${usage}`);
if (!Number.isInteger(draftYear) || draftYear < 1999 || draftYear > 2100) fail(`Invalid --year ${values.year}`);
if (![1, 2, 3].includes(source)) fail(`Invalid --source ${values.source}`);

// --- CSV ---------------------------------------------------------------------

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF. */
const parseCsv = (input: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < input.length; i += 1) {
    const c = input[i]!;
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      endField();
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i += 1;
      endRow();
    } else {
      field += c;
    }
  }
  if (field || row.length > 0) endRow();
  return rows.filter((r) => r.some((cell) => cell.trim()));
};

/** Canonical column → accepted header spellings (compared lowercase, alphanumerics only). */
const COLUMN_HEADERS: Record<string, string[]> = {
  name: ['name', 'player'],
  first: ['first', 'firstname'],
  last: ['last', 'lastname'],
  school: ['school', 'college'],
  position: ['position', 'pos'],
  height: ['height', 'ht'],
  weight: ['weight', 'wt'],
  wingspan: ['wingspan'],
  arm: ['arm', 'arms', 'armlength'],
  hand: ['hand', 'hands', 'handsize'],
  split: ['split', '10yd', '10yardsplit'],
  dash: ['dash', '40', '40yd', '40yarddash'],
  bench: ['bench', 'benchpress'],
  vert: ['vert', 'vertical', 'verticaljump'],
  broad: ['broad', 'broadjump'],
  cone: ['cone', '3cone', 'threecone'],
  shuttle: ['shuttle', 'shortshuttle', '20yardshuttle'],
};
const HEADER_ALIASES = new Map(
  Object.entries(COLUMN_HEADERS).flatMap(([column, headers]) => headers.map((h) => [h, column] as const)),
);
const normalizeHeader = (h: string) => HEADER_ALIASES.get(h.toLowerCase().replaceAll(/[^a-z0-9]/gu, ''));

// CSV position labels → position keys (from the original importer).
const POSITION_KEYS: Record<string, number> = {
  QB: 21,
  RB: 2212,
  FB: 2211,
  WR: 223,
  TE: 224,
  OG: 321,
  OL: 3,
  C: 322,
  OT: 31,
  G: 321,
  T: 31,
  DT: 411,
  IDL: 41,
  EDGE: 5,
  DL: 4,
  DE: 42,
  NT: 4111,
  LB: 6,
  OLB: 622,
  ILB: 621,
  MLB: 621,
  CB: 72,
  DB: 7,
  S: 71,
  FS: 712,
  SS: 711,
  SAF: 71,
  K: 801,
  P: 802,
  KR: 810,
  LS: 803,
};
const positionKey = (label: string) => POSITION_KEYS[label.toUpperCase()] ?? getPositionById(label.toUpperCase())?.key;

/** A CSV cell's value, with empty cells treated as missing. */
const present = (cell: string | undefined) => (cell === '' ? undefined : cell);

const num = (raw: string | undefined) => {
  const cleaned = present(raw?.replaceAll(/['"\s]/gu, ''));
  if (cleaned === undefined) return;
  const n = Number(cleaned);
  return Number.isFinite(n) && n !== 0 ? n : undefined;
};
/** 6015 → 6'1 5/8" → 73.625 */
const feetInchesEighths = (n: number) => Math.floor(n / 1000) * 12 + ((n - (n % 10)) % 1000) / 10 + (n % 10) / 8;
/** 3148 → 31 4/8" → 31.5 (last digit is padding) */
const inchesEighths = (n: number) => Math.floor(n / 100) + (Math.floor(n / 10) % 10) / 8;
/** 10'08 → 1008 → 128 */
const feetInches = (n: number) => Math.floor(n / 100) * 12 + (n % 100);

const MEASURABLE_COLUMNS: Array<[column: string, measurableKey: number, convert: (n: number) => number]> = [
  ['height', 1, feetInchesEighths],
  ['weight', 2, (n) => n],
  ['wingspan', 3, inchesEighths],
  ['arm', 4, inchesEighths],
  ['hand', 5, inchesEighths],
  ['split', 6, (n) => n],
  ['dash', 8, (n) => n],
  ['bench', 9, (n) => n],
  ['vert', 10, (n) => n],
  ['broad', 11, feetInches],
  ['cone', 12, (n) => n],
  ['shuttle', 13, (n) => n],
];

const SCHOOL_ALIASES: Record<string, string> = { 'Miami (FL)': 'Miami', 'Brigham Young': 'BYU' };

interface CsvPlayer {
  firstName: string;
  lastName: string;
  school: string;
  positionLabel: string;
  positionKey: number;
  measurements: Array<{ measurableKey: number; measurement: number }>;
}

const [header, ...body] = parseCsv(readFileSync(csvPath, 'utf8'));
const columns = header!.map((h) => normalizeHeader(h));
const players: CsvPlayer[] = body.map((cells, i) => {
  const row: Record<string, string> = {};
  columns.forEach((col, j) => {
    if (col !== undefined) row[col] = (cells[j] ?? '').trim();
  });
  const [first, ...rest] = (row['name'] ?? '').split(/\s+/u);
  const firstName = present(row['first']) ?? first ?? '';
  const lastName = present(row['last']) ?? rest.join(' ');
  const positionLabel = present(row['position']) ?? present(values.position) ?? '';
  const key = positionKey(positionLabel);
  if (!firstName || !lastName) fail(`Row ${i + 2}: missing name`);
  if (key === undefined)
    fail(`Row ${i + 2} (${firstName} ${lastName}): unknown position "${positionLabel}"; pass --position?`);
  const school = (row['school'] ?? '').trim();
  return {
    firstName,
    lastName,
    school: SCHOOL_ALIASES[school] ?? school,
    positionLabel,
    positionKey: key,
    measurements: MEASURABLE_COLUMNS.flatMap(([column, measurableKey, convert]) => {
      const n = num(row[column]);
      return n === undefined ? [] : [{ measurableKey, measurement: convert(n) }];
    }),
  };
});

// --- Plan against the current database ----------------------------------------

const db = openSnapshot({ snapshot: values.snapshot, target });
const schoolIds = new Map(
  db
    .prepare('select id, name from t_school')
    .all()
    .map((r) => [text(r, 'name'), integer(r, 'id')]),
);
const takenNames = new Set(
  db
    .prepare('select canonical_name from t_player')
    .all()
    .map((r) => text(r, 'canonical_name')),
);
const findPlayer = db.prepare(
  `select canonical_name from t_player
    where upper(first_name) = upper(?) and upper(last_name) = upper(?) and draft_year = ? and school_id is ?`,
);
const hasEligibility = db.prepare(
  `select 1 from t_position_eligibility e join t_player p on p.id = e.player_id
    where p.canonical_name = ? and e.position_id = ?`,
);
const hasMeasurement = db.prepare(
  `select 1 from t_measurement m join t_player p on p.id = m.player_id
    where p.canonical_name = ? and m.measurable_id = ? and m.source = ?`,
);

const sql: string[] = [`-- ${basename(csvPath)}: draft ${draftYear}, source ${source}`];
const newSchools = new Set<string>();
const counts = { newPlayers: 0, existingPlayers: 0, eligibility: 0, measurements: 0, skippedMeasurements: 0 };
const schoolIdExpr = (name: string) =>
  name ? `(select id from t_school where name = ${q(name)} order by id limit 1)` : 'null';

for (const p of players) {
  if (p.school && !schoolIds.has(p.school) && !newSchools.has(p.school)) {
    newSchools.add(p.school);
    sql.push(`insert into t_school (name) values (${q(p.school)});`);
  }

  // -1: new school, can't match existing players
  const schoolId = p.school ? (schoolIds.get(p.school) ?? -1) : null;
  const existingRow = findPlayer.get(p.firstName, p.lastName, draftYear, schoolId);
  const existing = existingRow ? text(existingRow, 'canonical_name') : undefined;
  let canonicalName: string;
  if (existing === undefined) {
    canonicalName =
      canonicalNameCandidates(p.firstName, p.lastName, draftYear).find((c) => !takenNames.has(c)) ??
      fail(`No free canonical name for ${p.firstName} ${p.lastName}`);
    takenNames.add(canonicalName);
    counts.newPlayers += 1;
    sql.push(
      `insert into t_player (status, first_name, last_name, draft_year, canonical_name, school_id) values (0, ${q(p.firstName)}, ${q(p.lastName)}, ${draftYear}, ${q(canonicalName)}, ${schoolIdExpr(p.school)});`,
    );
  } else {
    canonicalName = existing;
    counts.existingPlayers += 1;
  }
  const playerId = `(select id from t_player where canonical_name = ${q(canonicalName)})`;

  if (existing === undefined || !hasEligibility.get(canonicalName, p.positionKey)) {
    counts.eligibility += 1;
    sql.push(
      `insert into t_position_eligibility (player_id, position_id, status) values (${playerId}, ${p.positionKey}, 0);`,
    );
  }

  const lines: string[] = [];
  for (const m of p.measurements) {
    const name = getMeasurableByKey(m.measurableKey)!.name;
    if (existing !== undefined && hasMeasurement.get(canonicalName, m.measurableKey, source)) {
      counts.skippedMeasurements += 1;
      lines.push(`  skip ${name}: ${m.measurement} (already recorded)`);
      continue;
    }
    counts.measurements += 1;
    lines.push(`  ${name}: ${m.measurement}${source === 1 ? '' : '*'}`);
    sql.push(
      `insert into t_measurement (status, player_id, measurable_id, measurement, source) values (0, ${playerId}, ${m.measurableKey}, ${m.measurement}, ${source});`,
    );
  }
  console.log(
    `${existing === undefined ? 'add   ' : 'update'} ${p.firstName} ${p.lastName} (${canonicalName}), ${p.positionLabel}, ${p.school === '' ? 'no school' : p.school}\n${lines.join('\n')}`,
  );
}

mkdirSync('.data', { recursive: true });
const outFile = join('.data', `import-${draftYear}-${basename(csvPath, '.csv').replaceAll(/[^\w-]+/gu, '_')}.sql`);
writeFileSync(outFile, `${sql.join('\n')}\n`);

console.log(`
${players.length} rows: ${counts.newPlayers} new players, ${counts.existingPlayers} existing, ${newSchools.size} new schools
${counts.eligibility} position eligibilities, ${counts.measurements} measurements (${counts.skippedMeasurements} already recorded)
SQL written to ${outFile}`);

if (values.commit) {
  console.log(`Applying to ${target} D1...`);
  wrangler(['d1', 'execute', D1_BINDING, targetFlag(target), '--file', outFile]);
  console.log(
    `Done. Now run: npm run data:build -- ${targetFlag(target)} && npm run data:publish -- ${targetFlag(target)}`,
  );
} else {
  console.log(`Dry run. Re-run with --commit to apply to ${target} D1.`);
}
