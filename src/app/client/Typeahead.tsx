'use client';

import { unsafeSingleton } from 'lifetimes';
import { useId, useState, useSyncExternalStore } from 'react';

import type { PlayerSummary } from '../../domain/types.ts';
import { PlayerListItem } from '../components/players.tsx';
import { cx } from '../ui/cx.ts';

import field from '../ui/forms.module.css';
import text from '../ui/text.module.css';
import styles from './Typeahead.module.css';

// --- Results store ---------------------------------------------------------------
// Results by query, shared by every Typeahead on the page for the rest of the
// visit. A keystroke requests results; components only read them. Only the
// browser ever writes to it: on the server, search() is never called, and
// components read the empty server snapshot.

const DEBOUNCE_MS = 120;

const store = unsafeSingleton(() => ({
  cache: new Map<string, PlayerSummary[]>(),
  listeners: new Set<() => void>(),
  pending: undefined as ReturnType<typeof setTimeout> | undefined,
}));

const subscribe = (listener: () => void) => {
  store.listeners.add(listener);
  return () => {
    store.listeners.delete(listener);
  };
};

/** The server ignores case and spaces when matching, so the cache does too. */
const keyFor = (query: string) => query.toLowerCase().replaceAll(' ', '');

async function fetchResults(key: string) {
  const res = await fetch(`/api/typeahead?${new URLSearchParams({ q: key })}`);
  if (!res.ok) throw new Error(`Typeahead request failed with ${res.status}`);
  const players: PlayerSummary[] = await res.json();
  store.cache.set(key, players);
  for (const listener of store.listeners) listener();
}

/** Fetches results for a query once typing pauses, unless they're already known. */
function search(query: string) {
  clearTimeout(store.pending);
  const key = keyFor(query);
  if (!key || store.cache.has(key)) return;
  store.pending = setTimeout(() => {
    fetchResults(key).catch(console.error);
  }, DEBOUNCE_MS);
}

// --- Component ------------------------------------------------------------------

/** Player name search. */
export function Typeahead({ autoFocus = false }: { autoFocus?: boolean }) {
  const [query, setQuery] = useState('');
  // Undefined until results for this exact query have arrived.
  const players = useSyncExternalStore(
    subscribe,
    () => store.cache.get(keyFor(query)),
    () => undefined,
  );
  const results = players ?? [];
  const listId = useId();
  // Announced to screen readers instead of the whole list.
  const count = results.length;
  const status = players ? (count === 0 ? 'No players found' : `${count} result${count === 1 ? '' : 's'}`) : '';

  return (
    <div className={styles.root}>
      <input
        className={cx(field.input, field.large)}
        type="search"
        placeholder="Player Name..."
        aria-label="Player name"
        aria-controls={listId}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          search(event.target.value);
        }}
      />
      <p className={text.visuallyHidden} role="status">
        {status}
      </p>
      <ul className={cx(styles.list, results.length > 0 && styles.results)} id={listId}>
        {results.map((player) => (
          <PlayerListItem key={player.id} player={player} href={`/player/${player.id}`} />
        ))}
      </ul>
    </div>
  );
}
