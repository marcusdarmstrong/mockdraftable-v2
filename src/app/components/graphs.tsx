import { readOnly } from 'lifetimes';

import { axisPoints, polygonPoints, scaledPoints } from '../../domain/graph.ts';
import { getMeasurableByKey } from '../../domain/measurables.ts';
import type { Percentile } from '../../domain/types.ts';
import { cx } from '../ui/cx.ts';
import { posColor } from '../ui/style.ts';

import text from '../ui/text.module.css';
import styles from './graphs.module.css';

const FULL_RADIUS = 200;
const FULL_MARGIN = 10;
const GRID_LEVELS = readOnly([0.2, 0.4, 0.6, 0.8]);

/** The large percentile spider graph on player and embed pages. */
export function SpiderGraph({ percentiles, color }: { percentiles: Percentile[]; color: string }) {
  if (percentiles.length === 0) {
    return <p className={text.empty}>No measurements recorded.</p>;
  }
  const center = FULL_RADIUS + FULL_MARGIN;
  const size = 2 * center;
  const axes = axisPoints(percentiles.length, FULL_RADIUS);
  const level = (f: number) =>
    polygonPoints(
      scaledPoints(
        axes,
        axes.map(() => f),
        center,
      ),
    );
  const values = scaledPoints(
    axes,
    percentiles.map((p) => p.percentile / 100),
    center,
  );

  return (
    <figure className={styles.spider} style={posColor(color)}>
      <svg className={styles.svg} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Percentile spider graph">
        {GRID_LEVELS.map((f) => (
          <polygon key={f} className={cx(styles.line, styles.grid)} points={level(f)} />
        ))}
        <polygon className={styles.line} points={level(1)} />
        {percentiles.map((p, i) => {
          const axis = axes[i]!;
          const id = `axis-${p.measurableKey}`;
          return (
            <g key={p.measurableKey}>
              <path id={id} className={styles.line} d={`M${axis.x + center} ${axis.y + center}L${center} ${center}Z`} />
              <text className={styles.label} dy="-.25em">
                <textPath href={`#${id}`} startOffset={FULL_MARGIN * 2}>
                  {getMeasurableByKey(p.measurableKey)?.name}
                </textPath>
              </text>
            </g>
          );
        })}
        <polygon className={styles.value} points={polygonPoints(values)} />
        {values.map((point, i) => (
          <g key={percentiles[i]!.measurableKey}>
            <circle className={styles.markerCircle} cx={point.x} cy={point.y} r={FULL_MARGIN} />
            <text className={styles.markerText} x={point.x} y={point.y} dy=".4em">
              {percentiles[i]!.percentile}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

const SPARK_RADIUS = 25;
const SPARK_MARGIN = 1;

/** The thumbnail spider graph in search results and comparison lists. */
export function SparkGraph({
  percentiles,
  color,
  overlay,
}: {
  percentiles: Percentile[];
  color: string;
  overlay?: string | undefined;
}) {
  const center = SPARK_RADIUS + SPARK_MARGIN;
  const axes = axisPoints(percentiles.length, SPARK_RADIUS);
  const values = scaledPoints(
    axes,
    percentiles.map((p) => p.percentile / 100),
    center,
  );
  return (
    <svg
      className={styles.spark}
      style={posColor(color)}
      viewBox={`0 0 ${2 * center} ${2 * center}`}
      aria-hidden="true"
    >
      {percentiles.length > 0 && <polygon className={styles.value} points={polygonPoints(values)} />}
      {overlay !== undefined && (
        <text className={styles.sparkText} x={center} y={center}>
          {overlay}
        </text>
      )}
    </svg>
  );
}
