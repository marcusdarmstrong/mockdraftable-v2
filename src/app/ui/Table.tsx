import type { ReactNode } from 'react';

import { cx } from './cx.ts';

import styles from './Table.module.css';

export const Table = ({ children }: { children: ReactNode }) => <table className={styles.table}>{children}</table>;

export const ColumnHeader = ({ children, numeric = false }: { children: ReactNode; numeric?: boolean }) => (
  <th className={cx(styles.cell, styles.head, numeric && styles.numeric)} scope="col">
    {children}
  </th>
);

export const RowHeader = ({ children }: { children: ReactNode }) => (
  <th className={cx(styles.cell, styles.rowHeader)} scope="row">
    {children}
  </th>
);

export const Cell = ({ children, numeric = false }: { children?: ReactNode; numeric?: boolean }) => (
  <td className={cx(styles.cell, numeric && styles.numeric)}>{children}</td>
);
