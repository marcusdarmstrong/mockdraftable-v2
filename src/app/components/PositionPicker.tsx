import { ancestorsOf, childrenOf } from '../../domain/positions.ts';
import type { Position, PositionId } from '../../domain/types.ts';
import { cx } from '../ui/cx.ts';
import { PositionChip } from '../ui/positions.tsx';

import styles from './PositionPicker.module.css';

/**
 * Navigates the position hierarchy: ancestors above, the current position, and
 * its children below. Every option is a plain link, so this works anywhere
 * (pages, overlays) without client-side state.
 */
export function PositionPicker({
  selected,
  available,
  hrefFor,
}: {
  selected: Position;
  /** Only positions in this list are offered. */
  available: readonly PositionId[];
  hrefFor: (positionId: PositionId) => string;
}) {
  const offered = (p: Position) => available.includes(p.id);
  return (
    <ul className={styles.list}>
      {ancestorsOf(selected)
        .filter((p) => offered(p))
        .map((p) => (
          <li key={p.id} className={styles.row}>
            <PositionChip position={p} href={hrefFor(p.id)} /> {p.name}
          </li>
        ))}
      <li className={styles.row}>
        <PositionChip position={selected} selected /> <strong>{selected.name}</strong>
      </li>
      {childrenOf(selected)
        .filter((p) => offered(p))
        .map((p) => (
          <li key={p.id} className={cx(styles.row, styles.child)}>
            <PositionChip position={p} href={hrefFor(p.id)} /> {p.name}
          </li>
        ))}
    </ul>
  );
}
