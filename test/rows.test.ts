import { describe, expect, it } from 'vitest';

import { integer, optionalInteger, optionalText, real, text } from '../src/data/rows.ts';

describe('checked row readers', () => {
  const row = { name: 'Andrew Luck', draft: 2012, forty: 4.67, school: null };

  it('reads typed columns', () => {
    expect(text(row, 'name')).toBe('Andrew Luck');
    expect(integer(row, 'draft')).toBe(2012);
    expect(real(row, 'forty')).toBe(4.67);
    expect(optionalText(row, 'school')).toBeNull();
    expect(optionalInteger(row, 'school')).toBeNull();
  });

  it('fails loudly on schema drift', () => {
    expect(() => text(row, 'draft')).toThrow('Column "draft": expected text, got number (2012)');
    expect(() => integer(row, 'forty')).toThrow('expected integer');
    expect(() => text(row, 'school')).toThrow('expected text, got NULL');
    expect(() => text(row, 'missing')).toThrow('Query result has no column "missing"');
  });
});
