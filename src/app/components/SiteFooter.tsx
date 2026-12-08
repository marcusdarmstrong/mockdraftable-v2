import { TextLink } from '../ui/links.tsx';

import text from '../ui/text.module.css';
import styles from './SiteFooter.module.css';

export function SiteFooter({ year }: { year: number }) {
  return (
    <footer className={styles.footer}>
      <p className={text.p}>&copy; MockDraftable, 2011&ndash;{year}.</p>
      <p className={text.p}>
        MockDraftable is developed in the open by{' '}
        <TextLink href="https://twitter.com/mockdraftable">Marcus Armstrong</TextLink>, on{' '}
        <TextLink href="https://github.com/marcusdarmstrong/mockdraftable-web">GitHub</TextLink>. Feel free to submit
        any issues you find with the site, or to contribute to the project.
      </p>
    </footer>
  );
}
