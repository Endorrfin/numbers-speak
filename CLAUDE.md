# CLAUDE.md — `numbers-speak`

> **Working guide and source of truth for every session in this repo. Read this file fully before starting
> any session.** Update the *Status / progress log* (§14) at the end of each session.
> Cross‑guide rules: `../_standard/GUIDE-AUTHORING-STANDARD.md` (Tier 1, adapted for a visualization gallery —
> see §2). Upstream commission: `PROJECT-BRIEF.md`. Content plan: `CATALOG.md`. Reasoning: `docs/PLAN.md`.

## 1. Mission
**Numbers Speak / Цифри говорять** — a curated, interactive, bilingual (EN/UA) gallery of D3 data
visualizations about Ukraine and the world. Every entry can be viewed, configured, shared by URL and traced
to its sources. Quality bar: the Definition of Done in `PROJECT-BRIEF.md` §9, the architecture of
`../database guide` / `../english-guide`.

## 2. Stack & key decisions (with why)
- **Vite 8 + React 19 + TypeScript 6 (strict) + D3 7.9 (npm).** Same toolchain as the guides; D3 from npm so
  there are no CDN calls and the code is typed (`@types/d3`).
- **React owns layout and controls; D3 owns everything inside one `<svg>`.** Chart renderers are pure
  functions `render(svg, rows, options) → cleanup` (from S2), called from `useEffect`.
- **No router library** — `src/lib/hashRouter.ts`: `#/` · `#/t/<tab>` · `#/v/<id>` · `#/c/<iso>` (S3‑cp) · `#/about`, with a query
  string for filters and chart settings. Hash routing + `vite base: './'` = works under any Pages sub‑path.
- **Catalog = data.** One folder per visualization (`src/viz/<id>/meta.ts` + `index.tsx`).
  `scripts/gen-catalog.ts` writes `src/catalog/catalog.generated.ts` (eager manifests + lazy page loaders);
  `check:catalog` fails when it is stale or when a `published` entry has no CHANGELOG line that links
  `#/v/<id>` (S3‑cl). The shell never imports a page body eagerly.
- **Cards eager, manifests lazy (S3‑lz).** `gen-catalog` evaluates every `meta.ts` and writes only the card fields
  (`CARD_FIELDS` / `VizCard` / `toCard` in `types.ts`: id, title, subtitle, rubrics, chart, geo, period, tags,
  `origin.kind`, status, added, updated, related — S3‑nav) as literals (`VIZ_CARDS`); the full manifest is a lazy chunk per entry
  (`VIZ_META_LOADERS`). `CATALOG`/`getViz` return cards; `catalog/details.ts` (`useDetails`, `loadDetails`,
  `primeDetails` — cache like `useDataset`) feeds `AboutData`/`HowBuilt`, which draw period, dates, chart type, stack
  and code link at once and description, sources, licence, data files, d3 modules when the chunk arrives. Scripts and
  tests that need full manifests call `await loadCatalog()`. Initial `index` 47.6 → 25.6 kB gzip; `check:catalog`
  caps the card data at 400 B gzip per entry on average (265 now); `test-catalog-split.ts` guards that nothing outside
  `src/viz/<id>/` imports a `meta.ts` and that no description/source URL lands in the generated file. `meta.ts` stays
  the one file the author writes; in `npm run dev` a Vite plugin re‑runs `gen-catalog` on any `meta.ts` change.
- **Card previews are data too (S3‑th).** `src/viz/<id>/preview.ts` = pure `preview(dataset) → CardPreview`
  (contract + validator `src/catalog/preview.ts`, helpers `previewKit.ts`), run at build time by
  `scripts/gen-previews.ts` into `src/catalog/previews.generated.json` (committed; numbers + format ids only,
  text formatted at render time, so the file does not depend on the build machine's ICU). `check:catalog`
  fails when it is stale, when a published entry has no preview, or over 12 kB gzip (now 3.4 kB). Rows are
  chosen by rank (top N / extremes), never by a country code — a test rejects `'UA'`‑style literals in
  `preview.ts`; ≤ 3 flags per card. No preview → the card falls back to `ChartGlyph`.
- **Country facts are data too (S3‑cp).** `src/viz/<id>/facts.ts` = pure `facts(read) → FactTable[]` on the entry's own
  parsers and ranking functions (contract + validator `src/catalog/facts.ts`, helpers `factKit.ts`; `FACT_ORDER` places
  every table on the page), run by `scripts/gen-facts.ts` into `public/data/country-facts.json` (committed; every
  country, numbers + format ids only; 29.5 kB gzip, budget 48 kB; fetched only by the profile page). `check:catalog`
  fails when it is stale. The profile `#/c/ua` (`components/country/`, pure logic `lib/profile.ts`) is public for
  Ukraine only (`PROFILE_CODES` in `lib/home.ts`; other codes → 404); phase 2 opens other countries without new data.
  No `'UA'`‑style literals in `facts.ts` (test); every page with `CountryFocus` must have a `facts.ts` (test).
- **“See also” (S3‑nav).** Every visualization page ends with 3 gallery cards (`components/viz/Related.tsx`, the
  gallery's `VizCard` + `card-grid`): `meta.related` (≤ 3 published ids, the author's order; `check:data` rejects
  self, unknown, non‑published, repeats) first, then `relatedFor` in `catalog/related.ts` fills by 2 × shared rubrics +
  shared tags without the generic `countries`/`ranking`/`world`. Drawn from the eager cards — no wait for the manifest.
  `related` is a card field (+0.27 kB gzip on `index`). A new entry: give it `related`, and consider adding it to the
  picks of its neighbours (old entries never see a new one otherwise — the score only fills gaps).
- **Bilingual at the data layer:** `Localized {en, uk}` everywhere; `check:data` rejects empty strings.
- **Anonymous page counts (S3‑an) — the one runtime third party.** `src/lib/analytics.ts` (own client, not
  GoatCounter's count.js — that counts `location.pathname`, has no DNT/GPC check, logs warnings, can `alert()`):
  `App` calls `trackPageview(path)` in an effect keyed on the router **path** (a query‑only change is never a
  page), the request goes at idle time (`requestIdleCallback`, else a 1 s timeout; waits out a prerender) as one
  `sendBeacon` POST to `GOATCOUNTER_COUNT_URL` (`lib/links.ts`, site code `numbers-speak`, public), a detached
  pixel only if the beacon is not queued; no retries, every failure silent. Sent: `p` (`/#/`, `/#/t/<tab>`,
  `/#/v/<id>`, `/#/about`, `/#/404` — unknown id or a draft outside dev = 404), `t` (EN title), `r` (external
  referrer, first view only), `s` (screen width), `rnd`; never `q`. Not counted: dev, any host but `COUNT_HOSTS`
  (`endorrfin.github.io`, https — so localhost, LAN, forks and previews never count), `navigator.webdriver`,
  `headless`/`jsdom` UA, DNT, GPC, the owner flag `#/about?no-count=1` (`=0` clears; About shows a line only in
  that browser). Stays in the initial chunk (≈ 0.85 kB gzip): a lazy `analytics-*.js` chunk could be ad‑blocked →
  `vite:preloadError` → `chunkReload` would reload the visitor's page.
- **Deviation from the guides' Tier‑1 content model:** no `Section → Module → Topic → Block`; the unit is a
  visualization entry (`VizMeta`). Candidate for a "Tier 3 — Visualization gallery" section in `_standard`
  (phase P6).

## 3. Repo layout
```
src/
  main.tsx · App.tsx · vite-env.d.ts
  catalog/     types.ts (VizMeta contract + VizCard, S3‑lz) · rubrics.ts (tabs + facet labels) · index.ts (lookups,
               loadCatalog) · details.ts (lazy full manifests, S3‑lz)
               filter.ts (pure filtering, unit‑tested) · related.ts (“See also” picks, S3‑nav) · catalog.generated.ts (GENERATED)
               preview.ts (CardPreview contract + validator) · previewKit.ts (build‑time helpers) ·
               previews.ts (lookup) · previews.generated.json (GENERATED, S3‑th) ·
               facts.ts (country-facts contract + FACT_ORDER) · factKit.ts (S3‑cp)
  viz/<id>/    meta.ts (manifest) · index.tsx (page body, default export) · data.ts (types, parser,
               validateDataFile) · state.ts (URL state ↔ params) · preview.ts (card preview, S3‑th) ·
               facts.ts (country rankings for #/c/ua, S3‑cp)
  charts/      renderRankedBar.ts (pure renderer) · RankedBar.tsx (wrapper) · renderYearChart.ts ·
               YearChart.tsx (S3‑bd) ·
               renderButterfly.ts · Butterfly.tsx (S3‑bdd) · renderWaffle.ts · Waffle.tsx · renderStrip.ts · Strip.tsx ·
               tooltip.ts (S3‑tl) · renderBarRace.ts · BarRace.tsx (S3‑br) · renderTimeSeries.ts · TimeSeries.tsx ·
               renderStackedRows.ts · StackedRows.tsx (S3‑aa) · renderScatter.ts · Scatter.tsx · renderSwarm.ts ·
               Swarm.tsx · renderDumbbell.ts · Dumbbell.tsx · renderPointMap.ts · PointMap.tsx (S3‑re) · renderLanes.ts · Lanes.tsx · renderSpans.ts · Spans.tsx · renderMilestones.ts ·
               Milestones.tsx · renderTree.ts · Tree.tsx (S3‑ai2) ·
               scatterZoom.ts (S3‑ai1) · hooks.ts · palette.ts
  components/  layout/ (TopBar, Footer) · catalog/ (CatalogPage, FilterBar, VizCard, CardPreview + previewFormat — S3‑th)
               viz/ (VizPage, AboutData, Related — S3‑nav, Pager — S3‑fx; Finder · FocusPicker · CountryFocus · focusText — S3‑uf) ·
               pages/ (AboutPage, NotFound) · country/ (CountryPage, text, factFormat — S3‑cp) · AppStateProvider.tsx
  i18n/        lang.ts · LangProvider.tsx · ui.ts
  lib/         hashRouter.ts · appState.ts · format.ts · utils.ts · countries.ts (ISO → name, flag URL) ·
               regions.ts (M49 enum) · dataset.ts (validators) · useDataset.ts · paginate.ts (+ pageRanges) ·
               analytics.ts (GoatCounter page counts, S3‑an) · links.ts (external URLs + counter endpoint) ·
               focus.ts (`?focus=` / `?cities=` lists, default highlight, Finder jump — S3‑uf) ·
               home.ts (HOME_CODE, PROFILE_CODES — shell‑safe) · profile.ts (one country across fact tables — S3‑cp)
  theme/       tokens.css · global.css · components.css
public/        favicon.svg · .nojekyll · data/<id>/*.json · data/country-facts.json (GENERATED, committed, S3‑cp) · flags/ (GENERATED by sync:flags, gitignored) ·
               og/<id>.webp (OG share images, S5 — gallery cards use data previews, S3‑th)
data-raw/      <id>/ raw files + prep.ts + README.md · _shared/m49.ts · _shared/numbeo.ts (Numbeo names → ISO,
               S3‑re) · _shared/world-atlas-land-110m.json + LICENSE (Natural Earth land, S3‑re) (committed, not deployed)
scripts/       gen-catalog.ts · gen-previews.ts (S3‑th) · gen-facts.ts (S3‑cp) · check-catalog.ts · check-data.ts · prep.ts · sync-flags.ts · run-tests.ts ·
               test-*.ts (incl. jsdom render tests) · smoke.ts · css-stub-hooks.mjs ·
               lib/ (viz-folders.ts · changelog.ts — the CHANGELOG check, S3‑cl · previews.ts — build/round/budget, S3‑th)
_examples/     legacy D3 pages being ported (gitignored — never committed)
.github/       workflows/deploy.yml · dependabot.yml
```

## 4. Content / data model (the contract)
`src/catalog/types.ts` is authoritative. Summary:
- `VizMeta`: `id` (kebab = folder = slug) · `title` / `subtitle` / `description` (`Localized`) ·
  `rubrics` (non‑empty; first = primary tab) · `chart` (`ChartKind`) · `geo` · `period?` · `tags` ·
  `languages` (languages the legacy data/labels exist in) · `sources[]` (`title`, https `url`, `retrieved`
  YYYY‑MM‑DD) · `origin` (`original` or `adapted` with title/url/licence) · `data[]` (files under
  `public/data/<id>/`) · `status` (`draft` | `soon` | `published`) · `added` / `updated` (YYYY‑MM‑DD) ·
  `d3Modules?` (for "How it's built") · `related?` (≤ 3 published ids for “See also”, S3‑nav).
- Visibility: `draft` only in dev; `soon` and `published` everywhere. "New" = the `NEW_MAX` (4) most recently
  added visible entries with `added` ≤ 30 days ago (`newIds` in `catalog/filter.ts`; one set for badges and the New tab — S3‑nw).
- Data rules: numbers as numbers, ISO 3166‑1 alpha‑2 codes (names via `Intl.DisplayNames` + short
  overrides in `lib/countries.ts`; flags from `flag-icons` copied to `public/flags/`), regions = UN M49 enum
  derived from the code at prep time, derived values (rank, share) computed at runtime, retrieval dates
  recorded. One parser per dataset (`data.ts`) runs in prep, `check:data` and the browser.

## 5. Catalog
35 entries in 5 tabs (#35 `taxes` published in S3‑tx) — see `CATALOG.md` (authoritative). Waves: P2 golden → P3 MVP (16) → P4 full (30);
`births-deaths-ua` (#31, S3‑bd) and `births-deaths-per-day` (#5, S3‑bdd) shipped out of wave as priorities;
`oil` (#32, S3‑oil), `electricity` (#33, S3‑el) and `ai-models` (#34, S3‑ai, published in S3‑ai2) added on the owner's request.

## 6. Charts & interactivity
Chart kit: `RankedBar` (S2) · `YearChart` (S3‑bd: lines, gap fills, areas, bars, mirrored bars, period bands,
notes over consecutive years — the `LineSeries` slot) · `Butterfly` (S3‑bdd: back‑to‑back bars, one shared
scale, tinted/outlined rows) · `Waffle` (S3‑tl: unit grid, blocks end to end, direct labels) · `Strip` (S3‑tl:
one 100 % bar, labels below) · `BarRace` (S3‑br: one frame per call, keyed rows slide in/out from below the
last slot, fixed layout for the whole race, big year ticker; the page owns the clock — Play/Pause, year slider,
‹ › year steps) · `TimeSeries` (S3‑aa: calendar buckets — day · week · month · year — on a UTC time scale, stacked
panels sharing the time axis instead of a second y‑axis, stacked segments with an optional hatch texture, partial
buckets drawn lighter, bands per panel, lines with null gaps, one hover layer across panels) · `StackedRows` (S3‑aa:
ranked horizontal bars split into segments, date + sub‑label column; opt‑in `emphasis` since S3‑el) · `Lanes` (S3‑ai1: events on
labelled lanes over a UTC axis, same‑day dots dodged, labels merged "first +n", overview strip + d3-brush that reports the span
on drag end; no selection over the whole span) · `Scatter` opt‑in `segments` + `zoom` (S3‑ai1; gestures in `scatterZoom.ts`:
Ctrl/⌘ + wheel or pinch, a plain wheel scrolls the page, one finger scrolls until zoomed; without the options the SVG is
byte‑identical) · `Spans` (S3‑ai2: Gantt rows of stretches + a thin secondary strip + a total bar per row, one dated
marker) · `Milestones` (S3‑ai2: dated figures on a log axis, point shape = measure, a line only inside one series) · `Tree`
(S3‑ai2: d3-hierarchy tidy tree, one column per depth, caller cuts the forest, labels fitted + `<title>`) · one‑offs (S3‑ai4:
`ai-models` G “Then and now” — HTML rows + tiny bars, no chart core). Every chart:
responsive width (ResizeObserver; labels stack above bars < 560 px), `role="img"` + a label that states the
view, keyboard‑operable controls, a **table view** (the keyboard / screen‑reader path; tooltips are
pointer‑only, text‑only), `prefers-reduced-motion` → no transitions, all settings in the URL query with
defaults omitted. Renderer contract: `render(svg, rows, options) → cleanup`, joined by key, idempotent.
**`RankedBar` reference (S3‑tx):** opt-in `reference: { value, label }` draws one dashed line (an average) across the rows,
under no pointer, with a `<title>`; the domain reaches it. Without it the SVG is byte‑identical (28 fixtures).
**`RankedBar` baseline (S3‑fx):** bars start at 0 unless an entry passes `baseline` — only a scale whose floor is part
of its definition, taken from the entry's `data.ts` (GPI: `SCORE_MIN` = 1 on the 1–5 scale), never the data minimum
(the smallest bar would vanish). With a baseline the first tick is the baseline (`axisTicks`: ticks closer than 28 px
to it are dropped) and `axisLabel` draws one line above the ticks (+16 px axis height only when set). Without the
options the SVG is byte‑identical to the pre‑S3‑fx renderer (checked against it on 28 fixtures). The domain is still
per page: `[baseline, largest value on the page]`.
**Paging:** every paged ranking uses `components/viz/Pager.tsx` (the whole "Rows" field, ‹ select ›) with labels from
`pageRanges(total, size)`; the select is never narrower than its longest label (`--pager-ch` × 1ch + 3rem, tabular
digits) and the field never shrinks (`.controls .field-pager { flex: 0 0 auto }`) — on a narrow row it wraps.

## 7. Theme / brand
Dark editorial by default, light mode available (`data-theme` on `<html>`, resolved before first paint in
`index.html`). Tokens in `theme/tokens.css`. Fonts: Fraunces (display) · Inter · JetBrains Mono. Chart
colours are CSS variables (`--c-region-*`, `--chart-*`) per theme. The region palette is validated
**all‑pairs** for colour‑vision deficiency in both themes (`charts/palette.ts`), so there is no separate
"colour‑blind" setting; text never wears a data colour.

## 8. Internationalization
EN first, UA second; technical terms stay English. `i18n/ui.ts` holds chrome strings; manifests hold entry
strings. Language persists in `localStorage` (`numbers-speak.lang`); theme in `numbers-speak.theme` (both are
written on first load, not only on a toggle). `numbers-speak.no-count` exists only in the owner's browser (S3‑an).

## 9. Deliverables
The site · bilingual `README.md` · this file · `CATALOG.md` · `PROJECT-BRIEF.md` · `docs/PLAN.md` ·
`CHANGELOG.md` (from the first published entry).

## 10. Conventions
- TypeScript strict + `noUnusedLocals/Parameters`, `verbatimModuleSyntax`, `erasableSyntaxOnly`; ESLint clean.
- Content only in `src/viz/*`, `public/data/*`, `data-raw/*`; never hand‑edit `catalog.generated.ts` or `dist/`.
- Mark in‑code edits `// CHANGED (SN):`.
- **User working rules:** (1) specific, not generic; (2) brief "why"; (3) describe the change + why before
  doing it; (4) `// CHANGED:` markers; (5) lint‑aware; (6) reliability/security/best practice first;
  (7) ask when unclear; (8) don't just agree — challenge.
- **Session summary:** (1) what was done; (2) branch (`sN-short-topic`, later `viz/<yyyy-mm>-<id>`) +
  commit title `📊 Numbers Speak SN: …` + description; (3) challenges/questions. The owner commits.

## 11. Deploy
`.github/workflows/deploy.yml`: on pull requests → typecheck → lint → check:catalog → check:data → test →
smoke → build (no deploy); on push to `main` → the same gates, then upload `dist` and deploy to Pages.
Current action majors (Node 20 is removed from GitHub‑hosted runners on 2026‑09‑23). Dependabot keeps npm and Actions
current. **Agent sessions never push.**

## 12. Gotchas / constraints
- Never `npm install` or run git in the live folder from the agent sandbox (native macOS binaries, `.git`
  locks — even a plain `git status` leaves `.git/index.lock` behind — S3‑aa3 and S3‑rb both did). Verify in a scratch copy;
  build into `dist-sN` if `unlink` is blocked. For a change list, rsync the repo *with* `.git` to a scratch folder
  and run `git status` there.
- Device shell: every call runs in its own PID namespace — a `nohup … &` job dies when the call returns. Run
  `npm ci` in the foreground (≈ 3 s with the npm cache; `timeout 170`).
- `_examples/` is gitignored — do not import from it at runtime; copy data through `data-raw/` prep scripts.
  `vite.config.ts` limits the dependency scan to `index.html` (legacy HTML there broke `npm run dev`).
- **Case-insensitive file systems** (the owner's Mac): two modules in one folder must never differ only in
  case (`RankedBar.tsx` + `rankedBar.ts` broke `tsc` on macOS while Linux CI passed). Renderers are named
  `render<Chart>.ts`; `scripts/test-filenames.ts` enforces the rule.
- The agent sandbox cannot reach api.worldbank.org; data refreshes are owner steps (see `data-raw/<id>/README.md`).
- `catalog.generated.ts` is committed (typecheck needs it); `predev`/`prebuild` regenerate it; `check:catalog`
  guards staleness. Adding a visualization = new folder + `npm run gen:catalog`.
- **Since S3‑lz the generated file holds card literals**, so *any* edit of a card field in `meta.ts` (title, tags,
  status, dates…) makes it stale — `verify` / `predev` / `prebuild` / the dev plugin regenerate it; commit it with the
  manifest. `CATALOG` in scripts is cards only: a check or test that reads `description`, `sources`, `data` or
  `d3Modules` must use `await loadCatalog()` (or import the entry's `meta.ts`). A shell file that imports a `meta.ts`
  fails `test-catalog-split` (it would pull every description back into the initial chunk).
- `previews.generated.json` likewise (S3‑th): regenerated automatically by `npm run prep` (after a successful
  prep), `verify` (first step, together with `gen:catalog`), `predev` and `prebuild` — commit it together with the
  data. CI runs the gates step by step (not `verify`), so a JSON left uncommitted still fails `check:catalog` there
  (only a hand edit of `public/data` committed without prep or verify can reach CI stale). It is imported by the
  shell, so it counts against the initial bundle (budget 12 kB gzip).
- `public/data/country-facts.json` (S3‑cp) follows the previews: `gen:facts` runs in `prep`, `verify`, `predev`, `prebuild`;
  commit it with the data — CI's `check:catalog` fails when it is stale.
- Playwright cannot download a browser in the device VM; screenshots of a scratch build go through the cloud
  sandbox (tar the build into the gitignored `dist-*/`, stage it, serve it there).
- The SSR smoke runs under `tsx` (no Vite): keep `import.meta.env` access optional (`import.meta.env?.DEV`).
- The device bridge rejects very long commands (`spawn E2BIG`): write big files in parts (`cat >` then `cat >>`).
- **WebKit (Safari, every iOS browser) and in‑flow inline SVG:** a `width:100%` SVG inside a grid/flex item can
  count with its default 300 px intrinsic width and widen the track (S3‑th: card values pushed off the card on
  iPhone; Chromium was fine). Put decorative SVG absolutely inside a sized box and give grids `minmax(0, 1fr)`.
  Playwright here has Chromium only — check Safari (Responsive Design Mode) or an iPhone by hand.
- **Content‑sized flex fields (S3‑fx):** `.field select { width: 100% }` inside a field that sizes to its content
  (`flex: 0 0 auto`) resolves against the field's own intrinsic width — the select grew to the whole pager and pushed
  the › button out of the row (768 px). Reset `width: auto` there and set a `min-width` instead.
- `Intl` month abbreviations differ between ICU versions (`Sep` / `Sept` in en‑GB): tests match both.
- **Page counter in tests (S3‑an):** headless Chromium sends `HeadlessChrome` in its UA and
  `navigator.webdriver = true`, so the built site never counts under Playwright — an e2e check of the counter
  needs a desktop `userAgent` in the context + `webdriver` overridden to false, and the site served under
  `https://endorrfin.github.io/numbers-speak/` (Playwright `route` → `dist/`), since other hosts never count.
  A blocked or failed beacon still makes Chrome log `Failed to load resource: net::ERR_…` — the browser's
  network log, not a page error; the page itself raises nothing.
- A custom domain for the site = add it to `COUNT_HOSTS` (`lib/links.ts`), or nothing is counted there.
- **Numbeo's free monthly page limit (S3‑re):** its price-ranking pages (`city_price_rankings`, `prices_by_city`) lock
  for free users after a few views a month ("Access Restricted — Monthly page limit reached", reset on the 1st); reads
  from the in-app browser on the owner's computer count too. Never open Numbeo from the agent — the owner copies once.
- **The device bridge decodes `\uXXXX` inside commands (S3‑re):** a `\uFEFF` typed in a heredoc landed as a literal BOM
  (ESLint `no-irregular-whitespace`). Write such characters as `charCodeAt(0) === 0xfeff` / `String.fromCharCode(…)`.
- **Page‑only d3 modules (S3‑ai1):** Vite 8 bundles with Rolldown, which places a module by *reachability*: the `d3`
  umbrella is imported by every page, so `brushX` imported *through* it landed in a shared chunk (or, with the umbrella in
  the manual `d3-vendor` group, inside d3-vendor: +6.4 kB gzip for every page); a manual `d3-interact` group pulled
  d3-selection & co. in. What works: import d3-brush / d3-zoom (and d3-hierarchy in S3‑ai2) **from their own packages**
  (declared in package.json), leave them unassigned (`PAGE_ONLY_D3` in vite.config.ts), and mark the umbrella free of side
  effects (`treeshake.moduleSideEffects`). Check after a build: `grep -l __zoom dist/assets/*.js` names the page chunk only.
- **A lazy chunk importing a main‑chunk module (S3‑ai4):** angle G importing `insights.ts` (or a new `events.ts`) made
  Rolldown split `data.ts` + `text.ts` out of `ai-models` into a shared `data-*.js` (+1.8 kB gzip on the default angle);
  importing `data.ts` itself does not. Shared helpers a lazy angle needs go into `data.ts` / `text.ts`; after a build check
  that no new `data-*.js` sits next to the page chunk.
- **Lazy angles inside a page (S3‑ai2):** `ai-models` loads C · D · E with `React.lazy` (own chunks, the default angle stays
  ≤ 30 kB gzip). SSR smoke renders a `Suspense` fallback for a lazy angle on the first pass — smoke renders each once, awaits
  the module imports and a timer tick, then checks; a new lazy angle needs the same warm‑up.
- macOS screenshot names contain U+202F before AM/PM — stage them through a copy with a plain name (in `dist-*`).
- **Keep d3-geo and d3-delaunay out of the site (S3‑re):** `manualChunks` puts every d3 module a page uses into the
  shared `d3-vendor` chunk, so one page importing them grew it by ~37 kB for every chart page. `renderPointMap.ts`
  writes Equal Earth out (a test pins it to d3-geo's `geoEqualEarth`) and the point charts snap the pointer with a
  linear scan (`nearestPoint`, a few hundred dots). d3-geo stays in prep scripts and tests only.
- **A `<datalist>` puts every option into the SSR HTML (S3‑re):** the real-estate city picker lists all 528 cities,
  so a smoke check that a filter "excludes X" must look inside the `<table>` only. Since S3‑uf the six country rankings
  carry a country `<datalist>` too — smoke has `inTable(html)` for order / exclusion checks.

## 13. Session roadmap
S0 brief/catalog/plan → S1 scaffold + shell → S2 golden `gdp-by-country` + chart core → S3a/b/c MVP waves →
S4a/b/c full migration → S5 customize & share → S6 growth pipeline. Details: `docs/PLAN.md` §A7.

**S3‑th (2026‑09‑25):** gallery cards got data‑driven previews; S5 keeps Playwright webp only for OG images.
**S3‑an (2026‑09‑25):** anonymous page counts with GoatCounter — the one runtime third party (PROJECT‑BRIEF §4).
**S3‑fx (2026‑09‑25):** the two backlog items of 2026‑09‑25 are done — `RankedBar` optional baseline (GPI) and the
phone pager (shared `Pager`). Backlog: empty.
**S3‑re (2026‑09‑27):** real estate — #9 `real-estate-world` **published**, rebuilt as six angles + city picker on the
owner's Numbeo workbook (528 cities); #14 not buildable from open data (LUN asked). Next: audit + improvement plan of
the existing entries (owner).
**S3‑uf (2026‑10‑01):** improvement plan item 1 — Ukraine in focus on the six country rankings (shared `Finder`,
`FocusPicker`, `CountryFocus`, `?focus=`). Next items: S3‑ps (primary sources) → S3‑fr (fresh data) → S3‑lz (lazy
"About the data") → births‑deaths‑per‑day UK 360 px heading → S3‑ux.
**S3‑oil (2026‑10‑07):** new entry #32 `oil` (owner request, out of the improvement plan) — five angles on EI 2026,
EIA and China customs. S3‑ps (births‑deaths‑per‑day → UN WPP) stays the next item.
**S3‑cp (2026‑10‑07):** «Україна в цифрах» (`#/c/ua`) — improvement plan item 1 (`docs/IMPROVEMENTS.md`, the plan
for every next item). Next: **S3‑aa4** — air-attacks update (owner, 2026‑10‑08; prompt `docs/IMPROVEMENTS.md` §5), then
S3‑lz (§4), then S3‑cp phase 2 (any country, search, `?vs=`).
**S3‑lz (2026‑10‑07):** manifests split — cards eager, description/sources lazy; initial `index` 47.6 → 25.6 kB gzip.
Next: S3‑cp phase 2 (any country, search, `?vs=`) per `docs/IMPROVEMENTS.md`.
**S3‑el (2026‑10‑07):** new entry #33 `electricity` (owner request) — seven angles on Ember + World Bank + Energoatom.
Follow‑ups (owner): “hours without power” by city (Svitlobot — ask its authors), EU electricity imports (ENTSO‑E token).
**S3‑cp2 → deferred (2026‑10‑07):** profiles of other countries duplicate the rankings' `?focus=` and the Ukraine page;
return only as `?vs=` on `#/c/ua`, if GoatCounter shows `/#/c/ua` is read (`docs/IMPROVEMENTS.md` §2.6).
**S3‑nav (2026‑10‑07):** “See also” on every page; the “Updated” badge and gallery sorting deferred (noise today).
Next per `docs/IMPROVEMENTS.md` §1: S3‑ps (births‑deaths‑per‑day → UN WPP).
**S3‑aa4 (2026‑10‑08):** air attacks refreshed to 4 Oct 2026 (Kaggle); HRMMU September not out yet.
**S3‑ps → deferred (2026‑10‑13, owner):** wait for UN WPP 2026 — on WPP 2024 the numbers would not change (licence gain only).
**S3‑ai plan (2026‑10‑13):** new entry #34 “AI models 2017–2026” — plan approved by the owner (`docs/AI-MODELS-PLAN.md`; rubric `knowledge` + `world`, no AI tab until 4 entries). Next: S3‑ai0 (data audit + mockup), prompt in the plan §7.
**S3‑ai0 (2026‑10‑13):** data audit + mockup approved — heroes by rule (8), `data-raw/ai-models/`. Next: **S3‑ai1** (prep +
angles A · B · F), prompt in `docs/AI-MODELS-PLAN.md` §7.
**S3‑ai1 (2026‑10‑13):** `ai-models` draft — prep, Lanes + brush (A), Scatter zoom (B), StackedRows (F). Next: **S3‑ai2** (C · D · E +
release), prompt in `docs/AI-MODELS-PLAN.md` §7b.
**S3‑ai2 (2026‑10‑13):** `ai-models` **published** — C (No. 1 on LMArena, Spans), D (users, Milestones), E (built on, Tree +
d3-hierarchy), card ×4.7 a year. Open: Safari / iPhone checklist (owner).
**S3‑ai3 / S3‑ai4 plan (2026‑10‑15, owner: “make it livelier”):** headline sentence per angle, “Did you know” facts
+ comparisons, events on the axes (S3‑ai3); “time machine” date slider (S3‑ai4, mockup first) — prompts in `docs/AI-MODELS-PLAN.md` §7c.
**S3‑ai3 (2026‑10‑15):** done — headline + “Did you know” on all six angles, events on A only (owner). Next: **S3‑ai4** (mockup
first); page chunk headroom 2.65 kB gzip.
**S3‑ai4 (2026‑10‑15):** narrower “time machine” — angle G “Then and now” (no Play; owner after the value check). Page chunk
27.89 kB gzip (headroom 2.11). Open: Safari / iPhone (date field, slider).
**S3‑aa5 (2026‑11‑13):** air attacks refreshed to 7 Nov 2026 (Kaggle) + HRMMU September 2026.
**S3‑tx0 (2026‑12‑16):** new entry #35 `taxes` planned (owner request) — audit + mockup, all angles A–E approved; plan
`docs/TAXES-PLAN.md`.
**S3‑tx (2026‑12‑16):** `taxes` **published** — all five angles in one session (owner). Open: Safari / iPhone; Tax Foundation
terms (no licence file; fallback = OECD Corporate Tax Statistics).


## 14. Status / progress log
- **S0** (2026‑09‑17) — repo named `numbers-speak`; decisions D1–D10 accepted; `PROJECT-BRIEF.md`,
  `CATALOG.md`, this file and `docs/PLAN.md` v0.2 written; legacy D3 copy moved to `_examples/`.
  Branch `s0-brief`. Open: data questions Q1–Q9 (`CATALOG.md` §E), MVP date.
- **S1** (2026‑09‑18) — scaffold + catalog shell: Vite 8 / React 19 / TS 6 strict / D3 7.9 (+ `@types/d3`),
  hash router with query state, catalog generator (`gen:catalog` / `check:catalog`), `check:data`, tabs,
  filters, cards, visualization page (chart slot · share link · About the data · How it's built), About,
  404, EN/UA toggle, dark/light theme, self-hosted fonts, CI with PR checks + Dependabot.
  `gdp-by-country` announced as `soon` with a placeholder body. `verify` green (typecheck · lint ·
  check:catalog · check:data · 15 unit tests · 67 smoke checks · build); initial JS 11 kB gzip +
  react-vendor 68 kB gzip. Branch `s1-scaffold-shell`.
  Open: Fraunces has no Cyrillic — Ukrainian headings fall back to a system serif (owner decision needed);
  chart palette and jsdom render checks land in S2.
- **S2** (2026‑09‑18) — golden visualization `gdp-by-country` **published** + chart core. `RankedBar`
  (pure renderer + wrapper, keyed join, animated paging, reduced motion, text tooltips, stacked phone layout,
  4 px data‑end bars), width / reduced‑motion hooks, CVD‑validated region palette (both themes), ISO names and
  flags (`flag-icons`, `sync:flags`), Intl formatters, `useDataset` (cache, retry, error state), paging + URL
  state (`region`, `page`, `view`), legend filter, table view. Data: `data-raw/gdp-by-country/prep.ts`
  (legacy CSV → ISO + M49 → 181 rows JSON; 12 region fixes). `check:data` validates datasets through each
  entry's `data.ts`; smoke renders ready states with real data; jsdom render tests. §E Q1–Q9 decided
  (`CATALOG.md`). `npm run dev` scan error fixed. `verify` green: 4 test files (53 tests) · 98 smoke checks ·
  gdp chunk 6.6 kB gzip, d3‑vendor 17.4 kB gzip. Branch `s2-golden-ranked-bar`.
  Post‑S2 fix: renderer renamed `rankedBar.ts` → `renderRankedBar.ts` (case collision with `RankedBar.tsx`
  broke `tsc` on macOS) + `test-filenames.ts` guard.
  Decided: Fraunces fallback to a system serif for Ukrainian headings is accepted (owner, 2026‑09‑18).
  **Backlog (later, owner‑approved):** refresh `gdp-by-country` to the latest WDI year (2024/2025) — done in S3‑gdp.
- **S3‑bd** (2026‑09‑19) — priority entry `births-deaths-ua` **published** (CATALOG #31): births vs deaths in
  Ukraine, 1990–2025, in five angles chosen by sub‑tabs (`?show=gap|ratio|net|mirror|index`, A = gap is the
  default, B = deaths per birth second) + table view; KPI row; coverage bands (2014–2021*, 2022–2025**) and a
  coverage note on every angle. New chart core `YearChart` (`renderYearChart.ts`, declarative spec; jsdom tests),
  `--c-birth` / `--c-death` tokens validated for CVD in both themes, `data-raw/births-deaths-ua/` (CSV export of
  the owner's sheet → prep → JSON with coverage segments; 2007 births corrected to 472,700 by the owner).
  Decided: one entry with sub‑tabs, not a new top‑level tab (CATALOG §A: a tab needs ≥ 4 primary entries).
  Tests: `test-births-deaths.ts` (18), `test-year-chart.ts` (6); smoke covers every angle in EN + UK.
  Branch `viz/2026-09-births-deaths-ua`.
  Open: primary source is a secondary compilation (Slovo i Dilo); stat.gov.ua datasets are linked but are
  not consolidated 1990–2025 — replace when an official consolidated table is found.
- **S3‑bdd** (2026‑09‑19) — priority entry `births-deaths-per-day` **published** (CATALOG #5, replaces the planned
  births‑only `births-per-day`; owner decision): live world clock since page open (4.2 births / 2.0 deaths per
  second, Pause button — WCAG 2.2.2, `role="timer"`), per‑day split bar, KPI row (world births, deaths, net,
  47 shrinking countries, Ukraine 2.18 deaths per birth), new chart core `Butterfly` (`renderButterfly.ts`,
  births ← | country | → deaths on one scale, rows with deaths > births tinted, Ukraine outlined, phone layout),
  sorted by births (owner decision, no sub‑tabs), region filter, paging, "Find Ukraine", table view with net and
  deaths per birth. Data: owner xlsx (World Population Review ← UN WPP 2024) → two CSVs → `prep.ts` → 235 rows.
  Tests: `test-butterfly.ts` (8), `test-births-deaths-per-day.ts` (8); smoke covers EN + UK, table, filters.
  Branch `viz/2026-09-births-deaths-per-day`.
  Open: source is a secondary publisher of UN WPP (licence/terms of World Population Review not verified; UN WPP
  itself is CC BY 3.0 IGO) — switch to the UN WPP download when the sandbox/owner can fetch it; UN figures for
  Ukraine differ from registered data (noted on the page).
- **S3‑gdp** (2026‑09‑20) — `gdp-by-country` extended: title "GDP by country, 2023–2025"; sub‑tabs **GDP · GDP per
  capita** (`?metric=per-capita`) × year (`?year=2023|2024|2025`, per capita 2024–2025; default = total 2025; a
  year the metric lacks → latest). Data: owner workbooks (Worldometers ← WB WDI July 2026) → WB sheets exported
  to `wb-gdp-<year>.csv` / `wb-gdp-per-capita-<year>.csv` → `prep.ts` → 4 new JSON files (218 economies each);
  2023 file unchanged. Owner decisions: **World Bank** sheets (not IMF, no source toggle); values that are
  IMF/UN estimates or an earlier year are **kept + marked** (`note {source?, year?}` → `*`, tooltip line, table
  "Note" column; 20 rows in 2024, 34 in 2025); **one entry with sub‑tabs** (not a separate per‑capita entry).
  worldTotal 2024+ = Σ listed economies (Worldometers' share denominator, US share cross‑checked);
  worldAverage = Σ GDP ÷ Σ population (≈ $13.8k 2024, $14.5k 2025) → "× world average" column.
  Shared changes: `useDataset` never returns the previous file under a new URL (year switch); `formatUsdWhole`,
  `formatMultiple`; `test-filenames` counts importable extensions only (owner's `X.txt` + `X.xlsx` pair).
  Tests: `test-gdp.ts` 40 (notes, per capita, file‑name pinning, meta.data ↔ DATA_FILES); smoke covers
  total/per capita, 2023/2024/2025, EN + UK. `verify` green; gdp chunk 5.2 kB gzip.
  Branch `viz/2026-09-gdp-2024-2025`.
  Open: Worldometers is a secondary route (terms not verified) — switch to the WB API when the owner can fetch
  it; 2023 is an older WB vintage (Dec 2024) than 2024–2025 (Jul 2026) — noted on the page; `gdp-ppp-per-capita`
  (#2, PPP) stays a separate planned entry.
- **S3‑tl** (2026‑09‑20) — priority entry `time-of-life` **published** (CATALOG #26) as **“Human life in numbers /
  Людське життя в цифрах”** (owner's title): the OECD average day scaled to the 50 years from 15 to 64, six
  angles by sub‑tabs (`?show=weeks|day|ranking|groups|countries|gender`, weeks = default) × country (`?country=JP`,
  default = unweighted OECD‑30 average) × sex (`?sex=women|men`) × unit (ranking: `?unit=years|days|hours|share`) ×
  measure (countries/gender: `?measure=unpaid…`) + table view. Owner decisions: **OECD data, not the legacy sets**
  (unsourced, overlapping categories — Q4 superseded); primary tab `knowledge`; no emoji in labels.
  Data: OECD Time Use Database workbook (update 30 Apr 2026, sheets Total/Men/Women) — fetched through the
  in‑app browser (sandbox and VM egress block oecd.org), kept rows exported to three CSVs in
  `data-raw/time-of-life/` with checksums → `prep.ts` → 15 mutually exclusive activities per country and sex
  (unreported sub‑activities → residual of the same OECD category, so main categories match the sheet).
  New chart core `Waffle` + `Strip` (+ shared `tooltip.ts`), chart kind `waffle` (label + glyph), tokens
  `--c-life-needs/duties/free/other` and `--c-women/--c-men` validated with the dataviz script (both themes).
  Formats via Intl units (Ukrainian plurals: “17,6 року”; EN durations narrow “8h 26m”, UK short “8 год 26 хв”).
  Tests: `test-time-of-life.ts` (10), `test-waffle-strip.ts` (7); smoke covers every angle in EN + UK, both tables.
  Branch `viz/2026-09-time-of-life`.
  Open: Ukraine has no survey in the database (said on the page); surveys span 1998–2024; the OECD average is
  our unweighted mean; childhood and 65+ not covered — a “your remaining weeks” calculator stays for S5.
- **S3‑bdd2** (2026‑09‑21) — `births-deaths-per-day` follow‑up (owner requests) + a site‑wide fix.
  (1) **Regions in one click**: the region `<select>` became a chip row (`legend-item`, `aria-pressed`, region
  swatches) with an "All regions" chip. (2) **New filter** `?only=shrinking` — the 47 countries where deaths
  outnumber births; the KPI tile "47 of 235" is the button that toggles it (and clears it), and the row tint
  and its legend entry switch off while the filter is on (every row would carry it). (3) **Sort** `?sort=births|
  ratio|net` — births ↓ (default) · deaths per birth ↓ · natural change ascending ("biggest loss first");
  turning the filter on switches to `ratio`, turning it off restores `births`. Filter + sort live in `data.ts`
  as the pure `applyView(rows, {region, onlyShrinking, sort})`. (4) **Own chart kind** `butterfly` (label
  "Butterfly bars / Дзеркальні стовпці" + card glyph), so the gallery card and the Chart facet no longer look
  like `gdp-by-country`; `meta.chart` updated.
  Site‑wide: **stale‑deploy recovery** — a tab opened before a deploy asked for chunk files the new build no
  longer has ("Failed to fetch dynamically imported module" in the console, "This chart failed to load" on the
  page). `src/lib/chunkReload.ts` listens for Vite's `vite:preloadError` and reloads once (guarded by
  `sessionStorage`, 30 s window, no reload when storage is blocked); the error boundary also offers a
  "Reload the page" button. The second console error the owner saw (`reportAllChanges` / `startTime`) comes
  from an injected script (React DevTools / a web‑vitals extension), not from this site.
  Tests: `test-chunk-reload.ts` (4), `test-births-deaths-per-day.ts` 8 → 12 (applyView: regions, filter, three
  orders, purity); smoke covers the chips, the filter and the sort keys in EN + UK. `verify` green.
  Branch `viz/2026-09-births-deaths-per-day-filters`.
  Open: the sort control is a `<select>` — if more angles appear it should become sub‑tabs like #31/#26.
- **S3‑br** (2026‑09‑21) — `global-brands-race` **published** (CATALOG #15; the three legacy brand races merged, D5):
  Interbrand Best Global Brands 2000–2025 as a bar chart race — top 12, Play / Pause / Replay (inline SVG icons,
  no emoji), year slider over 8 frames per year (1.6 s per year), ‹ › year steps, big year ticker; six sector-group
  chips = legend + filter (`?group=tech|auto|finance|consumer|fashion|industry`), `?year=` (default 2025, the race
  position between years stays page state, only the whole year reaches the URL — on pause, at the end, on a jump
  or scrub), table view for any year (rank, sector, country + flag, value, YoY change / “new”), and a `Strip` with
  each group's share of the ranking's total (tech 47 % in 2000 → 63 % in 2025). Reduced motion → one frame per
  year, no tweening. New chart core `BarRace` (`renderBarRace.ts`, jsdom tests); tokens `--c-sector-*` = the five
  validated region hues under sector names + a neutral for industry (dataviz validator, six marks all‑pairs: dark
  CVD ΔE 11.3 / normal 15.0; light 12.2 / 17.2).
  Data: 2000–2019 from the gallery's Interbrand extract (the legacy `interbrand.csv` is corrupt — 22 brands in
  2020–2024, Ford filed as “Citi”); 2020–2025 transcribed from interbrand.com (sandbox egress blocks the site —
  read through the fetch tool) into `data-raw/global-brands-race/`; prep recomputes all 569 published YoY changes
  and aborts on a mismatch (0 mismatches); 5 renames aliased; 22 Interbrand sectors → 6 colour groups.
  Owner decision needed: logos — skipped (Simple Icons covers ~60 % of the top brands, misses Microsoft, Amazon,
  Mercedes…); flags mark the home country instead.
  Tests: `test-global-brands.ts` (11), `test-bar-race.ts` (7); smoke covers chart / 2000 / table / group / EN + UK.
  `verify` green; chunk 8.7 kB gzip. Branch `viz/2026-09-global-brands-race`.
  Open: brand home countries are editorial (HQ); Interbrand's terms for reuse of the ranking not verified (PLAN
  “Data terms”) — the page attributes and links every year; speed control and a “highlight one brand” search are
  candidates for S5.
- **S3‑aa** (2026‑09‑21) — priority entry `air-attacks-on-ukraine` **published** (CATALOG #11, replaces `air-strikes`):
  Russian missile and drone attacks on Ukraine, 28 Sep 2022 – 19 Sep 2026, five angles by sub‑tabs
  (`?show=timeline|types|interception|largest|civilians`) × year (`?year=2022…2026`) × step (`?step=month|week|day`)
  × mode (`?mode=share`) × rank (`?rank=missiles|drones`) × people (`?who=killed|injured`) + table view for every angle;
  KPI row per period. Owner decisions: Kaggle dataset (P. Ivaniuk, CC BY‑NC‑SA 4.0 — derived JSON under the same
  licence, code MIT); tag `war`, no new tab until the 4th war entry; v1 = timeline + types + interception + largest +
  civilians (calendar heatmap → backlog); strict style, no emoji.
  Data: `data-raw/air-attacks-on-ukraine/` (CSV unchanged + sha256, `prep.ts`, HRMMU CSV) → 1,236 reports, 52 models.
  Rules found in the data: national reports only (regional commands overlap — 1,742 rows); long-range weapons only
  (tactical/recon drones and guided bombs out); one report = one Air Force post per day (drones and missiles of one
  night carry different windows); `hidden` (from 10 Aug 2026) → `launched-hidden`, out of rates; interception is ONE
  measure — shot down + suppressed + locationally lost — because "lost" was a separate number only Jul 2024 – Jul 2025.
  Legacy page's casualty lines were HRMMU all‑weapon totals plotted against weapon counts on a second axis — dropped.
  New chart cores `TimeSeries` + `StackedRows` (jsdom tests); tokens `--c-air-*` (status = the validated birth/death
  pair + hatch texture; classes = the six validated sector marks) and `--c-harm-*` (two neutrals).
  Tests: `test-air-attacks.ts` (13 groups), `test-time-series.ts` (6); smoke covers every angle in EN + UK and every
  table. `verify` green; chunk 19.8 kB gzip. Branch `viz/2026-09-air-attacks-on-ukraine`.
  Open: HRMMU weapon breakdown is annual only for 2025 (2026 = sum of monthly updates, revised later); the Air Force
  withholds some missile counts from 10 Aug 2026 (lower bounds); calendar heatmap and a map by oblast → backlog;
  monthly refresh is an owner step (Kaggle login).
- **S3‑aa2** (2026‑09‑21) — owner review of S3‑aa, site‑wide layout fixes. (1) Segmented groups overlapped
  ("Period" under "Step"): `.controls .field` caps fields at 16rem and `.field-auto` inherited the cap → `.field-auto`
  uncapped, segmented labels `nowrap`, groups wrap on phones; controls 2.25rem high. (2) Visualization pages use a
  narrower column `--content-viz: 1000px` (gallery stays 1180px). (3) Page title `clamp(1.4rem, …, 2rem)` +
  `text-wrap: balance` — every current title fits one line at 1000px. (4) Compact head: the New/Soon badge moved
  into the breadcrumb row (`.viz-top` in `VizPage.tsx`), tighter spacing, lower KPI tiles and sub‑tabs, smaller
  status line and intro (rules scoped to `.viz`, end of `components.css`). (5) Bundle: the claim that
  `d3-time-format` sat in the page chunk was wrong — `manualChunks` already sends every `d3-*` to `d3-vendor`; the
  19.8 kB gzip chunk is the page's own code (index 17 kB · copy 11 kB · specs 9 kB · new chart cores 10 kB raw).
  No change: the chart cores move to a shared chunk by themselves once a second page imports them.
  `verify` green. Branch `viz/2026-09-air-attacks-on-ukraine` (same PR) or `s3aa2-compact-layout`.
  Backlog (owner): calendar heatmap of days (maybe later), map by oblast.
- **S3‑cd** (2026‑09‑22) — three volunteering/donations entries published (CATALOG #10, #12, #13 —
  the three legacy `Contribution/volunteering/*` pages, out of wave). The two line-chart entries share a new
  pattern: `TimeSeries` for a continuous monthly line + `YearChart` for a year‑over‑year seasonal
  overlay, switched by `?show=timeline|seasonal` (default timeline) and `?view=chart|table`.
  `renderYearChart` got one small, backward‑compatible addition — `xFormat?: (v: number) => string` on
  `YearChartSpec`, for month‑indexed (1–12) axis labels — instead of a new chart core (own earlier
  read of the code was wrong: its docstring already anticipated “donations, volunteers” as a reuse
  case). It can't draw a null gap — a missing month renders as 0 — so the seasonal view is restricted to
  complete calendar years via a `fullYears()` helper in each entry's `data.ts`. New palette aliases
  `--c-series-primary`/`-1..4` (5 tokens, reusing the validated `--c-region-*` hues) as `SERIES_COLOR` in
  `palette.ts` — no new CVD validation needed.
  - `volunteers-by-region` (#10): registered volunteers by oblast, Nov 2024, `RankedBar`. Owner corrections
    from planning: the id `278` is Zhytomyr, not a duplicate Zaporizka row (owner fixed the source CSV before
    this session; `prep.ts` maps it accordingly); Kyiv city + oblast stay combined (the source page lists them
    separately but this export doesn't — noted on the page, not guessed at); AR of Crimea = 0 is explained
    on the page (registry run by Ukraine's State Tax Service, unreachable under occupation) rather than hidden
    or left as a bare, unexplained number.
  - `volunteers-growth` (#13): registered volunteers, Jan 2022 – Nov 2025 (320 → 11,792, ×37). Owner
    supplied a fresher export reaching Nov 2025 — the CATALOG‑listed data stopped Nov 2024, and per the
    owner an entry that couldn't reach 2025–2026 wasn't worth building. Seasonal overlay: 2022–2024
    (complete years); 2025 (partial, through Nov) stays on the timeline only.
  - `donations` (#12): re‑scoped from the CATALOG's original metric (average people donating/month —
    stops Nov 2024, no way to extend) to monobank's monthly UAH totals (owner export, Feb 2022 – Nov 2025;
    UAH 112.7 bn total, peak UAH 4.71 bn in Dec 2023, 2025 pace down to ~UAH 2.95 bn/mo from 2024's ~3.6).
    Two reference tables below the chart, from owner‑supplied files the CATALOG entry didn't have: three
    major funds' annual totals (United24 / Come Back Alive / Prytula Foundation — UAH 105.9 bn combined in
    the first 11 months of 2025 alone, more than their combined 2022–2024 total) and Nova Poshta's
    humanitarian logistics (247,727 → 1.9 M parcels, 2022 → 2024). The old person‑count series survives
    as one context KPI only (its last point, Nov 2024: 2,029,928) — not as a plotted series.
    No preview/screenshots taken this session (owner runs the dev server locally and reviews there); `npm run
  prep -- <id>` (×3) / `gen:catalog` / `check:data` / `test` / `verify` are owner steps, not run from here.
    Branch `viz/2026-09-volunteering-contribution` (all three, one PR).
    Open: a map of volunteer organizations/people was floated by the owner as a possible future angle — not
    built (recommendation only, no source lined up yet); owner review of the rendered pages is pending.
- **S3‑la** (2026‑09‑22; logged retroactively in S3‑cl — its code markers read `CHANGED (session 2026-09-22)`) —
  `land-area` **published** (CATALOG #3, P3a; replaces the legacy `Demographics/land area` page): land area and
  total area of 234 countries and territories as sub‑tabs (`?metric=land|total`, land = default) on `RankedBar`,
  a `Strip` with each region's share, table view and — for land only — a "By non‑land share" sort
  (`?sort=nonland`) by how much of a country is water or ice. Data: Worldometers (retrieved 2026‑09‑19) →
  `data-raw/land-area/prep.ts` → `public/data/land-area/land-area.json`. Decisions (`data-raw/land-area/README.md`):
  internationally recognized borders — the source's Ukraine row (603,500 / land 579,320 km²) already includes
  Crimea and the territories occupied since 2022, Russia's excludes them (both `recognized-borders` *, checked
  against Wikipedia 2026‑09‑22); 5 rows whose land area exceeds total area by more than rounding are kept +
  marked `definition`, not corrected; Greenland's land area excludes the ice sheet (`ice-sheet`); the Holy See,
  rounded to 0 km² in the source, gets the cited figure (`AREA_OVERRIDE`, `corrected`); world totals = Σ of the
  234 rows. Status went `draft` → `published` in the same session (drafts are dev-only, so the production smoke
  rendered NotFound). Tests: `test-land-area.ts` (29); smoke 6 checks. Branch `viz/2026-09-land-area`.
  Open: Worldometers not independently verified (secondary route, like #1/#15).
- **S3‑aa3** (2026‑09‑24) — `air-attacks-on-ukraine` gets a sixth angle, calendar heatmap (CATALOG #11,
  `?show=calendar`, key **F**): one square per day since 28 Sep 2022, shaded by a quantile of the day's
  launches — Monday‑start week columns, one grid per calendar year, "Fewer → More" legend, hover tooltip +
  table view. Reuses the existing `rank` state (`total|missiles|drones`, already wired for the "largest"
  angle) as the colour metric — no new URL parameter. New chart core `renderCalendarHeatmap.ts` +
  `CalendarHeatmap.tsx` (day buckets from `aggregate(ds,'day',period)`; quantile breakpoints over positive
  values only, so a few record nights don't wash out ordinary days). `HEAT_COLOR` (5 steps, `--c-heat-0..4`
  in `tokens.css`): one‑hue sequential ramp, dataviz skill's `--ordinal` check (not the categorical six,
  which doesn't apply to a magnitude ramp) — both themes `ALL CHECKS PASS` (monotone L, adjacent ΔL ≈
  0.067–0.071, light‑end contrast 2.16:1 → top step ≈4.98:1; level 4's hex matches the existing
  `--c-air-through`, so the ramp reads as "this hue = attack intensity" across the whole page). `.ch-*`
  rules in `components.css`.
  Tests: `test-calendar-heatmap.ts` (8 groups — Monday‑start grid math, quantile levels, layout never
  overflows at any width, draw/hover/cleanup/redraw, safety); `test-air-attacks.ts` +1 group (`calendarSpec`
  against the real dataset — grid years match `yearsOf`, full calendar‑year cell counts incl. leap years,
  the known 7 Sep 2025 report (823) lands on the right cell, the busiest *day* — 24 Mar 2026 at 980, several
  reports that day — quantizes to the top level, tooltip formatting).
  `typecheck` + `lint` green. `test` and `build` could **not** be run this session: this shell is a Linux VM
  and `node_modules` only has `@esbuild/darwin-arm64` (installed natively on the owner's Mac) — `vite build`
  and `tsx` (which `npm test` uses) both need `@esbuild/linux-arm64` there. Not a code issue — run `npm run
  verify` locally before merging.
  Branch (proposed) `viz/2026-09-air-attacks-on-ukraine-calendar-heatmap` (agent sessions never commit or
  push — owner commits). Commit (proposed): `🔢 Numbers Speak S3-aa3: air-attacks-on-ukraine calendar
  heatmap (angle F, ?show=calendar)`.
  Open: map by oblast — investigated this session (owner asked), still backlog, owner decision to leave it.
  `target_main` in the raw Kaggle CSV covers only 86 of 2,410 kept (national) rows (3.6%, mixing city and
  oblast names, typos, and free-text multi-oblast values with no way to split `launched` between them); the
  1,742 regional-command rows S3‑aa already dropped for overlapping national totals are worse (6/1,742,
  0.3%) and only cleanly identify 5 broad reporting zones (PvK South/East/West/Centre + Kharkiv oblast
  admin), not the oblast actually hit. HRMMU civilians has no regional field either. Not buildable from data
  already in the repo without misrepresenting ~4% coverage as the picture — needs a different source (ISW,
  HRMMU's narrative reports) first.
  This session also left two stray
  files the device sandbox couldn't remove itself (no delete permission there) — an empty
  `src/viz/air-attacks-on-ukraine/.tmp-marker` and a stale `.git/index.lock` from a `git status` call; both
  are safe to `rm` (the lock file before your next git command, if it's still there).
- **S3‑cl** (2026‑09‑24) — CHANGELOG sync + guard (owner request). `CHANGELOG.md` gained the lines missing
  since 2026‑09‑21: 2026‑09‑22 — `land-area`, `donations`, `volunteers-growth`, `volunteers-by-region` (New);
  2026‑09‑24 — `air-attacks-on-ukraine` calendar heatmap (Updated, deep link `?show=calendar`); every number
  re-checked against `public/data`. `check:catalog` now also fails when a `published` entry has no CHANGELOG line
  linking `#/v/<id>` (`scripts/lib/changelog.ts`, pure; a bare id in prose does not count; the staleness and
  CHANGELOG failures are reported in one run) + `scripts/test-changelog.ts` (4). §14 gained the missing
  `land-area` entry (S3‑la). The stray `src/viz/air-attacks-on-ukraine/.tmp-marker` (S3‑aa3) was already gone;
  no `.git/index.lock` either. Verified in a scratch copy outside the live folder (`npm ci` on Linux arm64):
  typecheck · lint · check:catalog (green; red with both messages when a link is removed and the generated
  file is stale) · check:data (10 published, 15 files) · test 19 files (incl. S3‑aa3's never-run
  `air-attacks` + `calendar-heatmap`) · smoke 622 checks · build — all green. Branch (proposed)
  `s3cl-changelog-sync`.
  Follow‑up (owner request, same session): `air-attacks-on-ukraine` `meta.updated` 2026‑09‑21 → 2026‑09‑24
  (the heatmap's date); `land-area` UA description: «щит» had been typed with a Latin "it" — fixed; a scan of every
  `src` string for Latin letters inside Cyrillic words found no other case. The November 2024 volunteer count gap
  is **not an error**: Opendatabot's article (5 Dec 2024) gives 10,454 registered "at the end of November 2024" —
  exactly the regional CSV's sum shown on `volunteers-by-region`; `volunteers-growth` shows 10,466 for 2024‑11
  from the owner's later export (a different cut). Pages unchanged. Re‑verified in a fresh scratch copy:
  typecheck · lint · check:catalog · check:data · test (19 files) · smoke · build — green.
  Open (owner decisions): an optional one‑line note on `volunteers-growth` about that cut difference; extending
  `check:catalog` so an entry's latest CHANGELOG date must be ≥ its `meta.updated` (≈ 30 min).
- **S3‑rb** (2026‑09‑24) — P3a ranked bars on the existing `RankedBar` core (no new chart core). Step 1 = data audit
  (device shell and sandbox egress block every source → official data read through the in‑app browser: WB API,
  IEP PDFs via pdf.js, IFR, Numbeo terms; owner put WPP / GPI / IFR‑terms files in `docs/data/`).
  - `population-by-country` **published** (CATALOG #4): UN WPP 2024 compact workbook (owner download, sha256 in
    README) → `extract-wpp.py` (sheet "Medium variant", 2025, 237 countries/areas + World) → `prep.ts` → 237 rows,
    world 8,231,613,070. Owner decisions: year **2025** (2026 still in progress — WPP 2025 is itself a projection,
    said on the page); density as a metric sub‑tab (`?metric=density`) = population ÷ land area, **joined at
    runtime** with `public/data/land-area/land-area.json` (no copied areas; Q3) — 234 of 237, Guernsey/Jersey/Kosovo
    null + note; land < 25 km² marked approximate (source rounds to whole km²: Monaco "1 km²"); UA/RU marked
    `recognized-borders` (WPP counts Crimea in Ukraine; prep aborts if that footnote disappears). World density
    63.3/km² vs WPP's 63.1. Shared: `formatCountCompact/Tick`, `formatDensity/Tick` (`/км²` in UK) in `format.ts`.
    Tests: `test-population.ts` (18, incl. the real join); smoke 18 checks (both metrics, tables, filter, EN + UK).
    `verify` green in a scratch copy (20 test files · 685 smoke checks · build; chunk 6.4 kB gzip).
    Branch (proposed) `viz/2026-09-population-by-country`.
    Open: Monaco's 1 km² and Gibraltar's land > total are `land-area` (Worldometers) issues — fixing them there
    fixes the density automatically.
  - `gdp-ppp-per-capita` **published** (CATALOG #2): WB API `NY.GDP.PCAP.PP.CD` (WDI 2026‑07‑13) read through the
    in‑app browser → `wb-ppp-per-capita-<year>.csv` ×3 (sha256 in README, matched against the browser's own hash) →
    `prep.ts` → one JSON per year, 197/195/185 of 217 economies. Owner decisions: 2023 · 2024 · 2025 year sub‑tabs
    from **one vintage** (legacy Dec‑2024 values not reused — PPP revisions would fake growth); world average =
    **WB World (WLD) aggregate** (23,382 / 24,544 / 25,704), "× world average" derived in `rankPpp`; legacy typed
    "world share" and nominal column dropped; no fill‑ins for missing economies (Taiwan never in WB data). KPIs:
    world average · economies above it (80/185) · highest ÷ lowest (Singapore ÷ Burundi 130.9×).
    Tests: `test-gdp-ppp.ts` (11); smoke 11 checks. `verify` green (21 test files · 733 smoke checks · build; chunk
    4.5 kB gzip). Branch (proposed) `viz/2026-09-gdp-ppp-per-capita`.
  - `robotization` **published** (CATALOG #8): IFR World Robotics 2025 (data 2024) — press release 8 Apr 2026 + its
    chart of 22 economies, transcribed to `ifr-robot-density-2024.csv` (top 10, Canada, China, world 132 match the
    release text; image sha256 in README) → `prep.ts` → 22 rows + world. WR 2026 (released 2026‑09‑24) has no density
    yet. IFR terms (`docs/data/vdma_500_worldrobot.pdf` §5(2)): single figures with credit allowed, full tables not.
    Owner decisions: top 15; Belgium & Luxembourg one row (`code: BE` + `with: LU`, *); "× world average".
    China (largest stock) 22nd with 166 — stated from data. No paging (15 rows), region filter + table.
    Tests: `test-robotization.ts` (10); smoke 8 checks. `verify` green (22 test files · 782 smoke checks · build;
    chunk 4.0 kB gzip). Branch (proposed) `viz/2026-09-robotization`.
  - `crime-index` **published** (CATALOG #6; 2026‑09‑25): owner decision — both measures as sub‑tabs. UNODC tab done:
    `data_cts_intentional_homicide.xlsx` (12 Jul 2026, sha256 in README) parsed in the in‑app browser (SheetJS) →
    `unodc-homicide-latest.csv` (latest year with a rate, ≥ 2015, + counts, + WLD 5.14 for 2024) → `prep.ts` →
    `homicide-rate.json`, 166 rows (95 for 2024, older marked with year). UK = E&W + Scotland + NI combined as
    Σ victims ÷ Σ(victims ÷ rate) (all 2023); Iraq = Central Iraq only (`partial-territory`); fractional modelled
    counts rounded; ISO3 → ISO2 via the WPP table. Numbeo tab coded (parser, derived Safety = 100 − Crime, prep
    aborts on mismatch, name aliases) but **not shipped**: Numbeo's terms forbid automated collection → owner copies
    the table to `data-raw/crime-index/numbeo-crime-2026-mid.txt`; the tab appears once `numbeo-crime-2026-mid.json`
    is added to `meta.data` (`AVAILABLE` in index.tsx). `soon`, not `draft`: a draft fails the production smoke.
    Tests: `test-crime.ts` (8); smoke 12 checks. `verify` green (23 test files · 830 smoke checks · build).
    **Close‑out (2026‑09‑25):** the owner's copy landed in `docs/data/` → copied verbatim to
    `data-raw/crime-index/numbeo-crime-2026-mid.txt` (sha256 7914a9fe…, 148 rows) → prep → 148 countries, every
    name/value/rank checked against the copy. Fixes: alias "Us Virgin Islands" → VI; equal indexes keep Numbeo's
    rank (was ISO order, which swapped Jamaica 9th / Guyana 10th at 67.4). File added to `meta.data` → tab on,
    `published`, CHANGELOG line (UK 123rd by homicide rate vs 60th by perceived crime). Tests 9 (real Numbeo file
    unconditional); smoke: both tabs, Numbeo chart, table order, UK.
  - `global-peace-index` **published** (CATALOG #7; 2026‑09‑25). Owner: "build fully, no letter to IEP". IEP
    terms (visionofhumanity.org/terms): §9.5 republishing needs written permission unless material is freely
    available for re‑use; §12.5 maps — educational, non‑commercial use with acknowledgement; the ranking table sits
    on the map spread → built on §12.5, the report's citation line + link on the page; if IEP objects, remove the
    entry. Data: `extract-gpi.py` (poppler `pdftotext -layout`, stdlib) reads the ranking table (PDF pp. 12–13)
    AND the nine regional tables (pp. 17–27) and fails unless all 163 countries match on score + rank → CSV
    (rank, tie, score, rank change, score change) → `prep.ts` (CLDR names + 10 aliases, M49 regions) →
    `gpi-2026.json`. The report contradicts itself once: Cambodia and Honduras both 2.075, ranking table 96 / 97,
    regional table + text Honduras 96 → kept as printed, `regionalRank: 96` + a page note. Check against the
    executive summary: 99 worse / 62 better (derived from score change) — matches. Page: 163 rows, 15 per page,
    order switch `?order=least`, region filter, table (score · score change · ▲/▼ places), ties "=70".
    Shared: `formatScore` / `formatScoreChange` in `format.ts`. Tests: `test-global-peace-index.ts` (8, incl. the
    report's top/bottom five, ties, Ukraine 160 ▲2 −0.119); smoke: both orders, UK, table, region filter.
  `verify` green in a scratch copy (24 test files · 898 smoke checks · build; GPI chunk 5.1 kB gzip); screenshots
  (desktop, phone, table, Numbeo tab) checked with Playwright on the built site — no console errors.
  Owner (2026‑09‑25): IEP §9.5 — no letter; the entry is non‑commercial with a source link, removed if IEP asks;
  the Honduras conflict kept as printed — OK. The `RankedBar` baseline and the phone pager went to the §13 backlog.
  Owner feedback: gallery cards all look alike — the card image is one `ChartGlyph` per chart kind, so 8 of 15
  cards show the same bars and 3 the same line; thumbnails were planned only for S5 (Playwright webp). Proposed: data‑driven card
  previews as the next session — done in S3‑th.
- **S3‑th** (2026‑09‑25) — gallery card previews from real data (owner feedback in S3‑rb: 8 of 15 cards showed the same
  ranked‑bar glyph, 3 the same line). Mockup first (4 cards × dark/light × EN/UA), approved with one change: no row
  is picked because it is Ukraine or Russia — only by rank (GPI card: IS, NZ ⋯ 159 more ⋯ SD, RU, flags on the two
  extremes). Owner decisions: key figure = owner's pick from 2–3 candidates per entry (the value is computed); a
  candidate that repeats the card subtitle is dropped; flags only on country rankings, ≤ 3; marks wear the entry's own
  chart palette (regions, sectors, air, births/deaths, life groups, series‑primary), no new tokens.
  Picks: GPI 1.161–3.367 · population 35 % (India + China) · GDP 42.5 % (US + China) · PPP 131× (Singapore vs
  Burundi) · land 12.6 % (Russia) · crime 20× (Turks & Caicos vs world) · robots 132 (world) · births/deaths per
  day 2.18 (Ukraine — highest of 235, a data extreme) · births‑deaths‑ua 2.88 (2025) · donations UAH 4.71 bn (Dec
  2023) · volunteers‑growth +1,326 in 12 months · volunteers‑by‑region 24 % (Kyiv) · brands 63 % tech · time of life
  17.6 years asleep · air attacks 127,044 launched.
  Built: contract + validator `src/catalog/preview.ts` (5 mark kinds: rows · butterfly · series · columns · grid;
  15 formats; 20 whitelisted tone tokens → `var(--c-<tone>)`), `previewKit.ts` (topRows · extremeRows · wholeParts),
  15 × `src/viz/<id>/preview.ts` on each entry's own parser and derivations (rankGdp, orderGpi, aggregate, groupShares,
  oecdAverage…), `scripts/gen-previews.ts` + `scripts/lib/previews.ts` (deterministic JSON; drawn‑only marks rounded
  to 3 significant digits, printed numbers to 6), `CardPreview.tsx` (SVG marks, HTML text, lazy flags, `aria-hidden`
  inside the card) + `previewFormat.ts` (Intl via `lib/format.ts`; fixed month tables), `VizCard` fallback to
  `ChartGlyph`, `.cp-*` styles, `gen:previews` in predev/prebuild, `check:catalog` staleness + coverage + budget.
  Size: previews 3.4 kB gzip; initial `index` chunk 33.7 → 39.4 kB gzip as Vite reports it (JSON + component), CSS +0.5 kB gzip.
  Tests: `test-previews.ts` (14: every preview on real data, validator rejections, the no‑country‑literal rule,
  both‑language formatting, tokens exist, determinism + budget); smoke: 15 previews per language with each key
  figure, flags drawn, glyph fallback. `verify` green in a scratch copy (25 test files · 967 smoke checks · build);
  Playwright screenshots of the built catalog at 1280 (dark, light, UK) and 390 (dark EN, light UK): 15 previews,
  no broken flags, no horizontal scroll, no overflowing preview, no console errors.
  Docs: PLAN v0.4 (DoD “thumbnail” → “card preview”; P5 keeps webp for OG only), PROJECT‑BRIEF §9, CATALOG §B.
  Fix (owner's iPhone screenshot, same session): on WebKit the bar SVGs widened the rows grid and pushed the value
  column past the card edge — bars now sit absolutely in a `.cp-track`, `.cp` has `minmax(0, 1fr)`, `min-width: 0`
  on the marks; Chromium re-checked (all cards at 1280/390, nothing outside a card), WebKit to be confirmed by the owner.
  Follow‑up (owner, same session): no manual regeneration step — `verify` starts with `gen:catalog && gen:previews`
  (CI still runs `check:catalog` without generating, so staleness stays a CI failure) and `npm run prep -- <id>`
  runs `gen:previews` after a successful prep.
  Branch (proposed) `s3-th-card-previews`. Left in the live folder: `dist-s3th/site.tgz` (gitignored build used for
  the screenshots) — safe to delete.
  Open: the preview is decorative (`aria-hidden`) — the key figure is not announced by screen readers; a visually
  hidden sentence per card is a candidate for the S5 accessibility pass.
- **S3‑an** (2026‑09‑25) — anonymous page counts with GoatCounter (owner: see how many people open the gallery and
  which entries), under the rule "zero inconvenience for visitors". Audit (goatcounter.com docs + source, same day):
  `/count` takes `p t r e q s b rnd`, answers a 43‑byte GIF with `Access-Control-Allow-Origin: *` and no `Set-Cookie`,
  and accepts the POST that `sendBeacon` makes (count.js itself sends it that way, img as fallback); bots are filtered
  server‑side (`isbot`); sessions = site + UA + IP in memory for 8 h, IP/UA never stored. count.js v5 (9 Jun 2025)
  is ISC (the server is EUPL‑1.2), but it counts `pathname + search` (our routes are in the hash), has no DNT/GPC
  check, `console.warn`s, `alert()`s on `#toggle-goatcounter` and repeats the referrer on every SPA count → own client.
  Owner decisions: site code `numbers-speak` (dedicated site, paths `/#/…`); About line, dashboard private; DNT and
  GPC respected; opt‑out flag + "Ignore IPs" in the dashboard. Own decision, stated to the owner: count only on
  `COUNT_HOSTS` (`endorrfin.github.io`, https) instead of a localhost/LAN blocklist — a fork deployed elsewhere would
  otherwise count into this dashboard.
  Built: `src/lib/analytics.ts` (pure `hitFor` · `skipReason` · `externalReferrer` · `countUrl` · `send` ·
  `applyOptOut` / `storedOptOut` · `createTracker`; browser wiring `trackPageview`), constants in `lib/links.ts`, two
  effects in `App.tsx` (opt‑out flag first, then the page view keyed on `path`); About: a full‑width panel "Anonymous
  visit counts / Знеособлена статистика" under the four principle cards (a fifth card left an orphan in the 4‑column
  grid) + the owner‑only "not counted" line in it (`AboutPage` takes optional `params`).
  Size: initial `index` chunk 39.38 → 40.21 kB gzip as Vite reports it (+0.83 kB; `gzip -9` 39,024 → 39,850 B, raw +2,043 B) —
  within the 1 kB budget.
  Tests: `test-analytics.ts` (21 — route → path incl. 404s and query‑only variants, every skip rule, request URL,
  transport fallback, opt‑out, one view per navigation, referrer on the first view only, deferred send, silence on
  throw, SSR no‑op, jsdom on the production URL with a browser UA → one beacon per navigation after idle, jsdom's own
  UA and localhost → no request); smoke: the About panel EN + UK, the opt‑out line only with `?no-count=1`, and a
  network spy — 0 fetch / sendBeacon / Image across every render. `verify` green in a scratch copy (26 test files ·
  982 smoke checks · build).
  Playwright on the built site (Chromium 1194, served under the production URL through `route`): a visitor → one
  POST beacon per navigation (8 for 8, incl. Back), the first sent after first contentful paint, `p`/`t`/`r`/`s`
  correct, settings changes not counted, 0 cookies, localStorage = the pre‑existing lang/theme keys only, 0 page
  errors, 0 console messages; DNT · GPC · webdriver · HeadlessChrome UA · 127.0.0.1 → 0 requests; opt‑out → 0 requests
  (incl. the visit that sets it and a reload), `=0` → counted again; counter blocked / offline / HTTP 500 → one attempt
  per navigation, no retry, 0 page errors, UI intact — Chrome still prints one "Failed to load resource" network line
  per failed request (the browser's log, not the page's).
  Docs: PROJECT‑BRIEF §4 explicit exception (+ §5, §6), PLAN v0.5 (A4/B4, A9/B9), README EN/UA "Visit statistics",
  CHANGELOG line, this file §2/§3/§8/§12/§13. Browser‑check script: `scripts/_e2e-analytics.mjs` (gitignored; needs
  Playwright + Chromium — run from the cloud sandbox). Branch (proposed) `s3-an-goatcounter`.
  Owner steps: register the site `numbers-speak` on goatcounter.com; in its settings add your IPs to "Ignore IPs";
  open `#/about?no-count=1` on every own browser/device; after the deploy, check the first visits in the dashboard.
  Owner (2026‑09‑25): site `numbers-speak` registered; GoatCounter Settings → "Data collection": **User‑Agent,
  Country, Region off** (Sessions, Referrer, Size stay on; Language, Individual pageviews off by default) — so
  About/README say IP and User‑Agent serve only to tell unique visits apart (in memory, ≤ 8 h). Turning any of
  them back on = update both texts. GoatCounter's `<script … count.js>` snippet is **not** added (our client
  replaces it; both = double counts). Dashboard path links = site "Domain" + path, so
  with paths `/#/…` a plain `endorrfin.github.io` domain opens the portfolio landing, not the gallery.
  Open: only Chromium was driven end to end (Safari's no‑`requestIdleCallback` path is covered in jsdom); ad blockers
  that list goatcounter.com make the numbers a lower bound; the shell writes the lang/theme preferences on first load
  (pre‑existing, not identifiers).
- **S3‑aa fix** (2026‑09‑25, owner report) — `air-attacks-on-ukraine` angle D (largest attacks) showed “shot down or
  suppressed” as `destroyed` only, so reports from Jul 2024 – Jul 2025 lost their locationally lost drones (9 Jul 2025:
  303 of 741 = 41 % instead of 718 = 97 %), unlike A and C. `ReportTotals` now carries `lost`, `stopped` and
  `stoppedShare = rate()` of the report's own items (rated items only, as in C); tooltip, intro sentence and table use
  it; the tooltip adds “of them locationally lost”. Only 2 of the all‑time top 15 changed (9 Jul 2025, 23 Dec 2025).
  Test group added to `test-air-attacks.ts` (the 9 Jul numbers; every largest report equals `rate()` of its items).
  CHANGELOG “Fixed” line. `verify` green in a scratch copy.
- **Portfolio link removed** (2026‑09‑25, owner) — the About page no longer links to the portfolio landing
  (`PORTFOLIO_URL` in `lib/links.ts` and the `ui.portfolio` string deleted). Plan documents still describe D10
  (a card for the gallery *on* the landing) — unchanged; that is about the landing, not a link from the site.
- **S3‑fx** (2026‑09‑25) — the two §13 backlog items (owner‑approved in S3‑rb). Audit on the built site (Playwright,
  Chromium): no shared pager — the same ‹ select › block and `pageOptions` were copied into 7 pages (gdp‑by‑country,
  gdp‑ppp‑per‑capita, population‑by‑country, land‑area, crime‑index, global‑peace‑index, births‑deaths‑per‑day);
  `.controls .field` (`flex: 1 1 10rem`) let the field shrink, the two buttons took 83 px and the select kept 44 px of
  text room for a 62–68 px label → clipped at 360 and 390 on all 7, at 768 on GPI and births‑deaths‑per‑day; no
  horizontal scroll anywhere. `renderRankedBar`: domain `[0, page max]`, so GPI page 1 (1.161–1.538) drew 75–100 %
  bars and a phone axis of just "0 · 1".
  Owner decisions (one question, all as recommended): (a) keep ‹ select ›, sized so it never clips, the field wraps
  instead of shrinking; (b) baseline on `global-peace-index` only — GDP, population, density, robots and Numbeo 0–100
  keep 0 (zero is part of those scales); (c) axis title + first tick = baseline.
  Built: `pageRanges(total, size)` in `lib/paginate.ts` (a last page of one row is "166", not "166–166"; an empty list
  is one page "0"); `components/viz/Pager.tsx` (the whole Rows field, `--pager-ch` = longest label) replaces the block
  in all 7 pages; CSS `.pager select { flex: 1 1 0; width: auto; min-width: calc(var(--pager-ch) * 1ch + 3rem);
  tabular-nums }` + `.controls .field-pager { flex: 0 0 auto }`. `renderRankedBar` options `baseline` (default 0) and
  `axisLabel`, pure `rankedBarDomain` + `axisTicks`, `.clamp(true)`; `RankedBar.tsx` passes them through; `.rb-axis-label`
  (`--tx2`, 12 px). GPI: `baseline={SCORE_MIN}`, title EN "Score on a 1–5 scale · bars start at 1" / UK "Бал за шкалою
  1–5 · стовпці від 1" (numbers from `SCORE_MIN`/`SCORE_MAX`), the same words in the chart's `aria-label`.
  A first build put the › button outside the row at 768 (the `width: 100%` of `.field select` inside a content‑sized
  field — §12); fixed before the final check.
  Tests: `test-ranked-bar.ts` 10 → 16 (no option = same SVG as baseline 0, domain/ticks from 0, no title; baseline
  → widths ∝ value − 1, IS/HU 0.30 vs 0.75 from 0; values at/below the baseline → 0 px, never negative; `axisTicks`;
  title above the ticks, +16 px, removed when unset, text not markup; phone layout at x = 0, ellipsis + `<title>` at
  160 px); new `test-pager.ts` (7: GPI ranges, one‑row last page, empty list, every range = `paginate` from/to for
  totals 1–300 × sizes 10/15/25, ≤ 7 characters on every real entry, CSS guard, every paged entry uses `<Pager>`);
  mutation check — dropping the baseline or restoring the shrinking field fails them. Smoke 982 → 999 (GPI pager
  markup, `--pager-ch:7`, disabled ‹ on page 1 and › on page 11, EN + UK wording, no pager in the table view; crime
  last option "166"). Old vs new renderer without options: 28 fixtures (4 row sets × 7 widths) byte‑identical.
  `verify` green in a scratch copy (27 test files · 999 smoke checks · build; GPI chunk 5.1 → 4.9 kB gzip, shared
  `Pager` chunk 0.76 kB gzip). Playwright on the built site, 7 pages × 360 / 390 / 768 / 1280: pager 212 px, select
  118 px (95 px text room for ≤ 68 px), no control outside its row, no horizontal scroll, 0 console errors; GPI EN/UK,
  dark/light, both orders, page 6 and the table view checked.
  Branch (proposed) `s3-fx-pager-baseline`. Left in the live folder: `dist-s3fx/` (gitignored builds for the
  screenshots) and `.git/index.lock.agent-stale-2026-09-25` — this session ran `git status` in the live folder
  against §12; the lock was renamed so git is not blocked — both safe to delete.
  The gallery card preview of GPI already used the 1–5 scale since S3‑th (`extremeRows(…, [SCORE_MIN, SCORE_MAX])`),
  so card and page now agree.
  Owner's Safari check (Responsive Design Mode, 2026‑09‑25): GPI at 360 (dark, light), 390 and 768 (light) — pager
  not clipped (Safari's ⌃⌄ arrow fits), axis title above the ticks, first tick 1 at the bars' start, no overflow.
  Open: Safari with the longest label (`?page=11`, "151–163") and `births-deaths-per-day` at 768 not shown yet;
  pre‑existing, not changed: a segmented group's label ("View") sits lower than the field labels in the same row
  (2.25 vs 2.6 rem controls).
- **S3‑re** (2026‑09‑25) — real estate (CATALOG #9, #14). Step 0 = data audit (owner: build only if the result is rich).
  Legacy #9: 15 rows, one metric, no source or date (files of 14 Aug 2025), page title "Robotization", Hong Kong under
  🇨🇳, "Queens (New Yourk)" — most likely Numbeo item 100 (city centre, US$); the same cities now differ by −35…+30 %
  (Hong Kong −13 %, Seoul +30 %, Beijing −35 %), Monaco / Santa Barbara / Queens are not in today's ranking, and Numbeo's
  city history is paid → not reproducible, not used. Legacy #14: no source and partly invented (Vinnytsia and Chernivtsi
  exactly +50 a year, Zhytomyr +30; 60 of 95 values multiples of 50; Kyiv 1,830 → 1,293 → 1,800); its direction
  contradicts LUN (new builds, Jan 2022 → Jan 2025: Ivano-Frankivsk +61.5 % vs +6 %, Rivne +43.1 % vs −3 %).
  Sources checked (in-app browser): Numbeo 516 / 514 / 402 cities (terms: personal website + link, no automated
  collection); Ukrstat house price indices — Ukraine only (one REGION), quarterly since 2016 Q1, CC BY 4.0, OLX-based
  with 2025 = 100 from 2026; NBU Financial Stability Report (June 2026, xlsx) — national indices (Dec 2018 = 100), Kyiv
  price-to-income and price-to-rent monthly since Dec 2009, sale agreements quarterly since 2021 and by oblast, "only
  with a link to the source"; DIM.RIA (Kyiv + 35 cities) and LUN publish current snapshots only, no reuse terms found.
  Owner decisions: #9 by priority — Numbeo, three measures, a row = a city with its country's ISO flag (HK = HK), 15 per
  page, Ukrainian names from Wikidata + owner review; #14 — the owner writes to LUN, and without data the next step is an
  audit + improvement plan of the existing entries, right after #9.
  Built (#9): `data.ts` (one file, Numbeo's rank per measure; the parser checks ranks run 1…N and values never rise;
  premium and median derived), `state.ts` (`?metric=centre|outside|income`), `index.tsx` (tabs = the measures present in
  the file; KPIs: leader · median · first Ukrainian city; RankedBar + Pager + region filter; two table layouts),
  `preview.ts` (top five centres + most ÷ cheapest; falls back to years of income), `data-raw/real-estate-world/`
  (`prep.ts` — price tables optional, a partial copy fails; `extract-xlsx.py`; `city-names.csv` 402 names, 44 `review`;
  README with sha256). Shared: `data-raw/_shared/numbeo.ts` (NUMBEO_ALIASES moved out of crime-index prep — its two
  JSON files re-generated byte-identical), `formatUsdPrice` / `formatYears` in `format.ts`, CardPreview shows a row's
  name over its code (a city row keeps its flag), `generatePreviews` builds published entries only (a `soon` card keeps
  its glyph — previews.generated.json unchanged).
  Data now: the Property Prices Index (402 cities; owner's xlsx → txt). Both price tables were blocked by Numbeo's free
  monthly page limit until 1 Oct 2026 (owner's screenshots) → status `soon`: the page offers years of income under the
  "being rebuilt" notice. Wikidata: 358 of 402 Ukrainian names used as labelled; 44 marked `review` (no match, a wrong
  item, or a spelling changed — «Ставангер», «Гейнсвілл», «Керетаро», «Орхус»).
  Tests: `test-real-estate-world.ts` (11: contract and rejections, Numbeo order, premium/median, state, meta.data, the
  raw copies vs the JSON with an independent parser, HK = HK, Kyiv = UA / «Київ», M49 regions, Cyrillic UK names,
  published ⇒ centre prices); smoke: KPIs, pager, both table layouts, EN + UK, region filter, tabs = data. `verify` green
  in a scratch copy (28 test files · 1,060 smoke checks · build; chunk 6.1 kB gzip). Playwright on the built site
  (Chromium): 48 views (EN/UK × dark/light × 360/390/768/1280) — no horizontal scroll, nothing outside the column,
  0 console messages.
  Owner steps: from 1 Oct copy the two price tables (`data-raw/real-estate-world/README.md`), review the 44 names; then
  publish (status, CHANGELOG line, `test-previews` count 15 → 16) and name the ≈ 110 cities that only the price tables
  list. Branch (proposed) `viz/2026-09-real-estate`. Left in the live folder: `dist-s3re/` (gitignored — site.tgz, the
  two files of the first copy attempt, screenshot copies) — safe to delete.
  Open: Numbeo is crowd-sourced (small cities have few contributors; Monaco is not ranked); Lagos (101.8 years) stretches
  the first page of the income tab; #14 waits for LUN.
- **S3‑re, rebuild** (2026‑09‑27) — the owner found the first version (one ranking, three tabs) too thin and supplied
  all three Numbeo tables in `docs/data/Real estate.xlsx` (27 Sep: centre 516, outside 514, index 402 → 528 cities).
  Owner decisions (AskUserQuestion): all four angles + search/compare, Ukrainian cities highlighted by default.
  Data: `extract-xlsx.py` takes a sheet number; `city-names.csv` → 528 names + WGS 84 coordinates (Wikidata P625 via the
  Query Service in the in-app browser; 54 `review`); `prep.ts` — price tables required again, URL ids `<name>-<iso>`
  (NFD, ł/ø/æ… by hand; a duplicate id fails), `rentOutside`, and the map layer `land-110m.json` from world-atlas 2.0.2
  (sha256 pinned; Antarctica dropped; Equal Earth fitted to 1000 px; one path, 19 kB gzip). `data.ts` v2: `id`, `lat`,
  `lon`, `rentOutside`; `MEASURES` (8) with `measureValue` / `rankByMeasure` / `allRanks` (derived premium and m² a
  year, ranks for measures Numbeo does not rank), `rankCorrelation` (Spearman), `parseLand`. `state.ts` v2: `show`,
  `measure`, `region`, `page`, `view`, `cities` (≤ 5, `none`, absent = default), `sort`. Page: `index.tsx` (shell,
  angle tabs, `CityPicker` — native `<datalist>`, chips, presets) · `angles.tsx` (six angles + one table of all
  measures) · `measures.ts` · `text.ts`. New chart cores (jsdom tests `test-scatter-swarm.ts`): `Scatter` (log axes,
  median guides, quadrant captions, labels only for highlighted dots, nearest-dot hover), `Swarm` (beeswarm with dodge,
  reference lines in their own band, label lanes), `Dumbbell` (○ outside ● centre on a shared log axis, row hover),
  `PointMap` (pre-projected land, own Equal Earth, region zoom, dot size by class); `RankedBar` gets an opt-in
  `emphasis` (accent band + bold label; rows without it render as before). Shared: `formatSquareMetres`,
  `formatPercentTick`. Colours: regions for identity, the validated heat ramp (+ size) for the map's quartiles, the
  accent for highlighted cities, `--c-birth` blue for the waffle fill (one series).
  Findings shown on the page: rank correlation price ↔ years of income 0.12 (396 cities); 130 of 402 cities where a
  full-price mortgage payment exceeds the family's net income; 12 of 508 where the outskirts cost more than the centre;
  median price-to-rent 20.2 years (≈ 5 % gross yield); Kyiv 7.9 m² a year of income.
  Verify (scratch copy): typecheck · lint · check:catalog · check:data (16 published) · 29 test files (+ 17 real-estate,
  9 chart-core, 1 preview) · smoke 1,133 checks · build — page chunk 20.9 kB gzip, `d3-vendor` 24.7 kB gzip (unchanged
  but for `scaleLog`/`pointer`). Playwright (Chromium, built site): 8 views × EN dark 360/1280 + UK light 390 — no
  horizontal scroll, 0 console messages, tooltips on scatter / map / dumbbell; site-wide pass (16 entries × EN/UK ×
  360/1280) — every page draws, 0 console messages. Safari checklist: in the owner's hands (below).
  Owner steps: review the 54 `review` names; Safari (iPhone + macOS) — the datalist suggestions, chip removal, the map
  at 360 px with `?region=europe`, tooltips by tap. Branch (proposed) `viz/2026-09-real-estate`; `dist-s3re/` in the live
  folder is scratch (gitignored) — safe to delete.
- **S3‑uf** (2026‑10‑01) — improvement plan item 1: «Ukraine in focus» on the six country rankings with `RankedBar` +
  `Pager` (gdp‑by‑country, gdp‑ppp‑per‑capita, population‑by‑country, land‑area, crime‑index, global‑peace‑index).
  Audit: none of them highlighted Ukraine (only text notes on population/land/crime and the GPI subtitle); Ukraine is
  in all 17 lists (tab × year × order × sort) — e.g. GDP 2025 58/218, PPP 2025 99/185, population 40/237, density
  149/237, land 45/234, homicide 68/166 (UNODC year 2021), Numbeo 68/148, GPI 160/163 (4th in "least peaceful first");
  in Europe it is last by GDP per capita (45/45) and PPP 2025 (41/41). robotization: not among IFR's 22 economies.
  Owner decisions (one question): **B** — Ukraine by default + any countries (≤ 3, datalist, `?focus=ua,pl`, `none` =
  off, absent = Ukraine), shared with the real‑estate city picker; KPI = the value next to the Finder button, a
  `kpi-home` tile only where a KPI row already exists (ppp, population, land — land's tile follows the size ranking
  like its other KPIs); robotization — no note; births‑deaths‑per‑day keeps its own "Find Ukraine" button.
  Built: `lib/focus.ts` (pure: `parseIdList`/`idListParam` — real‑estate `?cities=` now uses them, same behaviour;
  `parseFocus`/`focusParam`/`resolveFocus`/`normalizeFocus` — a picked "Ukraine only" goes back to the canonical URL;
  `focusJump` — page in the region‑filtered list if the region keeps the row, else page in the whole list with
  `region: 'all'`); `components/viz/Finder.tsx` (moved from real‑estate angles.tsx, generic items + optional value),
  `FocusPicker.tsx` (moved from real‑estate `CityPicker`, generic options/keys/presets; a chip or preset clears the
  status message — new), `CountryFocus.tsx` (picker + Finder for ISO rows; names in EN and UK and the ISO code pick a
  country), `focusText.ts` (their words — kept out of `i18n/ui.ts`, which is in the initial chunk: 43.16 → 42.67 kB gzip
  after the move; before S3‑uf 42.62). Classes `.re-picker*`/`.re-chip*`/`.re-preset`/`.re-find*` → `.fp*` / `.finder*`
  (same rules; real‑estate looks unchanged). Pages: `focus` in each `state.ts`; rows get `emphasis` (S3‑re accent band);
  tables `tr.is-home`; `meta.updated` 2026‑10‑01. UK placeholder shortened to «Назва країни…» (the longer one was cut at
  360 px).
  Tests: `test-focus.ts` (8: URL parse/serialize, default, normalize, real‑estate parity, jump math, real data — every
  list × all/europe/asia → the opened page shows Ukraine, guard: every Pager + RankedBar page whose data has UA renders a
  Finder, emphasis and `is-home` — mutation‑checked); state tests of 5 pages + `focus: null`; smoke 1,133 → 1,343 (per page EN +
  UK: button «Україна · №N», "of N", chip, tile or value, one `is-home` row, `focus=none`, `pl,ua` order, `pl`,
  `region=asia`, unknown code; hostile `focus` in the generic variants); three old smoke checks moved inside the
  `<table>` (the datalist lists every country). `verify` green in a scratch copy (30 test files · 1,343 smoke checks ·
  build; page chunks +0.2–0.3 kB gzip, shared FocusPicker 2.3 kB + CountryFocus 0.7 kB gzip). Playwright (Chromium,
  built site): 10 targets × EN/UK × 360/390/1280 — only the known «small: a.» noise; click run at 360/1280: Finder from
  `?region=asia` → `page=4` without region, one emphasised row, three countries then "Up to 3" message, presets, Clear →
  `focus=none`, no horizontal scroll, 0 console messages.
  Owner steps: Safari checklist (below in the report). Branch (proposed) `feat/2026-10-ukraine-focus`. `dist-s3uf/` in
  the live folder is scratch (gitignored) — safe to delete.
  Open: the picker adds ≈ 200 px above the chart on a phone; the URL writes the comma as `%2C` (the router's
  URLSearchParams; `?focus=ua,pl` typed by hand works too).
- **S3‑ps, audit** (2026‑10‑01) — primary sources instead of intermediaries (plan item 2), step 0 only.
  births‑deaths‑per‑day: World Population Review = UN WPP 2024 medium variant ÷ 365.25 (≤ 0.07 % off WPP ÷ 365); WPP 2026
  is **not out** (population.un.org: "2024 Revision", checked 2026‑10‑01); the compact xlsx in `docs/data` has
  `Births (thousands)` / `Total Deaths (thousands)` for 2026 (238 rows incl. World; +XK, +BQ vs our 235); UA 663 / 1,444
  per day, world 363,023 / 174,349. gdp‑by‑country: WB API `NY.GDP.MKTP.CD` / `NY.GDP.PCAP.CD` (lastupdated 2026‑07‑13)
  equals our Worldometers values < 0.1 % for every WB economy; differences only Tuvalu (ours IMF*, WB now has 2024/2025)
  and Kosovo (WB only); 33 (2025) / 19 (2024) `*` rows have no WB value. land‑area: WB `AG.LND.TOTL.K2` (FAO, 2023) —
  160/214 equal, 187 within 1 %; AE 83,600 vs 71,020, ER 101,000 vs 121,178, ET 1.00 vs 1.13 M, GY −6.8 %, DK +6.1 %,
  SD −5.5 %; UA 579,320 vs 579,400, RU equal; WB "surface area" unusable for total area (CA 15.6 M km²); 19 territories
  missing in WB (TW, EH, RE…). births‑deaths‑ua: no consolidated official set on data.gov.ua — needs the owner's source.
  Owner decision: S3‑ps = births‑deaths‑per‑day → UN WPP only (gdp, land, births‑deaths‑ua deferred); implementation in
  the next session.
- **S3‑oil** (2026‑10‑07) — new entry #32 `oil` **published** (owner request): “Oil: who uses it and who sells it,
  1965–2025 / Нафта: хто споживає і хто продає, 1965–2025”, rubrics `economy` + `world`. Step 0 = verification of the
  owner's `docs/data/Oil/Oil.xlsx` (three Visual Capitalist charts, Sep 2025): all three cite EI Statistical Review 2025
  (data 2024) — consumption top 25 = 25/25 rows of the EI 2025 table; U.S. (11/11) and China (17/17) imports = the EI
  inter-area matrix × one factor (≈ 20.05 kb/d per Mt); EIA agrees with the U.S. rows ≤ 0.3 %, China customs with the
  named Chinese suppliers to 0.1 Mt. Misleading in VC: regions mixed with countries (“S. & Central America” > Mexico;
  China's largest bar “Other Middle East” ≈ Oman + Qatar + oil relabelled as Malaysian).
  Owner decisions: build on EI 2026 fully with attribution and write to EI (its terms: quoting with attribution OK,
  “extensive reproduction of tables” needs permission); China = customs as recorded + note; Jan–Jul 2026 for the U.S.
  as a partial year; Ukraine = focus in the ranking, no own tab; five angles incl. trade flows now.
  Data (`data-raw/oil/`, README with sha256): EI 2026 narrow-format xlsx → consumption 1965–2025 (79 countries + USSR
  1965–1984, world 103,039 kb/d); EI 2026 PDF p. 45 → crude trade 2025 (21 × 15 areas, row/column totals checked);
  EIA .xls (curl, release 2026‑09‑30) → U.S. imports 1973–2025 + Jan–Jul 2026 (before 1993 up to 335 kb/d not
  itemised — shown as such); UN Comtrade preview API → China HS 2709 by partner 2024–2025 (579.0 Mt in 2025, GACC
  578). The owner's `EI-Stats-Review-ALL-data.xlsx` is the **2025** edition (not used: one vintage). prep cross-checks:
  EIA monthly 2025 = annual; customs = EI for six suppliers; EIA Canada ≈ EI Canada → US (< 1 %).
  Page: `src/viz/oil/` — `data.ts` (four parsers + derivations), `state.ts` (`?show=consumption|race|us|china|flows`,
  `metric`, `region`, `page`, `year` per angle, `side`, `focus`; parameters of other angles dropped from the link),
  `index.tsx` (angle tabs A–E + view), `consumption.tsx` (RankedBar + Pager + CountryFocus, per person via the
  population-by-country file, KPIs, ten-year change), `race.tsx` (BarRace player 1965–2025), `imports.tsx` (U.S.:
  period select incl. partial year + YearChart of the five largest suppliers ever; China: 2024/2025, ≈ kb/d, US$ per
  barrel, relabelling note computed from the data + EI's “Other Middle East”), `flows.tsx` (StackedRows buyers /
  sellers in six groups, sector palette), `text.ts`, `common.tsx`, `meta.ts`, `preview.ts` (top five consumers;
  key = top two's share, 36 %). Shared: `formatKbd` / `formatKbdTick` / `formatBarrels` / `formatChangePct` in
  `format.ts`; `countries.ts` names SU (USSR) and AN (Netherlands Antilles), no flag for either.
  Facts on the page: US + China 35.7 % of world use; Ukraine 285 kb/d, 47th of 79 (1.27 M b/d in 1985, −77.6 %);
  Singapore first per person (bunkers); Canada 63.4 % of U.S. crude imports in 2025, Venezuela 2nd in Jan–Jul 2026;
  China: Russia 17.4 %, “Malaysia” 3rd (64.7 Mt), no Iran in customs; Middle East 43 % of inter-area exports, China
  26.3 % of imports.
  Tests: `test-oil.ts` (10: contracts + rejections, rankings, race frames, US/China/trade derivations, state, shipped
  files vs raw CSV, sources agree); `test-previews` 16 → 17 entries + oil card; `test-focus` guard + `oil`; smoke
  1,343 → 1,479 (every angle EN + UK, tables, partial year, 1980 remainder, China 2024 without the EI note, hostile
  params, no NaN/undefined/unfilled placeholder). `verify` green in a scratch copy (31 test files · 1,479 smoke
  checks · build; oil chunk 18.8 kB gzip; initial `index` 42.76 → 45.01 kB gzip, measured against the same build without `oil`: the eager manifest text
  (long bilingual description) + the card preview — S3‑lz, lazy “About the data”, would take most of it back). Chrome on the
  built site (1920 px): all five angles draw, 0 console errors; the phone-width check could not run (Chrome
  throttled the background tab) — owner step.
  Branch (proposed) `viz/2026-10-oil`. Owner steps: letters to EI (statisticalreview@energyinst.org) and UNSD
  (comtrade@un.org); confirm the Comtrade stance (applied by analogy with EI); phone + Safari check of the five angles.
- **S3‑el** (2026‑10‑07) — new entry #33 `electricity` **published** (owner request): “Electricity: who generates it and
  from what, 2000–2025 / Електроенергія: хто виробляє і з чого, 2000–2025”, rubrics `world` + `economy` + `ukraine`.
  Step 0 (previous turn): sources surveyed; no open city‑level consumption in Ukraine (DSO ≈ oblast, closed since 2022);
  owner picked angles A·B·C·D·F·G·H·I of the plan and Ember as the one source. The owner's `docs/data/electricity`
  export is OWID (total generation only, intermediary) — not used; Ember's long‑format files were reachable from the
  device this time (curl) → `extract-ember.py` (stdlib) → `ember-yearly.csv` (countries + World 2000–2025) and
  `ember-europe-ukraine.csv` (Ukraine 1990–2022); `extract-wb.py` → WB access + population 2000–2024; Energoatom's
  *Звіт про управління 2021* p. 49 typed into `energoatom-2021.csv` (energoatom.com.ua answers 403 to the agent — owner
  download; the other owner PDF is the radioactive‑waste report, not used). README with sha256 + decisions.
  Owner decisions: rankings on **2024** (Ember 2025 = 91 of 214 countries), world totals to **2025**; Ukraine in the
  rankings with its last published year (2022, “*”) and the reason stated on the page (Ukrstat notice of 5 Dec 2024 —
  the martial‑law reporting law; Ukrenergo stopped publishing on 24 Feb 2022).
  Page `src/viz/electricity/`: `data.ts` (five contracts, competition ranks — 121 countries at 100 % access share a
  rank), `state.ts` (`?show=producers|mix|world|race|carbon|access|ukraine`, `metric`/`order` read per angle,
  `source`, `year`, `region`, `page`, `focus`), `common.tsx` (RankingFrame: region · Pager · CountryFocus · status ·
  legend; UkraineGap; DatedNote), `ranking.ts` (hook + “*”), one file per angle, `meta.ts`, `preview.ts` (coal vs
  renewables since 2000; key 33.8 % / coal 33.1 %). Shared: `formatTwh`/`formatTwhTick`/`formatMwh`/`formatGramsPerKwh`;
  `POWER_COLOR` = `--c-power-*` aliases of the six validated sector marks (coal neutral · gas blue · nuclear purple ·
  hydro/bio green · wind light blue · solar ochre — no new validation); `StackedRows` opt‑in `emphasis` (+ CSS).
  Facts on the page: renewables passed coal in 2025 and solar passed wind; China 32.6 % of 2024 generation; Iceland
  48.4 MWh a person; 657 M people without electricity, 88 % in Sub‑Saharan Africa; Ukraine 300.7 TWh (1990) → 111.5
  (2022), nuclear 55.1 % in 2021; Zaporizhzhia NPP 23.1 % of Ukraine's 2021 generation, 41.9 % of nuclear output.
  Tests: `test-electricity.ts` (13: contracts + rejections, ranks/ties, state, shipped files vs raw CSV, both Ember files
  agree, race end check), `test-previews` 17 → 18, `test-focus` guard + `electricity`; smoke 1,479 → 1,636 (every angle
  EN + UK, tables, hostile params, the Ukraine note). `verify` green in a scratch copy (32 test files · build;
  electricity chunk 20.9 kB gzip; initial `index` 45.01 → 47.06 kB gzip — the eager manifest + card preview, like oil).
  Render check: jsdom with a real width (960 / 360) — all eight views draw, emphasis on RankedBar and StackedRows, 0
  console errors. Chrome on the built site could not draw (the agent's window is hidden → no requestAnimationFrame) —
  phone + Safari check is an owner step.
  Branch (proposed) `viz/2026-10-electricity`. Open: Ember's estimates for tiny territories (1,000 g/kWh) and
  Turkmenistan (1,306) show at the top of “dirtiest first”; Lesotho has no generation in Ember (not ranked).
  Follow‑up (owner, same day): flags on the “From what” angle — `StackedRows` got an opt‑in `imageUrl` (20×15 flag between
  the label and the bar; before the label on phones; `.sr-flag` ignores the pointer); rows without it draw as before.
- **S3‑nw** (2026‑10‑07, owner report: 18 of 18 cards “New”) — the 30‑day window alone marked the whole gallery (first entry
  17 Sep) and the New tab repeated All. Owner decision: keep 30 days, cap at 4 — `NEW_MAX`, `newIds(items, opts)` (visible
  entries in the window, newest `added` first, equal dates by id), `isNew` → `inNewWindow`; `inTab` takes the set;
  `CatalogPage` and `VizPage` share it. Today: electricity, oil, crime-index, global-peace-index. `test-filter` +1 (cap,
  ties, draft only in dev). Scratch copy: typecheck · lint · check:catalog · 32 test files · 1,636 smoke checks — green.
  Branch (proposed) `s3-nw-new-badge-cap`.
- **S3‑cp** (2026‑10‑07) — «Україна в цифрах / Ukraine in numbers» (`#/c/ua`), item 1 of the new plan
  `docs/IMPROVEMENTS.md` (owner asked for a written plan; it merges `docs/info.txt` items 2–6 with the review of
  2026‑10‑07). Step 0 audit: Ukraine is in 25 lists of the gallery (all but IFR robots and OECD time use); rank 1 means
  different things (largest GDP, most peaceful, most deaths per birth); years differ (UNODC 2021, Ember 2022, WPP
  2025/26); 121 countries share rank 94 at 100 % electricity access. Owner decisions: only `#/c/ua` public, data for
  every country; neutral — no good/bad colours, a 1…N line with a dot + “#1 = …” under each name; name «Україна в
  цифрах», top‑bar link + banner on the Ukraine tab; mockup approved (v2: sections with a heavy rule + display heading);
  all five mockup questions as recommended (18 rankings, latest year, one variant; “Not in the data” line; rank change
  where the source has the previous edition; KPIs population · GDP · deaths per birth · GPI; “About Ukraine only” from
  the card previews' key figures). Built: contract `catalog/facts.ts` (19 tables in `FACT_ORDER`, rows `[code, rank,
  value]` in the page's list order, `years` / `marked` / `prev`, `link` + `pageSize` so a row opens the page that shows
  the country), `factKit.ts`, ten `src/viz/<id>/facts.ts`, `scripts/gen-facts.ts` + `scripts/lib/facts.ts` →
  `public/data/country-facts.json` (29.5 kB gzip), `check:catalog` staleness + budget, `gen:facts` in prep / verify /
  predev / prebuild; route `country` + `hrefCountry`, page counter `/#/c/ua` (other codes `/#/404`), `App` sends a code
  without a profile straight to NotFound; `lib/home.ts` (HOME_CODE moved out of focus.ts, re‑exported there, so the
  shell does not pull focus.ts); `lib/profile.ts` (ties, own year, borders, change, link with `page` and — for other
  countries — `focus`); `components/country/` (CountryPage, text.ts with Ukrainian plurals, factFormat.ts); TopBar link
  (“Україна” / “Ukraine” under 760 px, full accessible name), banner on `#/t/ukraine`; `.prof-*` / `.country-*` CSS.
  Tests: `test-facts.ts` (10: order + budget + freshness, Ukraine's 18 places, raw‑file cross‑checks (population, GPI
  with its rank changes, land), ties / own years / borders / changes, links and pages, competition ranks, 10 validator
  rejections, no country literal + every CountryFocus page has facts.ts, route + counter path, words and numbers EN/UK).
  Smoke 1,636 → 1,708 (loading and ready states EN + UK, 18 rows, 6 sections, hrefs with page, no NaN / placeholders,
  404 for PL and `ukr`, top bar `aria-current`, banner only on the Ukraine tab). `verify` green in a scratch copy (33
  test files · 1,708 smoke checks · build); initial `index` chunk 47.06 → 47.60 kB gzip, `CountryPage` chunk 5.3 kB
  gzip. Playwright (Chromium 1234 via playwright-core 1.62 in the scratchpad, built site under the production URL):
  360 / 390 / 768 / 1280 EN dark and UK light — no horizontal scroll, nothing outside the column, 0 console messages;
  GDP row → `#/v/gdp-by-country?page=4`, access row → `?page=14&show=access`, Ukraine on the opened page; `#/c/pl` →
  404. One fix from the screenshots: the rank column 8.5 → 11 rem (“shared 94–214 of 214” overlapped the line).
  Branch (proposed) `feat/2026-10-ukraine-in-numbers`.
  Owner (2026‑10‑07): the short “Україна” in the top bar next to the gallery's tab — fine as is; Safari — OK; next item
  S3‑lz (fresh session, prompt in `docs/IMPROVEMENTS.md` §4).
  Open (phase 2): robot density lists only 22 economies and its page shows the top 15 — a country ranked 16–22 would open
  a page without its row.
- **S3‑lz** (2026‑10‑07) — faster first load: entry descriptions and sources out of the initial chunk (plan item 2,
  `docs/IMPROVEMENTS.md`). Step 0 (9 scratch builds, manifests inlined minus one field, `gzip -9` of `index`): of
  47.4 kB, `description` 18.1 · `sources` 3.8 · `subtitle` 1.3 · `tags` 0.9 · `data` 0.2 · `d3Modules` 0.1 · origin
  details 0.02; all page‑only fields together 22.5 kB (−47 %); each entry cost ≈ 1.25 kB of `index` (≈ +19 kB more by
  33 entries). Owner decisions (AskUserQuestion): **A** — `gen-catalog` splits, `meta.ts` stays one file (not two
  authored files, not JSON in `public/`); panels draw the card part at once and the rest when the manifest arrives.
  Built: `CARD_FIELDS` / `VizCard` / `toCard` (`types.ts`); `gen-catalog` async — evaluates each `meta.ts` (folder id
  checked), writes `VIZ_CARDS` (JSON literals, key order = `CARD_FIELDS`) + `VIZ_META_LOADERS`, returns the card gzip
  size; `CARD_BUDGET_GZIP` 400 B per entry on average in `check:catalog` (now 265); `catalog/index.ts` (`getMetaLoader`,
  `loadCatalog`), `catalog/details.ts` (`useDetails(id | null)` — nothing loads for unknown/hidden ids; failed load not
  cached, “Try again”); `AboutData`/`HowBuilt` take `card` + `details` (one “Loading…” line per panel, `aria-busy`
  while loading; new `ui.detailsLoadError`); `filter.ts`, `FilterBar`, `VizCard` typed on cards; `check-data` and
  smoke section E on `loadCatalog()`; Vite dev plugin `numbers-speak:gen-catalog` (re‑runs gen on add/change/unlink
  of `src/viz/*/meta.ts`, one run at a time — checked with a real dev server: edit → regenerated, revert → restored).
  Tests: `test-catalog-split.ts` (6: `toCard` fields and order, `CATALOG` = `toCard` of every manifest, no static
  `viz/` import / description / source URL in the generated file, guard — only an entry's own files import its
  `meta.ts` and nothing outside `src/viz` imports a viz folder, budget (cards + descriptions would break it),
  `loadDetails` cache / unknown id rejects uncached / prime); smoke 1,708 → 2,164 (every page EN + UK before the manifest:
  title, dates, `aria-busy`, two loading lines, no sources; after: first description paragraph, every source href, a
  d3 module, not busy). Mutation checks: `description` added to `CARD_FIELDS` → check:catalog “1265 B per entry” +
  test red; a shell file importing `oil/meta` → guard red; an edited title without gen → STALE.
  `verify` green in a scratch copy (Node 25.7.0; 34 test files · 2,164 smoke checks · build): `index` **47.60 → 25.56 kB
  gzip** (Vite; `gzip -9` 47,439 → 25,283 B); 18 `meta-*.js` chunks of 1.6–2.9 kB gzip, fetched only on their page.
  Playwright (playwright-core 1.62.1 + cached Chromium 1234, built site under the production URL): gallery 360 EN dark /
  1280 UK light — 18 cards, 0 manifest chunks requested; card click → oil → one manifest chunk, 5 sources; oil,
  electricity, gdp-by-country, real-estate-world at both sizes — panels filled, no `aria-busy`, no “Loading…” left, no
  horizontal scroll, 0 console messages; blocked manifest chunk → the one‑time `chunkReload`, then the error notice
  with “Try again”, chart still drawn (Chrome logs the two blocked requests as `ERR_FAILED`).
  Not in CHANGELOG (nothing new for a reader beyond speed). Branch (proposed) `perf/2026-10-lazy-details`.
  Open: `.nvmrc` says 22 while `package.json` `engines` says `~25.7.0` (npm prints `EBADENGINE`) — align them;
  manifest chunks are all named `meta-<hash>.js` (fine for users; a `chunkFileNames` rule could name them per id).
- **S3‑cp2, step 0 only** (2026‑10‑07) — profile of any country (`#/c/<iso>`), search, `?vs=`. Audit of
  `country-facts.json`: 237 codes, 226 with ≥ 8 of 19 tables (11 small territories with 3–6), every code has a flag and an
  Intl name EN/UK, SU/AN absent; dead ends — robotization ranks 16–22 open a top‑15 page without the row,
  births‑deaths‑per‑day ignores `?focus=`. Owner answers + mockup (https://claude.ai/artifact/DRXpuPsvsNmj8bgLVHptZm),
  then the owner asked what it is for: it duplicates the rankings' `?focus=` + Finder and the Ukraine page, hash routes
  are not indexed, 6–8 h + upkeep. **Deferred**, no code — `docs/IMPROVEMENTS.md` §2.6 (return as `?vs=` on `#/c/ua` only,
  if `/#/c/ua` gets read).
- **S3‑nav** (2026‑10‑07) — “See also” at the end of every visualization page. Step 0: the page ended at “How it's built”
  (back via breadcrumbs only); tag scores found the first pair well (gdp ↔ ppp 7 shared tags, births ×2 7, crime ↔ GPI 4,
  oil ↔ electricity 4) but then noise (`countries`/`ranking` pulled electricity everywhere; time‑of‑life 0 matches); the
  planned “Updated” badge from `meta.updated` would mark 14 of 18 (the gallery is younger than 30 days; six “updates” of
  10‑01 were S3‑uf UI); gallery sorting adds nothing (already newest first, search, 18 cards). Owner decisions
  (AskUserQuestion, all as recommended): only “See also”; manual `related` + score fill; after “How it's built”.
  Built: `VizMeta.related?` + card field; `catalog/related.ts` (`relatedFor`, `relatedScore`, `RELATED_MAX` 3, published
  only, ties → newer `added`, then id); `check:data` rules; `components/viz/Related.tsx` in `VizPage`; `ui.seeAlso`;
  `.related` CSS (the gallery's own `card-grid` — a one‑column override stretched previews to ~430 px at 768 and was
  dropped); 18 × `related` picks (owner may edit; every entry is suggested somewhere — test). `meta.updated` not touched
  (no content change). Tests: `test-related.ts` (7: picks first in order, self/draft/soon/unknown/repeat skipped, generic
  tags, deterministic ties, short lists, real catalog = 3 published + picks kept, no orphan entry); `test-catalog-split`
  fixture + `related`; smoke 2,164 → 2,344 (every page EN + UK before the manifest: heading, 3 cards, not itself, published
  only, first = the first pick); mutation — `related: ['oil', 'nope', …]` on oil → three `check:data` errors.
  `verify` green in a scratch copy (35 test files · 2,344 smoke checks · build); initial `index` 25.56 → 25.84 kB gzip.
  Playwright (playwright-core 1.62 + Chromium 1234, built site under the production URL): oil, time‑of‑life,
  volunteers‑growth, gdp‑by‑country × 360/390/768/1280 × EN dark / UK light — 3 cards, nothing outside the column, no
  horizontal scroll, 0 console messages; a card click opens the page at the top with focus on `<main>` (the first run
  measured mid‑way through the smooth scroll — the check now waits for `scrollY = 0`, 3 clean runs).
  CHANGELOG **Updated** line. Branch (proposed) `feat/2026-10-see-also`. Live dev server regenerated
  `catalog.generated.ts` itself (S3‑lz plugin) — identical to the scratch output.
- **S3‑aa4** (2026‑10‑08) — `air-attacks-on-ukraine` data refresh (owner: A fresh data + C fixes; B — no new angles).
  Step 1 audit (new Kaggle CSV in `docs/data/air-attacks/` vs v211, Python in the scratchpad): 4,152 → 4,202 rows, same 22
  columns, reports to **4 Oct 2026** (were 19 Sep); 0 rows removed, **0 values revised**; 3 new rows dated 19 Sep are
  regional (dropped by rule 1); two new model names stop prep — `3M22 Zircon/P-800 Oniks` → antiship, `Banderol/Dan-T` →
  cruise (owner; one group in the source, 8 launched 22 Sep) in `MODEL_CLASS` + `labels.ts` (EN/UK — `test-air-attacks`
  caught the missing label); two `hidden` rows of 22 Sep carry 0/0 (type named, no numbers) — kept as zero items. Kaggle
  version number not recorded by the owner (README keeps download date + last report date + sha256 `7e35f28e…`).
  HRMMU: the September 2026 update was not published on 2026‑10‑08 → 2026 row stays Jan–Aug; casualties per 100 weapons
  already match HRMMU's months (`launchedInMonths`), so the new tail does not skew it.
  Now: 1,255 reports, 122,712 drones (+3,307), 7,666 missiles (+27), 130,378 launched (card preview); rounded rates and
  the largest attack (7 Sep 2025, 823) unchanged; September 2026 now a full month, October partial. `country-facts.json`
  unchanged. Fix (C): the description said “Five angles” — now six, the calendar named (EN + UK; `index.tsx` header too).
  `meta.updated` 2026‑10‑08, Kaggle + Air Force `retrieved` 2026‑10‑08 (HRMMU sources not re-read — unchanged).
  Tests: tail pins in `test-air-attacks` (last, 1,255 reports, totals, 2026 period) and `test-previews` (130,378, 50
  stacks, partial [0, 49], to 2026‑10) updated — they mirror the prep report and the totals quoted in `meta.ts`; the
  month count is now derived from `first`/`last` (a refresh no longer breaks it); smoke `122,712` / `7,666`.
  `verify` green in a scratch copy (Node 22; 35 test files · 2,344 smoke checks · build; page chunk 18.9 kB gzip, `index`
  25.84 kB gzip unchanged). Playwright (playwright-core 1.62 + Chromium 1234, built site under the production URL): six
  angles × EN dark / UK light × 360 / 1280 — charts drawn, KPI 122,712 / 122 712, card and `#/c/ua` 130,378, no horizontal
  scroll, 0 console messages. CHANGELOG **Updated** line (2026‑10‑08). Branch (proposed) `viz/2026-10-air-attacks-refresh`.
  Open: HRMMU September 2026 (expected mid‑October) — append to the 2026 row on the next refresh. The owner's download in
  `docs/data/air-attacks/` is gitignored; the committed copy is `data-raw/air-attacks-on-ukraine/missile_attacks_daily.csv`.
- **S3‑ai0** (2026‑10‑13) — entry #34 `ai-models` (planned, no page code): data audit + mockup. Sources fetched by curl:
  Epoch AI `all_ai_models.csv` (3,626 models, updated 2026‑10‑08; `notable` 1,078 and `frontier` 138 audited, not used)
  and LMArena `leaderboard-dataset` parquet (`text` + `text_style_control`, split `full`; pandas + pyarrow are
  installed system‑wide). Findings that changed the plan: `notable` misses whole lines (Mistral 5, Llama to 04.2025, no
  Muse Spark) → `all` (Mistral 36, Llama to 10.2025), so `releases-extra.csv` is dropped; Epoch `frontier` since 2017 =
  68 models of ≈ 30 organizations → out of the hero rule; LMArena snapshots before 2023‑12‑06 lack GPT‑4 and models
  later removed from the board are missing everywhere (Claude 1/2.x, Bard Gemini Pro, Gemini 1.5 Pro 0409, Yi‑Large);
  style control is the site default from 2025‑05‑16; lineage is shallow (569 one step, 21 three or more) but wide by
  family (Llama 158 derived from 94 organizations, Qwen 104 / 48); closed models rarely disclose FLOP (Claude 3 of 30).
  Owner decisions (AskUserQuestion, all as recommended): heroes = ≥ 30 days in the LMArena top 3 **or** ≥ 100 derived
  models → OpenAI · Anthropic · Google · xAI · DeepSeek · Mistral · Meta · Alibaba; lanes = companies (Meta = Llama →
  Muse Spark); LMArena splice “what readers saw” (raw `text` to 2025‑05‑15, then style control) from 2023‑12‑06 — days at
  No. 1: OpenAI 501 · Anthropic 256 · Google 222 · DeepSeek 38 · xAI 25; user counts first‑party only — 16 claims
  (ChatGPT weekly 700 M → 1.2 B, Gemini app monthly 450 → 950 M, Meta AI 500 M → 1 B+, Copilot family 150 M, Grok
  117 M from the SpaceX S‑1); Anthropic, DeepSeek, Alibaba publish none. openai.com answers 403 to the agent — read
  through the owner's Chrome (same‑origin fetch); sec.gov needs a declared User‑Agent.
  Mockup (artifact, d3 7.9, EN/UA × dark/light × 1280/360, real numbers): https://claude.ai/artifact/7JEW7eJ7DKes1M4qJ9CrE4
  — approved by the owner with all recommendations (`docs/AI-MODELS-PLAN.md` §3a). v1's brush did nothing: with the full
  period the selection covered the whole strip, so a drag only tried to move it — v2 draws no selection for the full
  period (rule for `renderLanes.ts`). The agent's Chrome window is hidden, so the charts were not seen by the agent —
  the owner's review was the visual check.
  Live folder: `data-raw/ai-models/` only — `extract-epoch.py` → `epoch-models.csv` (3,131 rows since 2017, 0.62 MB),
  `extract-lmarena.py` → `lmarena-text-overall.csv` (239 snapshots, ranks 1–20 + each hero's best, 5,307 rows, 0.50 MB;
  recomputes the days at No. 1 exactly), `heroes.csv`, `user-claims.csv`, README (sources + sha256 + decisions + facts);
  docs: `docs/AI-MODELS-PLAN.md` (findings, §2 final, §3a, §4, §7 → S3‑ai1 prompt), IMPROVEMENTS §0, this file §13/§14.
  No npm, no git, no tests (no code). Branch (proposed) `viz/2026-10-ai-models`.
  Open: early ChatGPT milestones (100–500 M weekly, keynotes / X posts) and Gemini 400 M (I/O 2025, press only) — add in
  S3‑ai1/2 with first‑party links; Epoch's 2026 derived models are still being recorded (12).
  Owner (2026‑10‑13): both OK — the milestones go in only with a first‑party link; angle E marks 2026 as incomplete (“*” +
  a note on the page). Plan §3a rows D and E updated.
- **S3‑ai1** (2026‑10‑13) — entry #34 `ai-models` as a **draft** (dev only): data, page shell and angles A · B · F.
  Data: `data-raw/ai-models/prep.ts` + `raw.ts` (shared with the test) → `public/data/ai-models/` releases (382 lane models,
  the eight companies with their rule evidence, 32 kB / 1.9 kB gzip) · compute (1,242 models with a FLOP figure + disclosure
  per company, 25.5 kB gzip) · origins (counts a year) · arena (239 snapshots, ranks 1–3; drawn in S3‑ai2). Parsers in
  `src/viz/ai-models/data.ts` with `validateDataFile`. The rule is recomputed over every organization in both files and
  names exactly the eight (prep aborts otherwise; test).
  Findings that changed the S3‑ai0 numbers (README decisions 6–9): the mockup put other organizations' models on the lanes
  (GPT‑Neo/J by EleutherAI on OpenAI's, Llama Nemotron by Nvidia on Meta's) → lane = line name **and** the company's own
  organization (`heroes.csv` `epoch_orgs`), case-insensitive (+ `gpt-oss`, `Code Llama`): 416 → 382; derived models counted
  by organization: Meta 197 / 157 orgs, Alibaba 112 / 73 (were 158 / 104), the eight unchanged; OpenAI compute disclosure
  21 of 86 (was 35 of 109). Trend ×4.7 a year, 2024 China 188 vs U.S. 186 — unchanged.
  Page `src/viz/ai-models/`: `state.ts` (`?show=timeline|scale|origins`, `?company=`, `?from/to=YYYY-MM`, `?split=access`,
  `?view=table`), `text.ts` (no judgements, counts and dates only), `common.tsx` (company select, credit, “Why these eight
  companies” with the rule, every company's evidence and the closest outside), `timeline.tsx` (A: Lanes + brush, From/To
  month selects + “Whole period” as the keyboard path, names on the highlighted company's dots for periods ≤ 24 months, two
  tables), `scale.tsx` + `ticks.ts` (B: Scatter, others faint / the eight one dark tone / highlighted accent, top 3 or the
  company's 8 largest labelled, trend segment, zoom buttons + hint; table = 50 largest or the company's), `origins.tsx` (F:
  StackedRows by year, country or weights, 2026 marked “*”). New chart kind `timeline` (label + glyph); tokens `--c-ai-*` =
  aliases of validated ones (no new validation); `formatFlop` / `formatPowerOfTen` / `formatMonth`. A plain wheel never zooms
  (scroll trap) — Ctrl/⌘ + wheel or pinch does: a deviation from the plan's “wheel zoom”, stated to the owner.
  Bundle: `d3-brush` + `d3-zoom` in the `ai-models` chunk only (20.5 kB gzip ≤ 30); `d3-vendor` 24.66 → 24.67 kB gzip; initial
  `index` 25.84 → 26.68 kB gzip (the card + the `timeline` kind and glyph); `Scatter` became a shared chunk (2.8 kB gzip;
  real‑estate‑world 20.2 → 19.0 + 2.8). Rolldown lesson in §12. Deps `d3-brush` / `d3-zoom` declared in package.json (both
  already in the lock as d3's; lock regenerated in the scratch copy — run `npm ci` once).
  Tests: `test-ai-models.ts` (10 groups: rule over all organizations, arena days 1,042 = Σ No. 1, lane rule incl. the
  mockup's errors, shipped files vs raw rows, rejections, trend, origins, periods, ticks/formats, URL state),
  `test-lanes.ts` (9: Lanes in jsdom incl. a real brush drag and click, dodge, label merge; Scatter segments + zoom; zoom
  gesture filter; chunk rule + “no interaction module through the `d3` umbrella”); `test-analytics` and smoke take the
  first *published* entry; smoke: a draft page = 404 outside dev, + 41 ai-models checks (2,429 total). Old vs new
  `renderScatter` without options: 28 fixtures byte‑identical. `verify` green in a scratch copy (37 test files · build).
  Playwright (playwright-core 1.64 + cached Chromium 1243, scratch dev server): A/B/F × 1280 dark EN · 390/360 light UK +
  table — no horizontal scroll, 0 console messages; the merged labels fix came from these screenshots.
  Branch (proposed) `viz/2026-10-ai-models` (continues S3‑ai0). Owner: `npm ci` after pulling (lock); questions in the report.
  Owner (2026‑10‑13): zoom without a plain wheel — OK; no “written with Claude” line on the page; `claims.json` in S3‑ai2 — OK.
  Open: Safari / iPhone check of the brush and the pinch zoom (S3‑ai2 checklist).
- **S3‑ai2** (2026‑10‑13) — entry #34 `ai-models` **published**: angles C · D · E, card preview, CHANGELOG, `related`.
  Data: `claims.json` (19 first-party user counts; + ChatGPT 250 M weekly, openai.com 2 Oct 2024, and 500 M, openai.com
  31 Mar 2025 — read in the owner's Chrome by same-origin fetch; + Gemini app 400 M monthly, blog.google I/O 2025 keynote;
  ChatGPT 100–400 M exist only in press / on X → not added, said on the page; none found for Mistral) and `lineage.json`
  (per company the models built on its models with the base each names; counts = the rule: Meta 197 / 157, Google
  122 / 81, Alibaba 112 / 73…; roots must be the company's own models or prep aborts; 11 kB gzip). README decisions 10–13.
  Page: `arena.tsx` (C: Gantt row per company that held No. 1 — 5 —, runs solid, top-3 stretches a thin strip, days at
  No. 1 as bars 501 · 256 · 222 · 38 · 25 = 1,042, style-control marker 16 May 2025; tables: 32 runs + the eight companies'
  days at No. 1 / share / top 3; notes on removed models and method changes), `users.tsx` (D: log axis, ● weekly ■ monthly
  in the app ▲ monthly inside other products, lines only within product + measure, names at the last point; table with
  date, figure as phrased — “more than 800 million” —, measure, the verbatim quote and the link; companies with no count
  named from the data: Anthropic, Alibaba, Mistral, DeepSeek), `lineage.tsx` (E: bar + organizations + columns a year per
  company, 2026 marked “*”; the row's Tree button = `?company=` opens its d3-hierarchy tree, cut to 6 families × 5 × 3 with
  “+n more” leaves; table of every derived model for the picked company), `views.ts` (pure helpers). `state.ts`:
  `?show=arena|users|lineage` (+ `company`). New cores `renderSpans` · `renderMilestones` · `renderTree` (+ wrappers,
  `test-spans-tree.ts`); `formatDays` / `formatPeople`; preview format `times1` (×4.7). C · D · E are lazy chunks (§12).
  Fixes from the screenshots (pre-existing, S3‑ai1): a lane sublabel wider than its column (Mistral's) was cut at the
  SVG edge → `fitSub` + `<title>`; B's UK y title ran past 360 px → “ · ” split point.
  Owner decisions: card key ×4.7 a year (of 3 candidates); wording — counts and dates only.
  Bundle: `ai-models` 23.9 kB gzip (S3‑ai1 20.5; 36.1 before the lazy split), arena 5.0 · users 4.9 · lineage 6.6 kB gzip;
  `grep` on dist: d3-hierarchy (`nodeSize`) only in the lineage chunk, brush / `__zoom` only in ai-models; `d3-vendor`
  24.67 kB (unchanged); `index` 26.54 kB gzip. `d3-hierarchy@^3.1.2` in package.json + lock (lock regenerated in the
  scratch copy with `npm install --package-lock-only` — run `npm ci` once).
  Tests: `test-ai-models` 10 → 14 groups (runs cover the span; claims = CSV, hosts first-party only, no mixed measures;
  shipped trees = recomputed, every derived model once; tree cut accounts for every model), `test-spans-tree` (5),
  `test-lanes` +1 (`fitSub`), `test-previews` 18 → 19 entries + the ai-models card; smoke 2,429 → 2,585 (C · D · E EN + UK,
  tables, links https only, hostile params, the lazy warm-up; mutation-checked). `verify` green in a scratch copy (38 test
  files · 2,585 smoke checks · build). Playwright (playwright-core 1.64 + cached Chromium 1243, built site under the
  production URL): 10 views × 360 / 390 / 768 / 1280 × EN dark / UK light = 80 — no horizontal scroll, nothing outside the
  column, 0 console messages; hover tooltips on the Gantt and the milestones, a Tree click opens 59 nodes and sets
  `?company=meta`. Branch (proposed) `viz/2026-10-ai-models-s3ai2`.
  Open: Safari / iPhone checklist (owner); Mistral's EU DSA “monthly active recipients” figure, if Mistral publishes it,
  could be a first-party point.
- **S3‑ai3** (2026‑10‑15) — `ai-models` “livelier” (owner, 2026‑10‑15): one headline sentence above every angle, 2–3
  “Did you know” facts under it, event lines on the timeline. Step 0 (AskUserQuestion, both as recommended): events only
  where they are new — the plan's (а) first models are the first dot of each lane and 6 of 8 fall in 9 months of 2023
  (≈ 2 px a month at 360 px), (б) first days at No. 1 are the starts of C's bars → A gets ChatGPT's launch + Anthropic /
  xAI / DeepSeek / Google first days at No. 1 (OpenAI's 6 Dec 2023 = series start, left out); C keeps its style-control
  marker; D none (a leaderboard event beside a user count suggests a cause). Headline varies with the view (period,
  company, split). ChatGPT launch read first-party in Chrome (openai.com/index/chatgpt/, 30 Nov 2022).
  Built: `insights.ts` (pure: `MANUAL_EVENTS`, `arenaFirsts`, `busiestMonth`, `recentShare`, `largestOfYear`,
  `firstVsLargest`, `biggestJump`, `firstOpenMajority`) + C · D · E rules in `views.ts` (`companyRuns`, `leadFacts`,
  `fastestDoubling`, `oneIn`, `topBases`, `baseFacts` — there so they stay in the lazy chunks: in insights.ts Rolldown
  put them in the main chunk); `Lead` / `Facts` in `common.tsx` (`.angle-lead`, `.angle-facts`; a UK sentence ending in
  “р.” gets no second stop); words in each angle's `txt`; A loads `arena.json` (1.9 kB gzip) for the events and has an
  events table; D joins `population-by-country` at runtime (the angle draws without it). `renderLanes` opt-in `events`
  (dashed line + diamond, merged within 9 px, tooltip lists all, hover after dots within 6 px); without the option the
  SVG is byte-identical to the old renderer (28 fixtures, old file from a scratch `.git` copy). `meta.ts`: + OpenAI
  launch and UN WPP sources, description paragraph, `updated` 2026‑10‑15. Facts now (rules, not picks): GPT‑6 Astra =
  56.9 M × GPT‑1, 1 s → 1.8 years, 1.19 M × JFT (2017); lead changed company 14 times, longest Anthropic 236 days,
  shortest xAI 2 days; ChatGPT 250 → 500 M weekly in 180 days, 1.2 bn ≈ 1 in 7 people; Llama 2‑70B 20 direct
  descendants, then Mistral 7B and SigLIP 400M 14; 2023 ×2.7 models, first open-weights majority. §7c's “Gemini 2.5 Pro
  No. 1 three times” was model-level — Claude Opus 4.6 variants alternate 5 times inside one company — replaced by the
  company-level rule.
  Tests: `test-ai-models` 14 → 21 groups (each fact recomputed a second way), `test-lanes` +1 (events: opt-in, view,
  merge, tooltip as text, z-order); smoke 2,585 → 2,671. `verify` green in a scratch copy (Node 25.7; build: `ai-models`
  23.9 → 27.35 kB gzip ≤ 30, shared lazy `views` chunk 1.5 kB, `index` 26.55 kB, `d3-vendor` 24.67 unchanged).
  Playwright (playwright-core 1.64 + cached headless shell 1243 via `executablePath`, built site under the production
  URL): 12 views × 360/390/768/1280 × EN dark / UK light = 96 — no horizontal scroll, nothing outside the column, lead +
  ≥ 2 facts, 0 console messages; 5 event lines (4 at 360: xAI + DeepSeek merge); event tooltip on hover.
  CHANGELOG **Updated** line. Branch (proposed) `viz/2026-10-ai-models-s3ai3`.
  Open: Safari / iPhone (event lines by tap); the main chunk has 2.65 kB left for S3‑ai4.
- **S3‑ai4** (2026‑10‑15) — `ai-models` angle **G “Then and now”** (`?show=day&on=YYYY-MM-DD`). Step 0 (value check): every
  row of a day is already on A–D (No. 1 = C's Gantt, models = A's brush, record = B's frontier, users = D), and the files
  cover a day only partly — LMArena from 6 Dec 2023, user counts from 2 Oct 2024 (2 of 9 years); records change 19 times,
  No. 1 32 times, so Play would tick a counter. New = the cross‑section of one day + “then → latest” ratios. Owner
  (AskUserQuestion, all as recommended): narrower version without Play; records as a prep file; mockup approved
  (https://claude.ai/artifact/QQRVguNLvv7oz67LSeC958); default = a year before the end of the data; range slider kept.
  Data: `records.json` (`flopRecords`, one per day, 19 rows, 0.7 kB gzip; other six files byte‑identical after prep).
  Page: `dayState.ts` (pure: `dayLast`, `yearsBefore` (29 Feb → 28 Feb), `defaultDay`, `resolveDay`, `dayPresets`,
  `leaderOn` / `leaderNow`, `modelsOn`, `recordOn`, `claimsOn` per product AND measure, `afterDay`), `day.tsx` (lazy; lead +
  date field + range (arrows = 1 day, `aria-valuetext` = the date) + jumps (`aria-pressed`) + four rows then / latest with
  per‑company bars (absolute SVG in a sized box) + table view + 3 facts: models after the day, records broken since,
  company changes at No. 1); `state.ts` `on` (real calendar days only, dropped by other angles, cleared on angle switch;
  the default day goes back to the canonical link); `meta` description “Seven angles”, `data` + records.json.
  Events (`MANUAL_EVENTS`, `arenaFirsts`) moved from insights.ts to data.ts (re‑exported) — §12 Rolldown note. Fixed
  (pre‑existing since S3‑ai1): Ukrainian credits printed “р..” — `oneStop` (now in text.ts) in `EpochCredit` and new `ArenaCredit`.
  Tests: `test-ai-models` 21 → 24 groups (records = plain scan of compute.json + contract rejections; day/default/Feb 29/
  presets/URL; every “then”/“latest” on every 9th day 2017 → end + edges + presets vs a plain scan of the files, mockup
  numbers pinned: 16 models / Minerva on 30 Nov 2022, 202 / GPT‑4.5 on 31 Mar 2025); smoke 2,671 → 2,746 (G EN + UK, table,
  2017 / 2018 / last day / ChatGPT day, lazy warm‑up, hostile `on`, no “р..”). `verify` green in a scratch copy (Node 25.7;
  38 test files · build): `ai-models` 27.35 → 27.89 kB gzip (≤ 30), `day` chunk 5.87 kB, `index` 26.55 and `d3-vendor`
  24.67 unchanged. Playwright (playwright-core 1.64 + cached headless shell 1243, built site under the production URL):
  3 views × 360/390/768/1280 × EN dark / UK light = 24 — no horizontal scroll, nothing outside the column, 4 rows + 8 bars,
  ≥ 2 facts, 0 console messages; slider keys, a jump, the date field, back to the canonical link, angle switch drops `on`.
  Fixes from the screenshots: double stop after «груд. 2023 р.», jump dates wrapping at 360 (`nowrap`).
  CHANGELOG **Updated** line. Branch (proposed) `viz/2026-10-ai-models-s3ai4`.
  Open: Safari / iPhone — the native date picker and the range slider by touch (owner).
- **S3‑aa5** (2026‑11‑13) — `air-attacks-on-ukraine` refresh (owner: “update air attacks”). Found first: the S3‑aa4 changes
  logged above were **never committed** — `main` still had the v211 CSV (to 19 Sep 2026, sha 8278a8d2…) and the old pins; this
  session redoes them on the new data. Owner's files in `data-raw/air-attacks-on-ukraine/data/` (untracked): Kaggle CSV + HRMMU
  August and September 2026 PDFs. Audit (Node, scratchpad): 4,152 → 4,336 rows, same columns, reports to **7 Nov 2026**;
  0 rows removed, 0 numbers revised (5 rows changed only unused detail columns — `Banderol` → `Banderol/Dan-T` inside
  `launched_details`, launch‑place order, whitespace). New spellings: `Banderol/Dan-T` → cruise, `3M22 Zircon/P-800 Oniks` →
  anti-ship (`MODEL_CLASS` + `labels.ts`); `Geran-2/4/5` only in PvkZahid posts (rule 1). **Source slip:** the 3 Nov day
  report (06:30–19:00) had destroyed 139 > launched 81 — the previous day's figure; the Air Force said 62 of 81 (read via
  Ukrainska Pravda) → new `FIXES` table in `prep.ts`, printed, prep fails if a fix matches no row. The 8 Oct national
  report comes from GeneralStaff.ua only — no overlap with kpszsu. HRMMU September 2026 (page checked, 15 Oct 2026): month
  long-range 165/1,119, short-range drones 87/475, Jan–Sep total 2,570/15,211 → 2026 row 1–9, 1,042/6,530 · 694/4,318.
  Now: 1,297 reports, 130,596 drones, 7,897 missiles, 138,493 launched (card); 2026 drones 61,584 > 2025's 54,536; largest
  attack unchanged (7 Sep 2025, 823); rounded rates in the copy unchanged. `meta.ts`: description numbers + “Six angles … a
  calendar”, Kaggle source title (version not recorded), `retrieved` 2026‑11‑13 (the 2025 HRMMU page not re-read),
  `updated` 2026‑11‑13; “January–September” in the civilians copy. Tests: pins updated; the month count and the last
  month's “partial” now follow `first`/`last`; HRMMU span end 2026‑10‑01; smoke `130,596` / `7,897` / `2026 (Jan–Sep` (ICU
  “Sep”/“Sept”). Scratch copy on Windows (Node 22.23 — `.nvmrc` says 25, `npm ci` warns EBADENGINE): typecheck · lint ·
  check:catalog · check:data · 37 of 38 test files · smoke 2,746 · build green (page chunk 18.91 kB gzip, `index` 26.56).
  The one red test is `ai-models` “ticks of angle B” (`flopTicks` gives 9.999999999999999e25 for 1e26 on Node 22) —
  untouched by this session; CI runs Node 25 from `.nvmrc`. `country-facts.json` unchanged. CHANGELOG **Updated** line.
  No browser check this session. Branch (proposed) `viz/2026-11-air-attacks-refresh`.
  Open: `data-raw/air-attacks-on-ukraine/data/` (≈ 10 MB, PDFs) is not gitignored — delete it or move it to `docs/data/`
  before committing; HRMMU October 2026 (expected mid‑November) for the next refresh.
- **S3‑tx0** (2026‑12‑16) — entry #35 `taxes` (planned, no page code): repo + source audit and mockup. Repo: no tax material
  (CATALOG, `docs/data`, `_examples`). Sources reached by curl from the device: OECD SDMX (Global Revenue Statistics — 142
  countries in 2024, Ukraine from 2012; Taxing Wages decomposition 2025, 38 countries; Corporate Tax Statistics), Tax
  Foundation's GitHub (corporate rates 1980–2026, 226 jurisdictions, `2026_min` + Pillar Two flags; no licence file).
  Rejected: World Bank `GC.TAX.TOTL.GD.ZS` (central government only — Germany 10.9 % vs OECD 38 %), Paying Taxes (closed),
  PwC/KPMG summaries (terms). Findings: tax-to-GDP 2024 Denmark 44.0 % … Somalia 3.1 %, **Ukraine 35.9 %, 18th of 142**
  (OECD 33.9); goods & services 14.3 % of GDP in Ukraine vs 10.3 % OECD; wage tax 2025 Belgium 52.5 % … Colombia 0, OECD 35.1,
  Ukraine 36.9 %* (own calculation: PIT 18 + military levy 5 on gross, ESV 22 on top); corporate rate 2026 Comoros 50 %,
  15 jurisdictions at 0 (6 of them top up to 15 % via QDMTT), Ukraine 18 % (169th of 226), world mean 38.6 % (1980) → 22.3 %.
  Owner decisions: all angles A–E (E once a source exists); Ukraine's wage tax as own calculation marked “*”; Tax Foundation
  rates with attribution for countries outside OECD. Mockup (plain HTML, real data, UK only):
  https://claude.ai/artifact/7P6npEmMn7nwB5GicoHCM3 — checked in jsdom (4 angles, 0 errors, no NaN); three of my own
  sentences were corrected against the data (a causal “war raised it”, an unchecked claim about the lowest ten, an
  evaluative label). Live folder: `docs/TAXES-PLAN.md`, CATALOG #35, this file. No npm, no git, no tests. Extraction scripts
  stayed in the session scratchpad — S3‑tx1 writes them into `data-raw/taxes/`. Branch (proposed) `viz/2026-12-taxes-plan`.
  Open: source for angle E (Treasury / openbudget — its API answered 500); bank tax rates (50 % for 2024, 25 % from 2025)
  and the ESV cap to be checked against the Tax Code in S3‑tx2.
  Same day (owner): card key = **15 jurisdictions without a corporate tax**; angle E = **Ministry of Finance** data — found on
  data.gov.ua (CC BY, set `d14656a6-…`, monthly archives with two years side by side, full years 2022–2025 + Jan–Oct 2026;
  `mof.gov.ua` / `treasury.gov.ua` answer 403 to the agent; index.minfin.com.ua is a private portal, not the ministry).
  2025: tax revenue UAH 2,520 bn of 4,338 bn income; spending 6,000 bn, defence 3,070 bn — more than all tax revenue. Plan §1,
  §2a, §3 updated.
- **S3‑tx** (2026‑12‑16) — entry #35 `taxes` **published**, all five angles (owner: “implement fully”; plan sessions S3‑tx1/2/3
  merged). Data (`data-raw/taxes/`, README with sha256 + decisions): `extract-oecd.py` (SDMX: RSGLOBAL S13 % of GDP 2012–2024
  by group — the key needs `CTRY_SPECIFIC_REVENUE=_T`; TW_DECOMP 2025 parts + TW_COMP 2024 totals), `extract-tf.py`
  (`rates_final_GMT_PII.csv`), `extract-mof.py` (stdlib xlsx reader; five MoF archives on data.gov.ua via the CKAN API, last
  sheet of each, cp866 zip names; fails unless spending + lending − revenue = financing), `ukraine-wage.csv` (18 / 5 / 22 with
  the articles — checked in the law texts on zakon.rada.gov.ua: Tax Code 167.1, 136.1, para 16-1 subsection 10 section XX;
  ESV law art. 8; Law 4015-IX banks 50 % for 2024, financial institutions 25 % from 2025; ESV ceiling 15 minimum wages in the
  law, set by the budget laws for 2025–2026 — far above the average wage either way) → `prep.ts` → revenue / wages /
  corporate / budget JSON (newest printing of each budget period wins; printings > 1 % apart stop prep).
  Page `src/viz/taxes/`: `data.ts` (four contracts, competition ranks, `groupShares` of the groups' sum — NZ +0.03 pp,
  `ukraineWedge`, `wageChanges` = OECD's 24 / 11 / 3 at > 0.01 pp, `zeroRate`, `toppedUp`, `budgetYear`, `partialPair`),
  `state.ts` (`?show=burden|mix|wage|corporate|budget`, `order`, `unit`, `region`, `page`, `focus`, `view`), `common.tsx`
  (RankingFrame with order switch + reference key, Lead, Facts, KeyList), `burden.tsx` (A: RankedBar + OECD average line +
  YearChart 2012–2024 of the focused countries), `mix.tsx` (B: StackedRows, top 3 + focus + OECD + bottom 3, % GDP / share),
  `wage.tsx` (C: 39 rows + OECD, Ukraine “*” with the rule and laws), `corporate.tsx` (D: RankedBar + world average, zero-rate
  list, 15 % top-ups, YearChart 2000–2026 with a 15 % rule), `budget.tsx` (E: taxes by six kinds + what covered spending,
  defence as sub-label), `preview.ts` (key 15 of 226, owner), `facts.ts` (+3 rows on `#/c/ua`: 18/142, 20/39*, 169/226).
  Shared: `RankedBar` opt-in `reference` (+ `.rb-ref`), `TAX_COLOR` / `--c-tax-*` (aliases of the validated sector marks),
  `formatRate` / `formatUahBn` / `formatPp`, FACT_ORDER + 3; `related` of gdp-by-country and gdp-ppp-per-capita now pick
  `taxes`. Facts on the page: Denmark 44.0 % … Somalia 3.1 %, Ukraine 35.9 % 18th of 142 (OECD 33.9); 8 of the 10 lowest
  have a corporate rate above the world average; Ukraine's goods & services 14.3 % of GDP vs OECD 10.3; wage tax Belgium
  52.5 % … Colombia 0, Ukraine 36.9 %* 20th of 39; Comoros 50 %, 15 at 0 (6 top up), 14 topping up, world 38.6 % (1980) →
  22.3 %; budget: taxes covered 78.8 % of spending in 2021, 42.0 % in 2025, defence UAH 3,069.9 bn > taxes 2,520.3 bn.
  Tests: `test-taxes.ts` (12: contracts + rejections, rankings, raw CSV re-read, rule, OECD's change counts, budget
  identities and printings, URL state), `test-ranked-bar` +1 (reference), `test-previews` 19 → 20 + card, `test-facts`
  (+3, 21 rows, economy 6), `test-focus` guard + taxes; smoke 2,746 → 2,926 (A–E EN + UK, tables, hostile params; `#/c/ua`
  21 rankings). `verify` green in a scratch copy (Node 25.7; 39 test files · build): `taxes` chunk 20.9 kB gzip, `index`
  26.55 → 27.21 kB gzip (card + preview), `d3-vendor` 24.67 unchanged; old vs new `renderRankedBar` without the option: 28
  fixtures byte-identical. Playwright (playwright-core 1.64 + cached headless shell 1243, built site under the production URL):
  12 views × 360 / 1280 × EN dark / UK light = 48 — no horizontal scroll, nothing outside the column, charts drawn, reference
  line where expected, 0 console messages. Fix from that run: a `.sr-only` region name inside the scrolled table widened the
  UK 360 page by 9 px (absolute, positioned against the page) — removed. CHANGELOG **New** line. Branch (proposed)
  `viz/2026-12-taxes`. Open: Safari / iPhone (owner); Tax Foundation's reuse terms (no licence file — fallback in the README);
  the MoF archive names change monthly — `extract-mof.py` matches them by name parts (update `RESOURCES` on a refresh).
