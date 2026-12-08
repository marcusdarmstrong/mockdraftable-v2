import { Typeahead } from '../client/Typeahead.tsx';
import { ButtonLink } from '../ui/Button.tsx';
import { cx } from '../ui/cx.ts';
import { TextLink } from '../ui/links.tsx';

import layout from '../ui/layout.module.css';
import text from '../ui/text.module.css';
import styles from './HomePage.module.css';

export function HomePage() {
  return (
    <div className={cx(layout.narrow, styles.home)}>
      <h1 className={text.visuallyHidden}>MockDraftable</h1>
      <p className={text.lead}>
        MockDraftable is the most comprehensive tool on the internet for NFL combine-based player analysis and data
        visualization. Take a look around. You&apos;ll be surprised what you discover.
      </p>
      <ButtonLink href="/search" variant="primary" large>
        Explore the Database &raquo;
      </ButtonLink>
      <p className={text.p}>
        Or take a look at <TextLink href="/positions">Aggregate Data</TextLink>.
      </p>
      <hr className={styles.rule} />
      <Typeahead autoFocus />
    </div>
  );
}
