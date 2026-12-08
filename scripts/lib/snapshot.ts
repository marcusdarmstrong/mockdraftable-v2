// Offline scripts read the source-of-truth database through an in-memory
// SQLite snapshot: either a file you already have, or a fresh `wrangler d1
// export` of the local or remote D1 database. This keeps the scripts fast
// (no per-query network round trips) and strictly read-only.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { D1_BINDING, fail, targetFlag, wrangler, type Target } from './cli.ts';

export const openSnapshot = (options: { snapshot?: string | undefined; target: Target }): DatabaseSync => {
  if (options.snapshot?.endsWith('.sqlite') === true || options.snapshot?.endsWith('.db') === true) {
    return new DatabaseSync(options.snapshot, { readOnly: true });
  }

  let sqlPath = options.snapshot;
  let tempDir: string | undefined;
  if (sqlPath === undefined || sqlPath === '') {
    tempDir = mkdtempSync(join(tmpdir(), 'mockdraftable-'));
    sqlPath = join(tempDir, 'export.sql');
    console.log(`Exporting ${options.target} D1 database...`);
    wrangler(['d1', 'export', D1_BINDING, targetFlag(options.target), '--output', sqlPath]);
  }

  try {
    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync(sqlPath, 'utf8'));
    const tables = db.prepare("select name from sqlite_master where type = 'table' and name = 't_player'").all();
    if (tables.length === 0) fail(`Snapshot ${sqlPath} has no t_player table. Have migrations been applied?`);
    return db;
  } finally {
    if (tempDir !== undefined) rmSync(tempDir, { recursive: true, force: true });
  }
};
