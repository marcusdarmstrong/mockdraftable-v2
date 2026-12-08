import type { MetaRecord } from '../../data/kv-schema.ts';
import { formatMeasurement, getMeasurableById, isNonCombine } from '../../domain/measurables.ts';
import { getPositionById } from '../../domain/positions.ts';
import type { DraftRange, SearchOptions } from '../../domain/search.ts';
import type { PositionId } from '../../domain/types.ts';
import type { SearchResult } from '../../server/data.ts';
import { MeasurableSelect, YearRange } from '../client/SearchFilters.tsx';
import { PlayerListItem } from '../components/players.tsx';
import { PositionPicker } from '../components/PositionPicker.tsx';
import { Alert } from '../ui/Alert.tsx';
import { ButtonGroup, ButtonLabel, ButtonLink } from '../ui/Button.tsx';
import { cx } from '../ui/cx.ts';
import { PlayerList } from '../ui/PlayerList.tsx';
import { playerHref, searchHref } from '../urls.ts';

import text from '../ui/text.module.css';
import styles from './SearchPage.module.css';

export function SearchPage({
  meta,
  draftRange,
  positionId,
  options,
  results,
}: {
  meta: MetaRecord;
  draftRange: DraftRange;
  positionId: PositionId;
  options: SearchOptions;
  results: { results: SearchResult[]; hasNextPage: boolean };
}) {
  const position = getPositionById(positionId)!;
  const measurable = options.measurable === undefined ? undefined : getMeasurableById(options.measurable);
  const withOptions = (changes: Partial<SearchOptions>) => searchHref(positionId, { ...options, ...changes });
  const search = { position: positionId, options };

  return (
    <div className={styles.layout}>
      <aside className={styles.filters}>
        <h2 className={text.h2Small}>Draft Class</h2>
        <YearRange
          key={`${options.beginYear}-${options.endYear}`}
          search={search}
          min={draftRange.first}
          max={draftRange.last}
        />
        <h2 className={cx(text.h2Small, styles.filterHeading)}>Position</h2>
        <PositionPicker
          selected={position}
          available={meta.positions}
          hrefFor={(id) => searchHref(id, { ...options, page: 1 })}
        />
      </aside>

      <section aria-labelledby="results-heading">
        <h2 className={text.h2} id="results-heading">
          Search Results
        </h2>
        <div className={styles.controls}>
          <MeasurableSelect key={options.measurable ?? ''} search={search} />
          <ButtonGroup label="Sort order">
            <ButtonLink
              href={withOptions({ sort: 'DESC', page: 1 })}
              current={options.sort === 'DESC'}
              grouped="first"
              title="Descending"
            >
              {'\u21E7'}
            </ButtonLink>
            <ButtonLink
              href={withOptions({ sort: 'ASC', page: 1 })}
              current={options.sort === 'ASC'}
              grouped="last"
              title="Ascending"
            >
              {'\u21E9'}
            </ButtonLink>
          </ButtonGroup>
        </div>

        {results.results.length === 0 ? (
          <Alert>
            <strong>Whoops!</strong> No players met your criteria.
          </Alert>
        ) : (
          <>
            <PlayerList ordered start={(options.page - 1) * 20 + 1}>
              {results.results.map(({ player, percentiles, sortedBy }) => (
                <PlayerListItem
                  key={player.id}
                  player={player}
                  href={playerHref(player.id, positionId, player.primary)}
                  percentiles={percentiles}
                  graphColor={position.color}
                  overlay={
                    measurable
                      ? sortedBy
                        ? formatMeasurement(sortedBy.measurement, measurable, { nonCombine: isNonCombine(sortedBy) })
                        : '?'
                      : undefined
                  }
                />
              ))}
            </PlayerList>
            <Pager page={options.page} hasNextPage={results.hasNextPage} hrefFor={(page) => withOptions({ page })} />
          </>
        )}
      </section>
    </div>
  );
}

type PagerEntry = { label: string | number; href?: string; current?: boolean };

function Pager({
  page,
  hasNextPage,
  hrefFor,
}: {
  page: number;
  hasNextPage: boolean;
  hrefFor: (page: number) => string;
}) {
  const numbers: PagerEntry[] = [
    ...(page >= 3 ? [{ label: 1, href: hrefFor(1) }] : []),
    ...(page >= 4 ? [{ label: '\u2026' }] : []),
    ...(page >= 2 ? [{ label: page - 1, href: hrefFor(page - 1) }] : []),
    { label: page, current: true },
    ...(hasNextPage ? [{ label: page + 1, href: hrefFor(page + 1) }] : []),
  ];
  const position = (i: number) =>
    numbers.length === 1 ? undefined : i === 0 ? 'first' : i === numbers.length - 1 ? 'last' : 'middle';
  return (
    <nav className={styles.pager} aria-label="Pagination">
      {page > 1 ? (
        <ButtonLink href={hrefFor(page - 1)} rel="prev">
          {'\u2190'}
        </ButtonLink>
      ) : (
        <ButtonLabel disabled>{'\u2190'}</ButtonLabel>
      )}
      <ButtonGroup>
        {numbers.map(({ label, href, current }, i) =>
          href === undefined ? (
            <ButtonLabel key={label} current={current} disabled={current !== true} grouped={position(i)}>
              {label}
            </ButtonLabel>
          ) : (
            <ButtonLink key={label} href={href} grouped={position(i)}>
              {label}
            </ButtonLink>
          ),
        )}
      </ButtonGroup>
      {hasNextPage ? (
        <ButtonLink href={hrefFor(page + 1)} rel="next">
          {'\u2192'}
        </ButtonLink>
      ) : (
        <ButtonLabel disabled>{'\u2192'}</ButtonLabel>
      )}
    </nav>
  );
}
