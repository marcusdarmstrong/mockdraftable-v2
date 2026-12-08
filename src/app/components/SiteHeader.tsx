import logoUrl from '../assets/icon-white.png';
import { Overlay } from '../client/Overlay.tsx';
import { Typeahead } from '../client/Typeahead.tsx';
import type { PageName } from '../router.tsx';
import { cx } from '../ui/cx.ts';

import text from '../ui/text.module.css';
import styles from './SiteHeader.module.css';

const NavLink = ({ href, current, children }: { href: string; current: boolean; children: string }) => (
  <a className={cx(styles.link, current && styles.linkCurrent)} href={href} aria-current={current ? 'page' : undefined}>
    {children}
  </a>
);

export function SiteHeader({ page }: { page: PageName }) {
  return (
    <header className={styles.header}>
      <nav className={styles.nav} aria-label="Main">
        <a className={styles.brand} href="/">
          <img className={styles.logo} src={logoUrl} alt="" width="52" height="40" />
          MockDraftable
        </a>
        <div className={styles.links}>
          <NavLink href="/search" current={page === 'search'}>
            Advanced Search
          </NavLink>
          <NavLink href="/positions" current={page === 'positions'}>
            Position Data
          </NavLink>
        </div>
        <Overlay
          title="Search for a player by name"
          shortcut="s"
          triggerClassName={styles.searchTrigger}
          triggerTitle="Search players (S)"
          triggerLabel={
            <>
              <svg className={styles.searchIcon} width="22" height="22" viewBox="5 0 65 65" aria-hidden="true">
                <circle cx="30" cy="30" r="15" />
                <line x1="40" y1="40" x2="60" y2="60" />
              </svg>
              <span className={text.visuallyHidden}>Search for a player</span>
            </>
          }
        >
          <Typeahead />
        </Overlay>
      </nav>
    </header>
  );
}
