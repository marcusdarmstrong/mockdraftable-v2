import type { ReactNode } from 'react';

import type { MetaRecord } from '../data/kv-schema.ts';
import { getMeasurableById } from '../domain/measurables.ts';
import { ATH, getPositionById } from '../domain/positions.ts';
import type { DraftRange, SearchOptions } from '../domain/search.ts';
import type { PositionId } from '../domain/types.ts';
import {
  getDraftRange,
  getMeta,
  getPlayer,
  getPlayerView,
  getStats,
  resolveLegacyId,
  searchPlayers,
} from '../server/data.ts';
import { EmbedPage, type EmbedTab } from './pages/EmbedPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { MessagePage } from './pages/MessagePage.tsx';
import { PlayerPage } from './pages/PlayerPage.tsx';
import { PositionsPage } from './pages/PositionsPage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { playerHref } from './urls.ts';

export type PageName = 'home' | 'search' | 'positions' | 'player' | 'embed' | 'message';

export interface PageRoute {
  kind: 'page';
  name: PageName;
  status: number;
  layout: 'site' | 'embed';
  title: string;
  canonical?: string;
  meta: MetaRecord;
  /** For the copyright line; read once per request rather than during render. */
  year: number;
  content: ReactNode;
}

export interface RedirectRoute {
  kind: 'redirect';
  status: 301 | 302;
  location: string;
}

export type Route = PageRoute | RedirectRoute;

const redirect = (location: string, status: 301 | 302 = 301): RedirectRoute => ({ kind: 'redirect', status, location });

/** A position from a query param, if it's one with listed players. */
const validPosition = (meta: MetaRecord, id: string | null): PositionId | undefined =>
  id !== null && meta.positions.includes(id) ? id : undefined;

const intParam = (params: URLSearchParams, name: string) => {
  const value = Number(params.get(name));
  return Number.isInteger(value) && value > 0 ? value : undefined;
};

export const parseSearchOptions = (draftRange: DraftRange, params: URLSearchParams): SearchOptions => {
  const measurable = params.get('measurable');
  return {
    beginYear: intParam(params, 'beginYear') ?? draftRange.first,
    endYear: intParam(params, 'endYear') ?? draftRange.last,
    sort: params.get('sort') === 'ASC' ? 'ASC' : 'DESC',
    page: intParam(params, 'page') ?? 1,
    ...(measurable !== null && getMeasurableById(measurable) !== undefined ? { measurable } : {}),
  };
};

export async function resolveRoute(url: URL): Promise<Route> {
  const { pathname, searchParams } = url;

  // Legacy (pre-2017) URLs.
  if (pathname.startsWith('/players/') || pathname === '/players') return redirect('/search');
  const legacyEmbed = /^\/player_embed\/(\d+)/u.exec(pathname);
  if (legacyEmbed) {
    const id = await resolveLegacyId(Number(legacyEmbed[1]));
    if (id !== null) return redirect(`/embed/${id}`);
  }
  const legacyPlayer = /^\/player\/(\d+)\/?$/u.exec(pathname);
  if (legacyPlayer) {
    const id = await resolveLegacyId(Number(legacyPlayer[1]));
    if (id !== null) return redirect(playerHref(id));
  }
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return redirect(pathname.slice(0, -1) + url.search);
  }

  const meta = await getMeta();
  const year = new Date().getUTCFullYear();
  const page = (
    route: Omit<PageRoute, 'kind' | 'meta' | 'year' | 'status' | 'layout'> & Partial<PageRoute>,
  ): PageRoute => ({
    kind: 'page',
    status: 200,
    layout: 'site',
    meta,
    year,
    ...route,
  });
  const notFound = () =>
    page({
      name: 'message',
      status: 404,
      title: 'Page not found - MockDraftable',
      content: <MessagePage message="Page not found." />,
    });

  if (pathname === '/') {
    return page({ name: 'home', title: 'MockDraftable', canonical: '/', content: <HomePage /> });
  }

  if (pathname === '/search') {
    const positionId = searchParams.has('position') ? validPosition(meta, searchParams.get('position')) : ATH;
    if (positionId === undefined) return notFound();
    const draftRange = await getDraftRange();
    if (draftRange === null) return notFound();
    const options = parseSearchOptions(draftRange, searchParams);
    const results = await searchPlayers(positionId, options);
    if (!results) return notFound();
    return page({
      name: 'search',
      title: 'Advanced Search - MockDraftable',
      content: (
        <SearchPage meta={meta} draftRange={draftRange} positionId={positionId} options={options} results={results} />
      ),
    });
  }

  if (pathname === '/positions') {
    const positionId = searchParams.has('position') ? validPosition(meta, searchParams.get('position')) : ATH;
    const position = positionId === undefined ? undefined : getPositionById(positionId);
    const stats = positionId === undefined ? null : await getStats(positionId);
    if (position === undefined || stats === null) return notFound();
    return page({
      name: 'positions',
      title: `${position.plural} - MockDraftable`,
      content: <PositionsPage meta={meta} position={position} stats={stats} />,
    });
  }

  const [, kind, id] = /^\/(player|embed)\/([a-z0-9-]+)$/u.exec(pathname) ?? [];
  if (kind !== undefined && id !== undefined) {
    const found = await getPlayer(id);
    if (!found) return notFound();
    const { record, unpublished } = found;
    const requested = searchParams.get('position');
    const positionId =
      requested !== null && (meta.positions.includes(requested) || record.player.positions.all.includes(requested))
        ? requested
        : record.player.positions.primary;
    const position = getPositionById(positionId) ?? getPositionById(ATH)!;
    const view = await getPlayerView(record, position.id);
    const title = `${record.player.name} - MockDraftable`;
    const canonical = playerHref(id, position.id, record.player.positions.primary);

    if (kind === 'embed') {
      const tabParam = searchParams.get('page');
      const tab: EmbedTab = tabParam === 'MEASURABLES' || tabParam === 'COMPARISONS' ? tabParam : 'GRAPH';
      return page({
        name: 'embed',
        layout: 'embed',
        title,
        canonical,
        content: <EmbedPage player={record.player} position={position} view={view} tab={tab} />,
      });
    }
    return page({
      name: 'player',
      title,
      canonical,
      content: (
        <PlayerPage meta={meta} player={record.player} position={position} view={view} unpublished={unpublished} />
      ),
    });
  }

  return notFound();
}
