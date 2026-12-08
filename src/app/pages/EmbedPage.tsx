import { readOnly } from 'lifetimes';

import type { Player, Position } from '../../domain/types.ts';
import type { PlayerPositionView } from '../../domain/views.ts';
import { SpiderGraph } from '../components/graphs.tsx';
import { MeasurablesTable, PlayerListItem } from '../components/players.tsx';
import { cx } from '../ui/cx.ts';
import { TextLink } from '../ui/links.tsx';
import { PlayerList } from '../ui/PlayerList.tsx';
import { PositionBadge } from '../ui/positions.tsx';
import { embedHref, playerHref } from '../urls.ts';

import styles from './EmbedPage.module.css';

const SITE_URL = 'https://www.mockdraftable.com';

export type EmbedTab = 'GRAPH' | 'MEASURABLES' | 'COMPARISONS';

const TABS = readOnly<Array<[EmbedTab, string]>>([
  ['GRAPH', 'Graph'],
  ['MEASURABLES', 'Numbers'],
  ['COMPARISONS', 'Comparisons'],
]);

/** The 480×651 iframe widget third-party sites embed. */
export function EmbedPage({
  player,
  position,
  view,
  tab,
}: {
  player: Player;
  position: Position;
  view: PlayerPositionView;
  tab: EmbedTab;
}) {
  return (
    <article className={styles.card}>
      <header className={styles.header}>
        <h1 className={styles.name}>{player.name}</h1>
        <PositionBadge position={position} large />
      </header>
      <div className={styles.body}>
        {tab === 'GRAPH' && <SpiderGraph percentiles={view.percentiles} color={position.color} />}
        {tab === 'MEASURABLES' && (
          <MeasurablesTable measurements={player.measurements} percentiles={view.percentiles} markNonCombine={false} />
        )}
        {tab === 'COMPARISONS' && (
          <PlayerList ordered>
            {view.comparisons.slice(0, 5).map((c) => (
              <PlayerListItem
                key={c.player.id}
                player={c.player}
                href={`${SITE_URL}${playerHref(c.player.id)}`}
                newTab
                percentiles={c.percentiles}
                graphColor={position.color}
                overlay={`${c.score}%`}
              />
            ))}
          </PlayerList>
        )}
      </div>
      <footer className={styles.footer}>
        <nav className={styles.tabs} aria-label="Embed views">
          {TABS.map(([id, label]) => (
            <a
              key={id}
              className={cx(styles.tab, id === tab && styles.currentTab)}
              href={embedHref(player.id, position.id, id)}
              aria-current={id === tab ? 'page' : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        <p className={styles.credit}>
          See more player measurables at{' '}
          <TextLink href={`${SITE_URL}${playerHref(player.id, position.id, player.positions.primary)}`} newTab>
            MockDraftable.com
          </TextLink>
        </p>
      </footer>
    </article>
  );
}
