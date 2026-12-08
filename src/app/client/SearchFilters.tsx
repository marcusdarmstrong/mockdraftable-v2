'use client';

import { useEffect, useRef, useState } from 'react';

import { allMeasurables } from '../../domain/measurables.ts';
import type { SearchOptions } from '../../domain/search.ts';
import type { PositionId } from '../../domain/types.ts';
import { cx } from '../ui/cx.ts';
import { searchHref } from '../urls.ts';
import { navigateTo } from './navigate.ts';

import field from '../ui/forms.module.css';
import styles from './SearchFilters.module.css';

// Each control builds the next search URL from the current one and navigates
// to it (client-side, via the Navigation API). Replaces the multi-slider
// dependency and the Redux search actions.

interface CurrentSearch {
  position: PositionId;
  options: SearchOptions;
}

const navigateWith = ({ position, options }: CurrentSearch, changes: Partial<SearchOptions>) => {
  navigateTo(searchHref(position, { ...options, ...changes, page: 1 }));
};

/**
 * Two native range inputs sharing one track. The thumbs are interchangeable
 * and may pass each other; the range is always [min, max] of the two. (Clamping
 * each thumb against the other instead leaves overlapping thumbs stuck: only
 * the top one is grabbable, and it can't move toward the hidden one.)
 *
 * Key it by its values so it resets on navigation.
 */
export function YearRange({ search, min, max }: { search: CurrentSearch; min: number; max: number }) {
  const { beginYear, endYear } = search.options;
  const [thumbs, setThumbs] = useState<[number, number]>([beginYear, endYear]);
  const root = useRef<HTMLDivElement>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const low = Math.min(...thumbs);
  const high = Math.max(...thumbs);

  useEffect(() => {
    // React's onChange fires on every input event; navigate only when the user
    // lets go. Read the inputs directly: state may not have re-rendered yet.
    const el = root.current;
    const onCommit = () => {
      const [a = beginYear, b = endYear] = inputs.current.map((input) => Number(input?.value));
      navigateWith(search, { beginYear: Math.min(a, b), endYear: Math.max(a, b) });
    };
    el?.addEventListener('change', onCommit);
    return () => el?.removeEventListener('change', onCommit);
  }, [search, beginYear, endYear]);

  const span = Math.max(1, max - min);
  const percent = (year: number) => `${((year - min) / span) * 100}%`;
  const thumb = (index: 0 | 1) => {
    const value = thumbs[index];
    const isLow = value < thumbs[1 - index]! || (value === thumbs[1 - index] && index === 0);
    return (
      <input
        className={styles.input}
        ref={(input) => {
          inputs.current[index] = input;
        }}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={isLow ? 'First draft class' : 'Last draft class'}
        onChange={(e) => {
          setThumbs((current) => {
            const next: [number, number] = [...current];
            next[index] = Number(e.target.value);
            return next;
          });
        }}
      />
    );
  };

  return (
    <div className={styles.root} ref={root}>
      <output>{low}</output>
      <div className={styles.track}>
        <div className={styles.bar} style={{ '--range-start': percent(low), '--range-end': percent(high) }} />
        {thumb(0)}
        {thumb(1)}
      </div>
      <output>{high}</output>
    </div>
  );
}

/** Key it by the current measurable so it resets on navigation. */
export function MeasurableSelect({ search }: { search: CurrentSearch }) {
  return (
    <label className={field.inline}>
      Sort By
      <select
        className={cx(field.input, field.select)}
        defaultValue={search.options.measurable ?? ''}
        onChange={(e) => {
          navigateWith(search, { measurable: e.target.value || undefined });
        }}
      >
        <option value="">Name</option>
        {allMeasurables.map((m) => (
          <option key={m.key} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </label>
  );
}
