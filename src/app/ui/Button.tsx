import type { ReactNode } from 'react';

import { cx } from './cx.ts';

import styles from './Button.module.css';

export type ButtonVariant = 'neutral' | 'primary';

interface Look {
  variant?: ButtonVariant;
  large?: boolean;
  current?: boolean | undefined;
  grouped?: 'first' | 'middle' | 'last' | undefined;
}

const looks = ({ variant = 'neutral', large = false, current = false, grouped }: Look, disabled = false) =>
  cx(
    styles.button,
    styles[variant],
    current && styles.current,
    large && styles.large,
    grouped === 'first' && styles.groupedFirst,
    grouped === 'middle' && styles.groupedMiddle,
    grouped === 'last' && styles.groupedLast,
    disabled && styles.disabled,
  );

export function ButtonLink({
  href,
  title,
  rel,
  children,
  ...look
}: Look & { href: string; title?: string; rel?: string; children: ReactNode }) {
  return (
    <a
      className={looks(look)}
      href={href}
      title={title}
      rel={rel}
      aria-current={look.current === true ? 'page' : undefined}
    >
      {children}
    </a>
  );
}

export function Button({
  type = 'button',
  disabled = false,
  onClick,
  children,
  ...look
}: Look & { type?: 'button' | 'submit'; disabled?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button className={looks(look, disabled)} type={type} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

/** A non-interactive, button-shaped label (pager ellipsis, disabled arrows, current page). */
export function ButtonLabel({
  children,
  disabled = false,
  ...look
}: Look & { disabled?: boolean; children: ReactNode }) {
  return (
    <span
      className={looks(look, disabled)}
      aria-disabled={disabled || undefined}
      aria-current={look.current === true ? 'page' : undefined}
    >
      {children}
    </span>
  );
}

export function ButtonGroup({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <span className={styles.group} role={label === undefined ? undefined : 'group'} aria-label={label}>
      {children}
    </span>
  );
}
