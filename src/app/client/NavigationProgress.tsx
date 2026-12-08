'use client';

import { useEffect, useState } from 'react';

import styles from './NavigationProgress.module.css';

/** A thin animated bar while a client-side navigation is in flight. */
export function NavigationProgress() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const nav = 'navigation' in window ? navigation : null;
    const start = () => {
      setActive(true);
    };
    const stop = () => {
      setActive(false);
    };
    nav?.addEventListener('navigate', start);
    nav?.addEventListener('navigatesuccess', stop);
    nav?.addEventListener('navigateerror', stop);
    return () => {
      nav?.removeEventListener('navigate', start);
      nav?.removeEventListener('navigatesuccess', stop);
      nav?.removeEventListener('navigateerror', stop);
    };
  }, []);
  return active ? <div className={styles.bar} aria-hidden="true" /> : null;
}
