import type { MeasurableId, Sort } from './types.ts';

// Search itself runs in SQL (searchQuery in src/data/queries.ts).

export const SEARCH_PAGE_SIZE = 20;

/** The earliest and latest draft classes with listed players. */
export interface DraftRange {
  first: number;
  last: number;
}

export interface SearchOptions {
  beginYear: number;
  endYear: number;
  /** Absent (or cleared to undefined) to sort by name. */
  measurable?: MeasurableId | undefined;
  sort: Sort;
  page: number;
}
