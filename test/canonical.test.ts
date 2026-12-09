import { describe, expect, it } from 'vitest';

import { canonicalRedirect } from '../src/framework/canonical.ts';

const location = (url: string) => canonicalRedirect(new URL(url))?.headers.get('location') ?? null;

describe('canonicalRedirect', () => {
  it('sends the bare domain to www, keeping path and query', () => {
    expect(location('https://mockdraftable.com/player/andrew-luck?position=QB')).toBe(
      'https://www.mockdraftable.com/player/andrew-luck?position=QB',
    );
  });
  it('upgrades plain HTTP', () => {
    expect(location('http://www.mockdraftable.com/search')).toBe('https://www.mockdraftable.com/search');
    expect(location('http://mockdraftable.com/')).toBe('https://www.mockdraftable.com/');
  });
  it('permanently', () => {
    expect(canonicalRedirect(new URL('http://mockdraftable.com/'))?.status).toBe(301);
  });
  it('leaves the public origin and other hosts alone', () => {
    expect(location('https://www.mockdraftable.com/player/andrew-luck')).toBeNull();
    expect(location('https://mockdraftable.marcusdarmstrong.workers.dev/')).toBeNull();
    expect(location('http://localhost:5173/')).toBeNull();
  });
});
