# MockDraftable

NFL combine measurables, percentiles and player comparisons, at
[mockdraftable.com](https://www.mockdraftable.com).

This is the 2026 rewrite of [mockdraftable-web](https://github.com/marcusdarmstrong/mockdraftable-web):
TypeScript, React Server Components on Vite, Cloudflare Workers, and modern
platform HTML and CSS Modules in place of Bootstrap, Redux and hand-rolled browser plumbing.

## Architecture

```
            offline (Node)                                   online (Cloudflare Worker)
┌──────────────────────────────────┐                ┌──────────────────────────────────────┐
│ D1: normalized tables + views    │◀── queries ────│ search, typeahead, legacy redirects  │
│   t_player, t_measurement, ...   │                │                                      │
│   v_player_position, v_roster,   │                │                                      │
│   v_best_measurement             │                │                                      │
│        │ wrangler d1 export      │                │                                      │
│        ▼                         │                │                                      │
│ scripts/materialize.ts           │── publish ────▶│ KV "DATA": meta, player/…, stats/…   │
│   src/domain/* (TS-only logic)   │                │   player pages, position stats       │
└──────────────────────────────────┘                └──────────────────────────────────────┘
```

The site is read-only: it serves only GET/HEAD and has no accounts or
logins. All data entry happens offline, through the CLI scripts that write D1
(`import-csv`, `migrate-pg-to-d1`) and then materialize and publish to KV.

Each domain rule has exactly one implementation, in whichever language suits it:

- **SQL** (views in `migrations/`, over the normalized tables): which positions a
  player counts toward (`v_player_position`: the key-prefix hierarchy, ATH, and
  EDGE for DEs and 3-4 OLBs), who's listed (`v_roster`), and each player's best
  result per drill (`v_best_measurement`). The Worker's search and typeahead
  queries (`src/data/queries.ts`) and the materializer both read these views.
- **TypeScript** (`src/domain`, run only by the materializer): primary position,
  percentiles, comparable players and position statistics. Those need
  ordering rules, all-pairs comparisons or sorted distributions, which SQL
  expresses poorly.

D1 holds only normalized data: the source tables (same names as the old Postgres
database) plus two reference tables, `t_position` and `t_measurable`, which mirror
`src/domain/positions.ts` and `measurables.ts`. `test/sql.test.ts` fails if they
drift apart.

**KV** holds what the materializer computes in TypeScript:

| Key                | Contents                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `player/<id>`      | player, primary position, best measurements, percentiles at **every** position, top-10 comparisons at each eligible position |
| `comparisons/<id>` | top-10 comparisons (player ids and scores) at every other position with a roster                                             |
| `stats/<pos>`      | count/mean/stddev per measurable (position pages)                                                                            |
| `meta`             | positions with listed players                                                                                                |

`publish` overwrites records in place and deletes the ones the build no longer
has (removed players). It isn't atomic: the Worker lets the edge cache each
record for an hour, so a publish reaches every location within an hour, and
in the meantime a page can combine records from before and after it. The
data changes a handful of times a year, so that's accepted. Rolling back means
rebuilding from the previous data.

At request time:

- **Player pages** are one KV read. Players imported since the last publish
  fall back to their D1 row, with a note that
  their numbers arrive with the next publish.
- **Search** is one D1 query (a few ms) for the page of players, plus parallel
  KV reads of those players' records for spark-graph percentiles and position
  badges. Search reflects live data, so new players appear immediately, without
  a badge or graph until the next publish. **Typeahead** works the same way.
- **The Worker never computes a percentile or a comparison.** A player viewed
  at a position they aren't listed at (say, a WR compared against slot
  receivers) reads that position's comparison ids and scores from
  `comparisons/<id>`, then the compared players' records. That used to be a
  nearest-neighbor scan of the position's roster from D1, which read hundreds
  of thousands of rows a view through the views and was nearly all of D1's cost.

- **Rendering** uses `@vitejs/plugin-rsc` with `@cloudflare/vite-plugin`. The RSC
  and SSR environments both run in the Worker. Pages are server components.
  Only interactive pieces (typeahead, search filters, the `s` shortcut, copy
  buttons) ship JS to the browser, about 80KB
  gzipped in total, compared with the old 1.4MB bundle.

### Source layout

```
src/domain/      pure TS: positions, measurables, percentiles, comparisons (materializer; types shared)
src/data/        KV record schema, D1 queries + checked row readers (shared by Worker, scripts, tests)
src/server/      Worker-only: KV/D1 data access
src/framework/   RSC / SSR / browser entries (incl. Navigation API client router)
src/app/         router, pages, server components, client components (src/app/client), each with a colocated *.module.css
src/app/ui/      shared primitives (Button, PositionChip, Table, Alert, …) and design tokens (tokens.module.css)
scripts/         materialize, publish, import-csv, migrate-pg-to-d1
migrations/      D1 schema, reference tables, and the SQL-owned rules (views)
test/            unit tests, incl. the views and queries against SQLite built from migrations/
```

### Styling

Every stylesheet is a CSS Module next to the component that uses it, and there
are **no global style rules of any kind**: no reset, no `:root`, no element
selectors. Each component styles exactly the elements it renders, and shared
looks are components (`Button`, `PositionChip`, `Table`, …) rather than shared
class names. The one global stylesheet, `src/app/ui/fonts.css`, holds only
`@font-face` rules, which register fonts without selecting or styling
anything; `Root` imports it for its side effect.

- **One class per selector.** A selector targets a single class on the element
  being styled, optionally with pseudo-classes or pseudo-elements on it
  (`&:hover`, `&::backdrop`, `&:focus-visible::-webkit-slider-thumb`). No
  descendant/child/sibling combinators, element, id, attribute or universal
  selectors, `:global`, `:root`, `:has`/`:is`/`:where`/`:not`, or `@import`/
  `@layer`. Stylelint enforces all of this (`stylelint.config.mjs`), including
  that every other stylesheet is a `*.module.css` and that `@font-face`
  appears only in `fonts.css`, and rejects unknown properties.
- **State is chosen in TypeScript.** `aria-current`, selected tabs and the like
  pick a class with `cx(...)`; they're never matched with attribute selectors.
  Per-element colors (a position's color) are set as an inline custom property
  on that element (`--pos-color`) and read by its own class.
- **Tokens are custom properties declared once.** `src/app/ui/tokens.module.css`
  declares them on a `.tokens` class that `Root` puts on `<html>`, so every
  element inherits them (`color: var(--color-text)`). Custom properties aren't
  scoped by CSS Modules, so Stylelint allows declaring them only in that file,
  and every `var()` must name a token or one of the properties components set
  inline from TypeScript (`inlineCustomProperties` in `src/app/ui/style.ts`,
  which also types React's `style` prop, so a typo fails on either side).
  Breakpoints are written literally (`@container (width >= 48rem)`); CSS
  Modules `@value` is deprecated and `@custom-media` is still a draft, so
  Stylelint rejects both.
- **Class names are typed.** `npm run typecheck` (and the dev server, on save)
  generates a gitignored `*.module.css.d.ts` per module listing exactly its
  classes, so `styles.nmae` is a type error.
- **Don't combine classes from different modules that set the same property:**
  which one wins would depend on stylesheet order. Within a module, later rules
  win as usual.

CSS is compiled by [Lightning CSS](https://lightningcss.dev) (Vite's `css.transformer`), which
also lowers modern syntax for the supported browsers and minifies. Production class names are
`<file hash>_<class>`; in dev they read `Module-module__class`.

### Module-scope state

Modules in the browser live as long as the page, but in the Worker they live as
long as the isolate and are shared by every request it serves. So every value
created at module scope in `src/` states its lifetime with
[`lifetimes`](https://github.com/marcusdarmstrong/lifetimes), and oxlint enforces
it through `@lifetimes/eslint-plugin` (loaded via `scripts/lint/lifetimes-plugin.mjs`):

- **`readOnly`** for constant data (position and measurable tables, lookup maps).
  It deep-freezes the value, so mutating it throws.
- **`requestLocal`** for anything one request should reuse. The Worker's `fetch`
  runs inside `runInRequestScope`. Only code in the RSC environment can use it:
  the SSR environment bundles a separate copy of `lifetimes`.
- **`unsafeSingleton`** and **`unsafeGlobalEffect`** for state that's meant to
  live as long as the module: in practice, browser-only state (the router's
  bookkeeping, the typeahead's results) and startup side effects.

`vite.config.ts` points the Worker's environments at the `AsyncLocalStorage`
build of `lifetimes`, which its exports map offers only under the `node`
condition. `scripts/` and `test/` are exempt; they're short-lived processes.

### Static assets

Images and fonts live in `src/app/assets/` and are imported (from TypeScript,
or by `url()` in CSS), so every built URL is content-hashed:
`/assets/<name>-<hash>.<ext>`, like the JS and CSS bundles. Changing a file
changes its URL, so a cached copy can never be served stale. `vite.config.ts`
sets `assetsInlineLimit: 0` so small files are emitted too rather than inlined
as `data:` URLs into every page. `public/` holds only `favicon.ico`, which
clients request by its fixed path.

### Platform features replacing old hacks

| Before                                                                                                            | Now                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Redux store hydrated from `window.INITIAL_STATE`, URL ⇄ state router                                              | Server components; the URL is the state                                                                                                               |
| `<Link>` dispatching actions, `Page` component calling `history.pushState`, `popstate` handler, `window.scrollTo` | Navigation API intercepts every same-origin navigation (links, GET forms, back/forward) and handles scroll and focus                                  |
| Modal component, `modalType` state, backdrop `<div>`                                                              | An `Overlay` component owning its trigger and popover (Popover API: Esc, light dismiss, `::backdrop`; opens without JS)                               |
| `redux-shortcuts`/Mousetrap                                                                                       | A `shortcut` prop on the overlay that consumes it                                                                                                     |
| `multi-slider`                                                                                                    | two native `<input type=range>` on a shared track                                                                                                     |
| Search filter actions                                                                                             | Controls that navigate to the next search URL; sort and pages are plain links                                                                         |
| `isomorphic-fetch`, `lodash`, `md5`, `hsl-to-hex`, `parseUrl`                                                     | `fetch`, built-ins, WebCrypto, CSS `hsl()`, `URLSearchParams`                                                                                         |
| Bootstrap 4 beta + Sass, one global stylesheet, fixed-position bars with margin offsets                           | CSS Modules colocated with each component (see [Styling](#styling)); nesting, container queries, sticky positioning, `color-mix()`, `@starting-style` |
| `padding-bottom: 100%` aspect-ratio trick, `text-shadow` text outlines                                            | `aspect-ratio`, SVG `paint-order`                                                                                                                     |
| Hard-coded `2026` in the year slider and footer (bumped every year)                                               | Draft year range comes from the data; the footer year is computed                                                                                     |

## Local development

Requires Node via [nvm](https://github.com/nvm-sh/nvm) (`.nvmrc` pins the current LTS, 26).

```sh
nvm install && nvm use
npm ci

# Create the local D1 database and load data into it. Either migrate from a
# Postgres database (read-only SELECTs):
npm run db:migrate -- --local
DATABASE_URL=postgres://... npm run db:migrate-from-pg     # writes .data/pg-export.sql
npx wrangler d1 execute DB --local --file .data/pg-export.sql

# Materialize and publish to local KV, then start the dev server.
npm run data:build -- --local
npm run data:publish -- --local
npm run dev
```

The old repo's `test-data.dump` (a 2017 snapshot) works as a development
source: restore it into any Postgres with `pg_restore --no-owner`, then
migrate as above.

Other commands:

- `npm run check`: typecheck, lint, format check and tests (about 2s; run before pushing)
- `npm run lint` / `lint:fix`: [oxlint](https://oxc.rs/docs/guide/usage/linter), including type-aware
  rules (via `oxlint-tsgolint`) and the React, hooks, jsx-a11y, import and promise plugins; then
  [Stylelint](https://stylelint.io) for the [styling rules](#styling)
- `npm run typecheck`: generates CSS Module class types (`npm run css-types`), then runs `tsc`
- `npm run format` / `format:check`: [oxfmt](https://oxc.rs/docs/guide/usage/formatter), Prettier-compatible,
  with import sorting
- `npm run build`, `npm run preview`: production build, served by local workerd

Both tools have editor support through the Oxc language server (the "Oxc" extension for VS Code and similar).

## Combine season

```sh
# Dry run: plans against a snapshot of the target DB, prints the changes, writes .data/import-*.sql
npm run db:import-csv -- --remote --year 2027 --source 1 combine.csv
# Sheets split by position, without a position column:
npm run db:import-csv -- --remote --year 2027 --source 1 --position QB qbs.csv
# Apply. New players are searchable immediately; publish to compute their
# percentiles and comparisons.
npm run db:import-csv -- --remote --year 2027 --source 1 combine.csv --commit
npm run data:build -- --remote
npm run data:publish -- --remote
```

Sources: 1 = NFL combine, 2 = pro day, 3 = other weigh-in. The importer
understands both the old normalized headers (`name,school,position,height,…`)
and common sheet headers (`NAME:`, `Hand Size`, `40 Yard Dash`, …), and
re-running the same file is a no-op.

## Production setup (one time)

```sh
npx wrangler login
npx wrangler d1 create mockdraftable           # put database_id in wrangler.jsonc
npx wrangler kv namespace create DATA          # put id in wrangler.jsonc

npm run db:migrate -- --remote
DATABASE_URL=<heroku postgres url> npm run db:migrate-from-pg
npx wrangler d1 execute DB --remote --file .data/pg-export.sql
npm run data:build -- --remote && npm run data:publish -- --remote
npm run deploy
```

The `mockdraftable.com` zone is on Cloudflare. `npm run deploy` attaches
`www.mockdraftable.com` and `mockdraftable.com` to the Worker as Custom Domains
(`routes` in `wrangler.jsonc`), so Cloudflare manages their DNS records and
certificates. The Worker redirects the bare domain and plain HTTP to
`https://www.mockdraftable.com` (`src/framework/canonical.ts`), replacing
Namecheap's URL redirect and the old `require-https` middleware. The site is
also served at `mockdraftable.<account>.workers.dev`, without redirects, for
checking a deploy.

**Deploys** run on Cloudflare's Workers Builds, connected to this repository's
`main` branch (Workers & Pages → mockdraftable → Settings → Build):

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy --strict` (pushes to `main`)
- Non-production branch deploy command:
  `npx wrangler preview --name "$WORKERS_CI_BRANCH"` (other branches: a
  Preview named after the branch, with its own URL, updated on each push).
  Workers Builds checks out a commit rather than the branch, so wrangler can't
  find the branch name on its own and it has to be passed with `--name`. The
  `previews` block in `wrangler.jsonc` binds Previews to the production D1 and
  KV, which is safe because the Worker never writes to them.
- Build variable `NODE_VERSION=26`, matching `.nvmrc`

Both wrangler commands use what `vite build` wrote to `dist/` (it points wrangler
at `dist/rsc/wrangler.json`).

GitHub Actions only checks (typecheck, lint, format, test, build); it never
deploys. `npm run deploy` from a laptop still works for a manual deploy.

**Plan:** this needs Workers Paid ($5/mo). A publish writes one KV key per
player (≈5.7k at 2017 scale, more today), which is over the free tier's 1,000
writes/day. The data is about 135MB of KV at 2017 scale. A search
reads up to a few thousand D1 rows (one position's roster), well within D1's
included reads.

## Behavior changes from the original

All intentional and covered by `test/domain.test.ts` and `test/sql.test.ts`. I verified parity
against the original implementation run on the same data: measurements,
position stats and search results are identical, and every comparison score
that appears in both matches.

- **Percentile ties:** the original stored distributions as `Float32Array`, so
  values like 4.41s never tied with themselves and got arbitrarily nudged up or
  down. Ties are now averaged as intended. Roughly a quarter of percentiles move,
  almost all by at most ±5 (a few by 6 on sparsely measured drills).
- **Comparisons:** the original's top-10 buffer silently dropped the 11th
  player it scanned. Lists now always hold the true 10 nearest, so about 3% of
  lists swap in a closer player.
- **Default position:** players listed at both DL and LB now default to EDGE, as
  the code intended (a typo compared a function to a string). Players with
  multiple special-teams roles no longer crash materialization.
- **Special teams** sub-positions (K, P, LS…) now appear under ST in position
  pickers.
- **Swing Tackle** is now `SWT`. It used to share `ST` with Special Teams, so it
  couldn't be selected (`?position=ST` always meant Special Teams), and position
  pickers listed `ST` twice.
- **Name search** ranks exact name matches first ("luck" → Andrew Luck), then
  prefixes, then substrings, newest class first.
- **New players** (imported via the CLI) appear in search and typeahead
  immediately rather than after a restart, initially without computed data.
- **Invalid measurements:** production Postgres held one measurement stored as
  `NaN` (a 2021 pro day wingspan). The import drops non-finite measurements.
  The original included it in its wingspan statistics, which broke wingspan
  percentiles and linebacker comparisons at every position that player is
  eligible for (ATH, LB, OBLB, ILB).
- **Draft class range** in search spans listed players only; a novelty entry
  no longer stretches it back to 1967.
- **No accounts:** contributor sign-up, login and the add-player page are
  gone, and `t_user` isn't migrated. Players and measurements are added only
  through the CLI (`db:import-csv`).
- **Embeds:** comparison links open the full site in a new tab instead of
  inside the iframe. Non-embed pages now send `frame-ancestors 'self'`.
- Pagination, sort and position options are real links, so they work without
  JavaScript and can be crawled.
- Unknown positions and players return 404 rather than 500.
