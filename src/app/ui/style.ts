import { readOnly } from 'lifetimes';
import type { CSSProperties } from 'react';

/**
 * Custom properties components set inline from TypeScript, for values only
 * known at render time. Stylelint reads this list too: var() in a stylesheet
 * may name these or the tokens in tokens.module.css, and nothing else.
 */
export const inlineCustomProperties = readOnly(['--pos-color', '--range-start', '--range-end']);

type InlineCustomProperties = Partial<Record<(typeof inlineCustomProperties)[number], string>>;

// Allow exactly those custom properties in style objects.
declare module 'react' {
  interface CSSProperties extends InlineCustomProperties {}
}

/** Exposes a position's color to CSS as --pos-color. */
export const posColor = (color: string): CSSProperties => ({ '--pos-color': color });
