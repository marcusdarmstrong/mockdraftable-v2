import { readOnly } from 'lifetimes';

import iconUrl from '../app/assets/icon.png';

const HTML_ESCAPES = readOnly(
  () =>
    new Map([
      ['&', '&amp;'],
      ['<', '&lt;'],
      ['>', '&gt;'],
      ['"', '&quot;'],
      ["'", '&#39;'],
    ]),
);

const escapeHtml = (text: string) => text.replaceAll(/[&<>"']/gu, (c) => HTML_ESCAPES.get(c) ?? c);

/** Last-resort page for errors that happen before React can render. */
export const errorPage = (message: string) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(message)}</title>
  <style>
    body { font: 2rem/1.4 system-ui, sans-serif; text-align: center; margin-top: 10vh; color: #343a40; }
    img { width: 15rem; }
  </style>
</head>
<body>
  <a href="/"><img src="${iconUrl}" alt="MockDraftable"></a>
  <p>${escapeHtml(message)}</p>
</body>
</html>`;
