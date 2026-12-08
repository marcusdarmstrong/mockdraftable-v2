import iconUrl from '../assets/icon.png';
import { cx } from '../ui/cx.ts';

import layout from '../ui/layout.module.css';
import text from '../ui/text.module.css';
import styles from './MessagePage.module.css';

export function MessagePage({ message }: { message: string }) {
  return (
    <div className={cx(layout.narrow, styles.page)}>
      <a href="/">
        <img className={styles.icon} src={iconUrl} alt="MockDraftable home" width="240" height="177" />
      </a>
      <p className={text.p}>{message}</p>
    </div>
  );
}
