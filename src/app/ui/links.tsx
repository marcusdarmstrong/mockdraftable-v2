import type { ReactNode } from 'react';

import styles from './links.module.css';

/** Class for a <button> that looks like a link. */
export const linkButton = styles.button;

export function TextLink({ href, children, newTab = false }: { href: string; children: ReactNode; newTab?: boolean }) {
  return (
    <a className={styles.link} href={href} {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}>
      {children}
    </a>
  );
}
