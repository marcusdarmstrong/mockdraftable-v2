import faviconUrl from './assets/favicon.png';
import iconUrl from './assets/icon.png';
import { NavigationProgress } from './client/NavigationProgress.tsx';
import { SiteFooter } from './components/SiteFooter.tsx';
import { SiteHeader } from './components/SiteHeader.tsx';
import type { PageRoute } from './router.tsx';
import { cx } from './ui/cx.ts';

import './ui/fonts.css';
import styles from './Root.module.css';
import tokens from './ui/tokens.module.css';

const SITE_URL = 'https://www.mockdraftable.com';

export function Root({ route }: { route: PageRoute }) {
  return (
    <html lang="en" className={cx(tokens.tokens, styles.html)}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta
          name="description"
          content="NFL combine measurables, percentiles and player comparisons for every prospect since 1999."
        />
        <meta name="theme-color" content="#46b77b" />
        <title>{route.title}</title>
        {route.canonical !== undefined && <link rel="canonical" href={`${SITE_URL}${route.canonical}`} />}
        <link rel="icon" href={faviconUrl} type="image/png" />
        <link rel="apple-touch-icon" href={iconUrl} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Arvo&display=swap" />
      </head>
      {route.layout === 'embed' ? (
        <body className={styles.embedBody}>{route.content}</body>
      ) : (
        <body className={styles.body}>
          <NavigationProgress />
          <SiteHeader page={route.name} />
          <main className={styles.main}>{route.content}</main>
          <SiteFooter year={route.year} />
        </body>
      )}
    </html>
  );
}
