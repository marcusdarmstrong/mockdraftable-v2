// Styling rules: every stylesheet is a CSS Module, and every selector targets
// exactly one class on the element being styled (optionally with
// pseudo-classes/elements on it). No element, id, attribute or universal
// selectors, no combinators, and no escape hatches into global scope. The one
// global stylesheet, FONTS, registers fonts and nothing else.
import { readFileSync } from 'node:fs';

import stylelint from 'stylelint';

import { inlineCustomProperties } from './src/app/ui/style.ts';

const TOKENS = 'src/app/ui/tokens.module.css';
const FONTS = 'src/app/ui/fonts.css';

/**
 * A project rule: enabled with `true`, reporting through `report` as `ruleName`.
 *
 * @param {string} ruleName
 * @param {(root: import('postcss').Root, report: (problem: { node: import('postcss').Node; message: string; word?: string }) => void) => void} check
 */
const projectRule = (ruleName, check) => {
  /** @type {import('stylelint').RuleBase<unknown>} */
  const rule = (enabled) => (root, result) => {
    if (enabled !== true) return;
    check(root, (problem) => {
      stylelint.utils.report({ ...problem, ruleName, result });
    });
  };
  return stylelint.createPlugin(ruleName, Object.assign(rule, { ruleName, messages: {} }));
};

const onlyModules = projectRule('mockdraftable/css-modules-only', (root, report) => {
  const file = root.source?.input.file ?? '';
  if (file.endsWith(FONTS)) {
    // Global, so it may only register fonts: @font-face doesn't select or style anything.
    for (const node of root.nodes) {
      if (node.type === 'comment' || (node.type === 'atrule' && node.name === 'font-face')) continue;
      report({ node, message: `${FONTS} may only contain @font-face rules.` });
    }
    return;
  }
  if (!file.endsWith('.module.css')) {
    report({
      node: root,
      message: `Stylesheets must be CSS Modules (*.module.css); the only global CSS is @font-face in ${FONTS}.`,
    });
  }
  root.walkAtRules('font-face', (node) => {
    report({ node, message: `@font-face belongs in ${FONTS}.` });
  });
});

// Custom properties aren't scoped by CSS Modules and are inherited, so they're
// declared in exactly one place (the tokens) plus the few set inline from
// TypeScript, and every var() must name one of those.
const customProperties = projectRule('mockdraftable/custom-properties', (root, report) => {
  const isTokens = (root.source?.input.file ?? '').endsWith(TOKENS);
  const known = new Set([
    ...inlineCustomProperties,
    ...[...readFileSync(TOKENS, 'utf8').matchAll(/^\s*(--[\w-]+)\s*:/gmu)].map((m) => m[1]),
  ]);
  root.walkDecls((decl) => {
    if (decl.prop.startsWith('--') && !isTokens) {
      report({
        node: decl,
        word: decl.prop,
        message: `Custom property "${decl.prop}" must be declared in ${TOKENS} (or set inline from TypeScript).`,
      });
    }
    for (const [, name] of decl.value.matchAll(/var\(\s*(--[\w-]+)/gu)) {
      if (name !== undefined && !known.has(name)) {
        report({
          node: decl,
          word: name,
          message: `Unknown custom property "${name}": not a token or an inline custom property (src/app/ui/style.ts).`,
        });
      }
    }
  });
});

/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard'],
  plugins: [onlyModules, customProperties],
  reportNeedlessDisables: true,
  reportInvalidScopeDisables: true,
  reportDescriptionlessDisables: true,
  reportUnscopedDisables: true,
  rules: {
    // CSS Modules classes are read from TypeScript (styles.searchTrigger), so camelCase.
    'selector-class-pattern': ['^[a-z][a-zA-Z0-9]*$', { message: 'Expected class selector "%s" to be camelCase' }],

    'mockdraftable/css-modules-only': true,
    'mockdraftable/custom-properties': true,

    // One class per selector, styling its own element.
    'selector-max-class': 1,
    'selector-max-compound-selectors': 1,
    'selector-max-combinators': 0,
    'selector-max-type': 0,
    'selector-max-id': 0,
    'selector-max-attribute': 0,
    'selector-max-universal': 0,
    'selector-pseudo-class-disallowed-list': ['global', 'local', 'root', 'scope', 'host', 'is', 'where', 'has', 'not'],
    'at-rule-disallowed-list': [
      'import',
      'layer',
      'page',
      'property',
      'counter-style',
      'namespace',
      // Deprecated or draft: CSS Modules @value (Lightning CSS rejects it) and @custom-media.
      'value',
      'custom-media',
    ],

    // Catch typos the build would silently pass through.
    'property-no-unknown': [true, { ignoreProperties: ['composes'] }],
    'declaration-block-no-duplicate-properties': true,
    'block-no-empty': true,
    'no-invalid-position-at-import-rule': true,
  },
};
