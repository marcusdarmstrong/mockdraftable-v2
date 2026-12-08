import type { ReactNode } from 'react';

import { cx } from './cx.ts';

import styles from './Alert.module.css';

export function Alert({ children }: { children: ReactNode }) {
  return <p className={cx(styles.alert, styles.warning)}>{children}</p>;
}
