import { formatMeasurement, getMeasurableByKey, isNonCombine } from '../../domain/measurables.ts';
import { getPositionById } from '../../domain/positions.ts';
import type { Measurement, Percentile, PlayerSummary } from '../../domain/types.ts';
import { PositionBadge } from '../ui/positions.tsx';
import { Cell, ColumnHeader, RowHeader, Table } from '../ui/Table.tsx';
import { SparkGraph } from './graphs.tsx';

import styles from './players.module.css';

/** One row of a PlayerList. */
export function PlayerListItem({
  player,
  href,
  percentiles,
  graphColor,
  overlay,
  newTab = false,
}: {
  player: PlayerSummary;
  href: string;
  newTab?: boolean;
  /** Omit to render without a spark graph. */
  percentiles?: Percentile[] | undefined;
  graphColor?: string;
  overlay?: string | undefined;
}) {
  const primary = player.primary === undefined ? undefined : getPositionById(player.primary);
  return (
    <li className={styles.item}>
      <a className={styles.link} href={href} {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}>
        <span className={styles.text}>
          <span className={styles.name}>{player.name}</span>
          <span className={styles.details}>
            {primary !== undefined && <PositionBadge position={primary} />}
            {player.school === undefined ? '' : `${player.school}, `}
            {player.draft}
          </span>
        </span>
        {percentiles !== undefined && graphColor !== undefined && (
          <SparkGraph percentiles={percentiles} color={graphColor} overlay={overlay} />
        )}
      </a>
    </li>
  );
}

export function MeasurablesTable({
  measurements,
  percentiles,
  markNonCombine = true,
}: {
  measurements: Measurement[];
  percentiles: Percentile[];
  markNonCombine?: boolean;
}) {
  const byKey = new Map(measurements.map((m) => [m.measurableKey, m]));
  return (
    <Table>
      <thead>
        <tr>
          <ColumnHeader>Measurable</ColumnHeader>
          <ColumnHeader>Measurement</ColumnHeader>
          <ColumnHeader numeric>%tile</ColumnHeader>
        </tr>
      </thead>
      <tbody>
        {percentiles.map(({ measurableKey, percentile }) => {
          const measurable = getMeasurableByKey(measurableKey);
          const m = byKey.get(measurableKey);
          return (
            <tr key={measurableKey}>
              <RowHeader>{measurable?.name}</RowHeader>
              <Cell>
                {m && formatMeasurement(m.measurement, measurable, { nonCombine: markNonCombine && isNonCombine(m) })}
              </Cell>
              <Cell numeric>{percentile}</Cell>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
