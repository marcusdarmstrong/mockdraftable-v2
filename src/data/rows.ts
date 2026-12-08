// Checked column readers for SQL result rows (D1 in the Worker, node:sqlite in
// scripts and tests). Reading through these instead of casting means schema
// drift (a renamed column, an unexpected NULL) fails loudly with a clear
// message rather than producing malformed data.

export type Row = Record<string, unknown>;

const read = (row: Row, column: string): unknown => {
  if (!(column in row)) throw new Error(`Query result has no column "${column}"`);
  return row[column] ?? null;
};

const mismatch = (column: string, expected: string, value: unknown) =>
  new Error(
    `Column "${column}": expected ${expected}, got ${value === null ? 'NULL' : typeof value} (${String(value)})`,
  );

export const text = (row: Row, column: string): string => {
  const value = read(row, column);
  if (typeof value !== 'string') throw mismatch(column, 'text', value);
  return value;
};

export const optionalText = (row: Row, column: string): string | null =>
  read(row, column) === null ? null : text(row, column);

export const integer = (row: Row, column: string): number => {
  const value = read(row, column);
  if (typeof value !== 'number' || !Number.isInteger(value)) throw mismatch(column, 'integer', value);
  return value;
};

export const optionalInteger = (row: Row, column: string): number | null =>
  read(row, column) === null ? null : integer(row, column);

export const real = (row: Row, column: string): number => {
  const value = read(row, column);
  if (typeof value !== 'number') throw mismatch(column, 'number', value);
  return value;
};

export const optionalReal = (row: Row, column: string): number | null =>
  read(row, column) === null ? null : real(row, column);
