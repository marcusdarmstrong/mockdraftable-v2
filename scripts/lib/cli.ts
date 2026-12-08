import { spawnSync } from 'node:child_process';

export type Target = 'local' | 'remote';

/** Binding names from wrangler.jsonc. */
export const D1_BINDING = 'DB';
export const KV_BINDING = 'DATA';

/** --help, shared by every script. Spread into parseArgs options. */
export const helpOption = {
  help: { type: 'boolean', short: 'h', default: false },
} as const;

/**
 * --local / --remote (and --help). Anything that touches Cloudflare defaults to
 * the local (miniflare) state; production requires an explicit --remote.
 */
export const targetOptions = {
  ...helpOption,
  local: { type: 'boolean', default: false },
  remote: { type: 'boolean', default: false },
} as const;

export const handleHelp = (values: { help: boolean }, usage: string) => {
  if (!values.help) return;
  console.log(usage);
  process.exit(0);
};

export const resolveTarget = (values: { help: boolean; local: boolean; remote: boolean }, usage: string): Target => {
  handleHelp(values, usage);
  if (values.local && values.remote) fail('Pass at most one of --local / --remote.');
  return values.remote ? 'remote' : 'local';
};

export function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

/** Runs wrangler from the project's node_modules, streaming output. Returns stdout when captured. */
export const wrangler = (args: string[], options: { capture?: boolean } = {}): string => {
  const result = spawnSync('npx', ['--no-install', 'wrangler', ...args], {
    stdio: options.capture === true ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    // a full key listing runs to several MB
    maxBuffer: 1024 * 1024 * 1024,
  });
  if (result.status !== 0) fail(`wrangler ${args.join(' ')} exited with ${result.status}`);
  // stdout is only a string when it was piped (spawnSync's types say it always is).
  return options.capture === true ? result.stdout : '';
};

export const targetFlag = (target: Target) => (target === 'remote' ? '--remote' : '--local');

export const sqlLiteral = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail(`Cannot write non-finite number ${value} to SQL`);
    return String(value);
  }
  return `'${value.replaceAll("'", "''")}'`;
};

/** Multi-row INSERTs, batched to stay well under D1's 100KB statement limit. */
export const insertStatements = (
  table: string,
  columns: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>,
  batchSize = 200,
): string[] => {
  const statements: string[] = [];
  for (let i = 0; i < rows.length; i += batchSize) {
    const values = rows
      .slice(i, i + batchSize)
      .map((row) => `(${row.map((value) => sqlLiteral(value)).join(', ')})`)
      .join(',\n  ');
    statements.push(`insert into ${table} (${columns.join(', ')}) values\n  ${values};`);
  }
  return statements;
};
