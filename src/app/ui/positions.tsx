import type { Position } from '../../domain/types.ts';
import { cx } from './cx.ts';
import { posColor } from './style.ts';

import styles from './positions.module.css';

export function PositionBadge({ position, large = false }: { position: Position; large?: boolean }) {
  return (
    <span
      className={cx(styles.badge, large ? styles.large : styles.small)}
      style={posColor(position.color)}
      title={position.name}
    >
      {position.abbreviation}
    </span>
  );
}

/** Class and style for anything chip-shaped (links, buttons, labels) in a position's color. */
export const positionChip = (color: string, selected = false) => ({
  className: cx(styles.chip, selected && styles.selected),
  style: posColor(color),
});

export function PositionChip({
  position,
  href,
  selected = false,
}: {
  position: Position;
  /** Omit for the current, non-navigable position. */
  href?: string;
  selected?: boolean;
}) {
  const look = positionChip(position.color, selected);
  return href === undefined ? (
    <span {...look} aria-current="true">
      {position.abbreviation}
    </span>
  ) : (
    <a {...look} href={href} title={position.name} aria-current={selected ? 'true' : undefined}>
      {position.abbreviation}
    </a>
  );
}
