// Uploads a materialized build to KV, overwriting records in place, then
// deletes any record the build no longer produces (players removed since the
// last publish).
//
//   node scripts/publish.ts [--local | --remote] [--dir .materialized]
//
// Not atomic: each record reaches the edge on its own schedule, so pages can
// briefly mix records from before and after a publish (see src/data/kv-schema.ts).

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { kvKeys } from '../src/data/kv-schema.ts';
import { fail, KV_BINDING, resolveTarget, targetFlag, targetOptions, wrangler } from './lib/cli.ts';

const { values } = parseArgs({
  options: {
    ...targetOptions,
    dir: { type: 'string', default: '.materialized' },
  },
});
const target = resolveTarget(values, 'Usage: node scripts/publish.ts [--local | --remote] [--dir .materialized]');
const flag = targetFlag(target);
const dir = values.dir;

const isManifest = (value: unknown): value is { keys: number; files: string[] } =>
  typeof value === 'object' &&
  value !== null &&
  'keys' in value &&
  typeof value.keys === 'number' &&
  'files' in value &&
  Array.isArray(value.files) &&
  value.files.every((f) => typeof f === 'string');

const isNamed = (value: unknown, field: 'key' | 'name'): value is Array<Record<typeof field, string>> =>
  Array.isArray(value) &&
  value.every(
    (entry: unknown) => typeof entry === 'object' && entry !== null && typeof Reflect.get(entry, field) === 'string',
  );

const manifestPath = join(dir, 'manifest.json');
if (!existsSync(manifestPath)) fail(`No build in ${dir}. Run npm run data:build first.`);
const manifest: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (!isManifest(manifest)) fail(`${manifestPath} is malformed`);

const built = new Set<string>();
for (const file of manifest.files) {
  const entries: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  if (!isNamed(entries, 'key')) fail(`${join(dir, file)} is malformed`);
  for (const { key } of entries) built.add(key);
}
// Everything not in the build gets deleted, so refuse a build that's obviously incomplete.
if (built.size !== manifest.keys || !built.has(kvKeys.meta().name)) {
  fail(`${dir} doesn't match its manifest; rebuild with npm run data:build.`);
}

console.log(`Uploading ${built.size} records to ${target} KV...`);
for (const file of manifest.files) {
  wrangler(['kv', 'bulk', 'put', join(dir, file), '--binding', KV_BINDING, flag]);
}

const listing: unknown = JSON.parse(wrangler(['kv', 'key', 'list', '--binding', KV_BINDING, flag], { capture: true }));
if (!isNamed(listing, 'name')) fail('Unexpected output from wrangler kv key list');
const stale = listing.map((k) => k.name).filter((name) => !built.has(name));

if (stale.length > 0) {
  console.log(`Deleting ${stale.length} records the build no longer has...`);
  const tmp = mkdtempSync(join(tmpdir(), 'mockdraftable-publish-'));
  try {
    for (let i = 0; i < stale.length; i += 5_000) {
      const file = join(tmp, `delete-${i}.json`);
      writeFileSync(file, JSON.stringify(stale.slice(i, i + 5_000)));
      wrangler(['kv', 'bulk', 'delete', file, '--binding', KV_BINDING, flag, '--force']);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

console.log('Published. Every location has it within an hour.');
