const slugPart = (name: string) =>
  name
    .trim()
    .replaceAll(/\s+/gu, '-')
    .replaceAll(/[^0-9a-z-]/giu, '')
    .toLowerCase();

/** Canonical URL ids to try for a new player, in order of preference. */
export const canonicalNameCandidates = (firstName: string, lastName: string, draftYear: number): string[] => {
  const base = `${slugPart(firstName)}-${slugPart(lastName)}`;
  const withYear = `${base}-${draftYear}`;
  return [base, withYear, ...[2, 3, 4, 5].map((n) => `${withYear}-${n}`)];
};
