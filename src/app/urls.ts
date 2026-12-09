import { ATH } from '../domain/positions.ts';
import type { SearchOptions } from '../domain/search.ts';
import type { PlayerId, PositionId } from '../domain/types.ts';

/** The site's one public origin. The bare domain and plain HTTP redirect here. */
export const SITE_URL = 'https://www.mockdraftable.com';

/** Player page URL; the position is omitted when it's the player's default. */
export const playerHref = (id: PlayerId, positionId?: PositionId, primary?: PositionId) =>
  positionId !== undefined && positionId !== primary
    ? `/player/${id}?position=${encodeURIComponent(positionId)}`
    : `/player/${id}`;

export const embedHref = (id: PlayerId, positionId: PositionId, page: string) =>
  `/embed/${id}?${new URLSearchParams({ position: positionId, page })}`;

export const positionsHref = (positionId: PositionId) =>
  positionId === ATH ? '/positions' : `/positions?position=${encodeURIComponent(positionId)}`;

export const searchHref = (positionId: PositionId, options: Partial<SearchOptions>) => {
  const params = new URLSearchParams({ position: positionId });
  if (options.beginYear !== undefined) params.set('beginYear', String(options.beginYear));
  if (options.endYear !== undefined) params.set('endYear', String(options.endYear));
  if (options.sort !== undefined) params.set('sort', options.sort);
  if (options.page !== undefined) params.set('page', String(options.page));
  if (options.measurable !== undefined) params.set('measurable', options.measurable);
  return `/search?${params}`;
};
