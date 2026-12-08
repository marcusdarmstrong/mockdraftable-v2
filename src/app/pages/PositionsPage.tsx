import type { MetaRecord, StatsRecord } from '../../data/kv-schema.ts';
import { allMeasurables } from '../../domain/measurables.ts';
import type { Position } from '../../domain/types.ts';
import { PositionPicker } from '../components/PositionPicker.tsx';
import { Cell, ColumnHeader, RowHeader, Table } from '../ui/Table.tsx';
import { positionsHref } from '../urls.ts';

import layout from '../ui/layout.module.css';
import text from '../ui/text.module.css';

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function PositionsPage({ meta, position, stats }: { meta: MetaRecord; position: Position; stats: StatsRecord }) {
  return (
    <div className={layout.narrow}>
      <PositionPicker selected={position} available={meta.positions} hrefFor={positionsHref} />
      <h1 className={text.h1}>Aggregate Statistics</h1>
      <p className={text.subtitle}>{position.plural}</p>
      <Table>
        <thead>
          <tr>
            <ColumnHeader>Measurable</ColumnHeader>
            <ColumnHeader numeric>Count</ColumnHeader>
            <ColumnHeader numeric>Mean</ColumnHeader>
            <ColumnHeader numeric>StdDev</ColumnHeader>
          </tr>
        </thead>
        <tbody>
          {allMeasurables.flatMap((m) => {
            const s = stats[m.key];
            if (!s) return [];
            return (
              <tr key={m.key}>
                <RowHeader>{m.name}</RowHeader>
                <Cell numeric>{s.count}</Cell>
                <Cell numeric>{round3(s.mean)}</Cell>
                <Cell numeric>{round3(s.stddev)}</Cell>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}
