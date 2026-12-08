import type { ReactNode } from 'react';

import styles from './PlayerList.module.css';

/** A bordered list of PlayerListItems. Renders nothing when empty. */
export function PlayerList({
  ordered = false,
  start,
  children,
}: {
  ordered?: boolean;
  start?: number;
  children: ReactNode[];
}) {
  if (children.length === 0) return null;
  return ordered ? (
    <ol className={styles.list} start={start}>
      {children}
    </ol>
  ) : (
    <ul className={styles.list}>{children}</ul>
  );
}
