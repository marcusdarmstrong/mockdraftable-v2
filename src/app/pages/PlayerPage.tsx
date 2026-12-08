import type { MetaRecord } from '../../data/kv-schema.ts';
import { isNonCombine } from '../../domain/measurables.ts';
import { getPositionById, sortPositionIds } from '../../domain/positions.ts';
import type { Player, Position } from '../../domain/types.ts';
import type { PlayerPositionView } from '../../domain/views.ts';
import { CopyField } from '../client/CopyField.tsx';
import { Overlay } from '../client/Overlay.tsx';
import { SpiderGraph } from '../components/graphs.tsx';
import { MeasurablesTable, PlayerListItem } from '../components/players.tsx';
import { PositionPicker } from '../components/PositionPicker.tsx';
import { Alert } from '../ui/Alert.tsx';
import { cx } from '../ui/cx.ts';
import { linkButton, TextLink } from '../ui/links.tsx';
import { PlayerList } from '../ui/PlayerList.tsx';
import { PositionChip, positionChip } from '../ui/positions.tsx';
import { embedHref, playerHref, searchHref } from '../urls.ts';

import text from '../ui/text.module.css';
import styles from './PlayerPage.module.css';

export function PlayerPage({
  meta,
  player,
  position,
  view,
  unpublished = false,
}: {
  meta: MetaRecord;
  player: Player;
  position: Position;
  /** Added since the last data publish: no measurements, percentiles or comparisons yet. */
  unpublished?: boolean;
  view: PlayerPositionView;
}) {
  const hrefFor = (positionId: string) => playerHref(player.id, positionId, player.positions.primary);
  const playerPositions = sortPositionIds(player.positions.all).flatMap((id) => getPositionById(id) ?? []);
  const hasNonCombine = player.measurements.some(isNonCombine);

  return (
    <>
      <div className={styles.bar}>
        <h1 className={styles.name}>{player.name}</h1>
        <Overlay
          title="Select a position"
          triggerLabel={position.abbreviation}
          triggerTitle={`Compared against ${position.plural}. Change position`}
          triggerClassName={positionChip(position.color, true).className}
          triggerStyle={positionChip(position.color, true).style}
        >
          <PositionPicker selected={position} available={meta.positions} hrefFor={hrefFor} />
        </Overlay>
      </div>

      {unpublished && (
        <Alert>
          {player.name} was added recently. Measurements, percentiles and comparisons appear after the next data update.
        </Alert>
      )}
      <div className={styles.layout}>
        <section className={styles.measurables} aria-labelledby="measurables-heading">
          <h2 className={text.h2} id="measurables-heading">
            Measurables
          </h2>
          <p className={text.subtitle}>Percentiles vs. {position.plural}</p>
          <SpiderGraph percentiles={view.percentiles} color={position.color} />
          <MeasurablesTable measurements={player.measurements} percentiles={view.percentiles} />
          {hasNonCombine && <p className={text.footnote}>* Measurement from source other than the NFL Combine</p>}
        </section>

        <section className={styles.about} aria-labelledby="about-heading">
          <h2 className={text.h2} id="about-heading">
            About
          </h2>
          <dl className={styles.facts}>
            <dt className={styles.term}>Draft Class</dt>
            <dd className={styles.detail}>
              <TextLink href={searchHref('ATH', { beginYear: player.draft, endYear: player.draft })}>
                {player.draft}
              </TextLink>
            </dd>
            <dt className={styles.term}>Position</dt>
            <dd className={cx(styles.detail, styles.chips)}>
              {playerPositions.map((p) => (
                <PositionChip key={p.id} position={p} href={hrefFor(p.id)} selected={p.id === position.id} />
              ))}
            </dd>
            {player.school !== undefined && (
              <>
                <dt className={styles.term}>School</dt>
                <dd className={styles.detail}>{player.school}</dd>
              </>
            )}
          </dl>
        </section>

        <section className={styles.comparisons} aria-labelledby="comparisons-heading">
          <h2 className={text.h2} id="comparisons-heading">
            Comparisons
          </h2>
          {view.comparisons.length === 0 ? (
            <p className={text.empty}>No comparable players at this position.</p>
          ) : (
            <PlayerList ordered>
              {view.comparisons.map((c) => (
                <PlayerListItem
                  key={c.player.id}
                  player={c.player}
                  href={playerHref(c.player.id)}
                  percentiles={c.percentiles}
                  graphColor={position.color}
                  overlay={`${c.score}%`}
                />
              ))}
            </PlayerList>
          )}
        </section>

        <div className={cx(styles.embed, text.footnote)}>
          Want to display this data on your site?{' '}
          <Overlay title="Embed this player" triggerLabel="Get the code to embed!" triggerClassName={linkButton}>
            <p className={text.p}>
              To embed this player information onto your site, just use one of these HTML snippets.
            </p>
            {(
              [
                ['GRAPH', "To highlight the player's spider graph:"],
                ['MEASURABLES', "To highlight the player's measurements:"],
                ['COMPARISONS', "To highlight the player's comparisons:"],
              ] as const
            ).map(([page, label]) => (
              <CopyField
                key={page}
                label={label}
                value={`<iframe src="https://www.mockdraftable.com${embedHref(player.id, position.id, page)}" width="480" height="651" frameborder="0" scrolling="no"></iframe>`}
              />
            ))}
          </Overlay>
        </div>
      </div>
    </>
  );
}
