/*
 * smoke.ts — SSR/render smoke (standard §4.6). `npm run smoke` runs it; CI runs it before build.
 * Renders with react-dom/server, in BOTH languages:
 *   A. every visualization body (through its lazy loader),
 *   B. every catalog tab (with and without filters), the About and 404 pages,
 *   C. every visualization page + an unknown id,
 *   D. the <App/> shell across representative and bogus hashes,
 *   E. every visualization body in its READY state — its data files primed from public/data (S2).
 * D3 runs in effects, which SSR doesn't execute — chart drawing is checked in jsdom
 * (scripts/test-ranked-bar.ts).
 * createElement only (no JSX), so this stays a plain .ts that tsconfig.node.json typechecks.
 */
import { register } from 'node:module';
register('./css-stub-hooks.mjs', import.meta.url);

import { createElement as h } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// ── Minimal browser shim ─────────────────────────────────────────────────────────────────────────
let currentLang: 'en' | 'uk' = 'en';
const g = globalThis as Record<string, unknown>;
const def = (k: string, v: unknown): void => {
  try {
    g[k] = v;
  } catch {
    Object.defineProperty(g, k, { value: v, configurable: true, writable: true });
  }
};
const noop = (): void => {};
def('window', globalThis);
def('localStorage', {
  // Key-aware: the language key returns the pass language; everything else (theme) is unset.
  getItem: (key: string) => (key.endsWith('.lang') ? currentLang : null),
  setItem: noop,
  removeItem: noop,
  clear: noop,
});
def('matchMedia', (q: string) => ({
  matches: false,
  media: q,
  onchange: null,
  addEventListener: noop,
  removeEventListener: noop,
  addListener: noop,
  removeListener: noop,
  dispatchEvent: () => false,
}));
def('document', {
  documentElement: { lang: '', style: {}, setAttribute: noop, getAttribute: () => null },
  querySelector: () => null,
  querySelectorAll: () => [],
  getElementById: () => null,
  addEventListener: noop,
  removeEventListener: noop,
});
def('location', { hash: '', pathname: '/numbers-speak/', search: '', href: 'https://endorrfin.github.io/numbers-speak/' });
def('history', { state: null, replaceState: noop });
def('addEventListener', noop);
def('removeEventListener', noop);

// CHANGED (S3-an): network spies — rendering must never send a request. The page-view counter runs in an
// effect (SSR never runs effects) and counts only on the production host; asserted at the end of main().
const network = { fetch: 0, beacon: 0, image: 0 };
def('fetch', () => {
  network.fetch++;
  return Promise.reject(new Error('no network in the smoke'));
});
if (!g.navigator) def('navigator', {});
Object.defineProperty(g.navigator as object, 'sendBeacon', {
  configurable: true,
  value: () => {
    network.beacon++;
    return true;
  },
});
def('Image', function Image() {
  network.image++;
  return {};
});

// Legacy server APIs log about Suspense when lazy routes suspend — expected; real errors still surface.
const NOISE = ['renderToStaticMarkup', 'renderToString', 'Suspense', 'hydrat', 'renderToPipeableStream'];
const origError = console.error.bind(console);
console.error = (...args: unknown[]): void => {
  if (NOISE.some((n) => String(args[0] ?? '').includes(n))) return;
  origError(...(args as Parameters<typeof origError>));
};

let checks = 0;
let failures = 0;
/** CHANGED (S3-uf): the markup from the first <table> on — pickers put every name into a <datalist> above it. */
const inTable = (html: string): string => html.slice(Math.max(0, html.indexOf('<table')));

function ok(cond: boolean, msg: string): void {
  checks++;
  if (!cond) {
    failures++;
    console.error('  ✖ ' + msg);
  }
}

async function main(): Promise<void> {
  const { LangProvider } = await import('../src/i18n/LangProvider');
  const { AppStateProvider } = await import('../src/components/AppStateProvider');
  const { App } = await import('../src/App');
  const { CatalogPage } = await import('../src/components/catalog/CatalogPage');
  const { VizPage } = await import('../src/components/viz/VizPage');
  const { AboutPage } = await import('../src/components/pages/AboutPage');
  const { NotFound } = await import('../src/components/pages/NotFound');
  const { CATALOG, getVizLoader, loadCatalog } = await import('../src/catalog');
  // CHANGED (S3-lz): CATALOG holds the cards; checks that read description, sources or data use the full manifests.
  const MANIFESTS = await loadCatalog();
  const { primeDetails } = await import('../src/catalog/details');
  const { TAB_IDS } = await import('../src/catalog/filter');

  const langs = ['en', 'uk'] as const;

  function ssr(el: ReactNode, lang: 'en' | 'uk'): string {
    currentLang = lang;
    return renderToStaticMarkup(h(LangProvider, null, h(AppStateProvider, null, el)));
  }

  function check(label: string, el: ReactNode, lang: 'en' | 'uk', min: number, includes: string[] = []): string {
    let html = '';
    try {
      html = ssr(el, lang);
    } catch (e) {
      ok(false, `${label} [${lang}] threw: ${(e as Error).message}`);
      return html;
    }
    ok(html.length >= min, `${label} [${lang}] renders (${html.length} ≥ ${min} chars)`);
    for (const s of includes) ok(html.includes(s), `${label} [${lang}] contains "${s}"`);
    return html;
  }

  // ── A: every visualization body, through its lazy loader ───────────────────────────────────────
  for (const meta of CATALOG) {
    const loader = getVizLoader(meta.id);
    ok(Boolean(loader), `loader exists for ${meta.id}`);
    if (!loader) continue;
    const Body = (await loader()).default as ComponentType<{ params: object; setParams: () => void }>;
    ok(typeof Body === 'function', `${meta.id}: default export is a component`);
    // CHANGED (S2): before its data loads, a body shows its loading state (short, but not empty).
    for (const lang of langs) check(`body:${meta.id}`, h(Body, { params: {}, setParams: noop }), lang, 30);
  }

  // ── B: catalog tabs, About, 404 ────────────────────────────────────────────────────────────────
  // CHANGED (S3-ai1): the first *published* card — a draft (dev only) is not in the production gallery.
  const first = CATALOG.find((m) => m.status === 'published') ?? CATALOG[0];
  for (const tab of TAB_IDS) {
    for (const lang of langs) check(`catalog:${tab}`, h(CatalogPage, { tab, params: {} }), lang, 800);
  }
  if (first) {
    check('catalog:all', h(CatalogPage, { tab: 'all', params: {} }), 'en', 800, [first.title.en, `#/v/${first.id}`]);
    check('catalog:all', h(CatalogPage, { tab: 'all', params: {} }), 'uk', 800, [first.title.uk]);
    check('catalog:search-hit', h(CatalogPage, { tab: 'all', params: { q: first.title.en.split(' ')[0] } }), 'en', 800, [first.title.en]);
  }
  check('catalog:search-miss', h(CatalogPage, { tab: 'all', params: { q: 'zzzz-no-match' } }), 'en', 500, ['Clear filters']);
  check('catalog:bad-params', h(CatalogPage, { tab: 'world', params: { chart: 'pie', origin: '<script>' } }), 'en', 500);

  // CHANGED (S3-th): card previews — every published card shows its data preview with the key figure in the
  // page language and at most three flags; an entry without a preview falls back to the chart-kind glyph.
  const { getPreview } = await import('../src/catalog/previews');
  const { formatKeyValue } = await import('../src/components/catalog/previewFormat');
  const { VizCard } = await import('../src/components/catalog/VizCard');
  const published = CATALOG.filter((m) => m.status === 'published');
  for (const lang of langs) {
    const html = check('catalog:previews', h(CatalogPage, { tab: 'all', params: {} }), lang, 800);
    const count = (html.match(/class="cp"/g) ?? []).length;
    ok(count === published.length, `catalog:previews [${lang}] ${count} previews for ${published.length} published entries`);
    for (const m of published) {
      const p = getPreview(m.id);
      ok(Boolean(p), `a preview exists for ${m.id}`);
      if (p) ok(html.includes(formatKeyValue(p.key, lang)), `catalog:previews [${lang}] shows the key figure of ${m.id}`);
    }
    ok(html.includes('flags/4x3/in.svg'), `catalog:previews [${lang}] draws flags`);
  }
  if (first) {
    const fallback = check('card:fallback', h(VizCard, { meta: { ...first, id: 'no-preview-entry' }, isNew: false }), 'en', 100, [
      'class="glyph"',
    ]);
    ok(!fallback.includes('class="cp"'), 'card:fallback shows no preview');
  }
  for (const lang of langs) check('about', h(AboutPage), lang, 1500);
  check('about', h(AboutPage), 'en', 1500, ['Every number has a source']);
  check('about', h(AboutPage), 'uk', 1500, ['Кожне число має джерело']);
  // CHANGED (S3-an): the statistics panel in both languages; the owner's opt-out line only with ?no-count=1.
  check('about:stats', h(AboutPage), 'en', 1500, ['Anonymous visit counts', 'GoatCounter', 'Global Privacy Control']);
  check('about:stats', h(AboutPage), 'uk', 1500, ['Знеособлена статистика', 'GoatCounter', 'Global Privacy Control']);
  ok(!ssr(h(AboutPage), 'en').includes('Visits from this browser'), 'about: no opt-out line for visitors');
  check('about:no-count', h(AboutPage, { params: { 'no-count': '1' } }), 'en', 1500, ['Visits from this browser are not counted']);
  check('about:no-count', h(AboutPage, { params: { 'no-count': '1' } }), 'uk', 1500, ['Візити з цього браузера не рахуються']);
  ok(!ssr(h(AboutPage, { params: { 'no-count': '0' } }), 'en').includes('Visits from this browser'), 'about: ?no-count=0 hides the line');
  for (const lang of langs) check('notFound', h(NotFound), lang, 150);

  // ── C: every visualization page + an unknown id ───────────────────────────────────────────────
  // CHANGED (S3-lz): before its manifest loads, a page shows the head, period and dates from the card and one
  // "Loading…" line in each panel; once loaded (primed here, as the browser's cache would hold it), the
  // description, every source, the licence and the d3 modules.
  for (const meta of CATALOG) {
    // CHANGED (S3-ai1): a draft is a 404 outside dev (its body is checked in its ready state, section E).
    if (meta.status === 'draft') {
      for (const lang of langs) check(`viz:${meta.id}:draft`, h(VizPage, { id: meta.id, params: {} }), lang, 150, [lang === 'en' ? 'There is no visualization' : 'Візуалізації']);
      continue;
    }
    for (const lang of langs) {
      const html = check(`viz:${meta.id}:loading`, h(VizPage, { id: meta.id, params: {} }), lang, 1000, [
        lang === 'en' ? meta.title.en : meta.title.uk,
        lang === 'en' ? 'About the data' : 'Про дані',
        `dateTime="${meta.updated}"`,
        'aria-busy="true"',
      ]);
      const panels = html.slice(html.indexOf('class="panels"'));
      ok((panels.match(lang === 'en' ? /Loading…/g : /Завантаження…/g) ?? []).length === 2, `viz:${meta.id}:loading [${lang}] one loading line per panel`);
      ok(!panels.includes('class="sources"'), `viz:${meta.id}:loading [${lang}] no sources yet`);
      // CHANGED (S3-nav): "See also" draws from the cards — before the manifest — with the author's first pick first.
      const related = html.slice(html.indexOf('id="related-title"'));
      ok(html.includes(lang === 'en' ? '>See also</h2>' : '>Дивіться також</h2>'), `viz:${meta.id} [${lang}] has "See also"`);
      const links = [...related.matchAll(/class="card-link" href="#\/v\/([a-z0-9-]+)"/g)].map((m) => m[1]!);
      ok(links.length === 3, `viz:${meta.id} [${lang}] "See also" shows 3 cards (got ${links.length})`);
      ok(!links.includes(meta.id), `viz:${meta.id} [${lang}] "See also" does not list the page itself`);
      ok(links.every((id) => CATALOG.find((c) => c.id === id)?.status === 'published'), `viz:${meta.id} [${lang}] "See also" lists published entries only`);
      if (meta.related?.[0]) ok(links[0] === meta.related[0], `viz:${meta.id} [${lang}] "See also" starts with the author's first pick`);
    }
  }
  for (const full of MANIFESTS) primeDetails(full);
  const escapeText = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
  for (const full of MANIFESTS) {
    if (full.status === 'draft') continue; // CHANGED (S3-ai1): a 404 outside dev (above)
    for (const lang of langs) {
      const firstParagraph = full.description[lang].split(/\n\s*\n/)[0]!.trim();
      const html = check(`viz:${full.id}`, h(VizPage, { id: full.id, params: {} }), lang, 1200, [
        lang === 'en' ? full.title.en : full.title.uk,
        lang === 'en' ? 'About the data' : 'Про дані',
        escapeText(firstParagraph).slice(0, 80),
        ...full.sources.map((src) => `href="${escapeText(src.url)}"`),
        ...(full.d3Modules ?? []).slice(0, 1),
      ]);
      ok(!html.includes('aria-busy'), `viz:${full.id} [${lang}] panels are not busy once the manifest is there`);
    }
  }
  check('viz:unknown', h(VizPage, { id: 'does-not-exist', params: {} }), 'en', 150, ['There is no visualization']);

  // ── D: the app shell and the hash router ───────────────────────────────────────────────────────
  const loc = g.location as { hash: string };
  const hashes = ['', '#/', '#/t/ukraine', '#/t/new?q=gdp', '#/about', '#/t/bogus', '#/nope/deeper', '#/v/NOT_VALID'];
  if (first) hashes.push(`#/v/${first.id}`, `#/v/${first.id}?page=2`);
  for (const hash of hashes) {
    loc.hash = hash;
    for (const lang of langs) check(`App ${hash || '(empty)'}`, h(App), lang, 600);
  }
  loc.hash = '#/t/bogus';
  check('App 404', h(App), 'en', 600, ['Page not found']);
  loc.hash = '';

  // ── E: every body in its ready state (data primed from public/data) ─────────────────────────────
  // CHANGED (S2): renders controls, legend and table with the real dataset, and hostile params.
  const { readFileSync } = await import('node:fs');
  const { primeDataset, dataUrl } = await import('../src/lib/useDataset');
  for (const meta of MANIFESTS) {
    if (meta.data.length === 0) continue;
    for (const file of meta.data) {
      primeDataset(dataUrl(meta.id, file), JSON.parse(readFileSync(`public/data/${meta.id}/${file}`, 'utf8')));
    }
    const Body = (await getVizLoader(meta.id)!()).default as ComponentType<{ params: object; setParams: () => void }>;
    const variants: Array<Record<string, string>> = [
      {},
      { view: 'table' },
      { region: 'europe', page: '2' },
      { region: '<script>', page: '999', view: 'x', focus: '<script>,zz' }, // CHANGED (S3-uf): + focus
    ];
    for (const params of variants) {
      for (const lang of langs) {
        const html = check(`ready:${meta.id} ${JSON.stringify(params)}`, h(Body, { params, setParams: noop }), lang, 600);
        ok(!html.includes('<script>'), `ready:${meta.id} [${lang}] never echoes params as markup`);
      }
    }
  }
  if (CATALOG.some((m) => m.id === 'gdp-by-country')) {
    const { default: Gdp } = await import('../src/viz/gdp-by-country/index');
    // CHANGED (S3-gdp): default = total GDP 2025; per-capita and 2023 views; marked values.
    check('ready:gdp chart', h(Gdp, { params: {}, setParams: noop }), 'en', 600, ['role="img"', 'Showing 1–15 of 218', 'Americas', 'GDP per capita', '2023']);
    check('ready:gdp table', h(Gdp, { params: { view: 'table' }, setParams: noop }), 'en', 5000, ['<table', 'United States', '30,769.7', 'Tuvalu', 'IMF estimate']);
    check('ready:gdp 2023 table', h(Gdp, { params: { year: '2023', view: 'table' }, setParams: noop }), 'en', 5000, ['27,720.7', '181 rows']);
    check('ready:gdp table uk', h(Gdp, { params: { view: 'table' }, setParams: noop }), 'uk', 5000, ['Україна', 'Сполучені Штати', 'оцінка МВФ']);
    const pcChart = check('ready:gdp per capita', h(Gdp, { params: { metric: 'per-capita' }, setParams: noop }), 'en', 600, ['World average GDP per capita, 2025', 'Monaco']);
    ok(!pcChart.includes('>2023<'), 'ready:gdp per capita offers no 2023 year');
    check('ready:gdp per capita table uk', h(Gdp, { params: { metric: 'per-capita', year: '2024', view: 'table' }, setParams: noop }), 'uk', 5000, ['Люксембург', '× світового середнього']);
    const europe = check('ready:gdp europe', h(Gdp, { params: { region: 'europe', view: 'table' }, setParams: noop }), 'en', 2000, ['Germany']);
    // CHANGED (S3-uf): the country picker's <datalist> lists every country — order/exclusion checks look inside the <table>.
    ok(!inTable(europe).includes('United States'), 'ready:gdp europe filter excludes the Americas');
  }

  // CHANGED (S3-bd): births & deaths — every angle, the table and both languages with the real dataset.
  if (CATALOG.some((m) => m.id === 'births-deaths-ua')) {
    const { default: Bd } = await import('../src/viz/births-deaths-ua/index');
    const { SHOWS } = await import('../src/viz/births-deaths-ua/state');
    check('ready:births-deaths chart', h(Bd, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      '168.8k',
      '485.3k',
      '2.88×',
      '9.29 million',
      'The gap',
      'Deaths per birth',
      'Coverage changed',
    ]);
    check('ready:births-deaths uk', h(Bd, { params: {}, setParams: noop }), 'uk', 1500, ['168,8 тис.', 'Розрив', 'Облік змінювався']);
    for (const show of SHOWS) {
      for (const lang of langs) {
        const html = check(`ready:births-deaths ${show}`, h(Bd, { params: { show }, setParams: noop }), lang, 1500, ['role="img"']);
        ok(html.includes('class="is-on"'), `ready:births-deaths ${show} [${lang}] marks the active angle`);
      }
    }
    check('ready:births-deaths table', h(Bd, { params: { view: 'table' }, setParams: noop }), 'en', 3000, [
      '<table',
      '657,200',
      '472,700',
      '2014*',
      '2025**',
      '−440,500',
    ]);
  }

  // CHANGED (S3-bdd): born & died per day — clock, KPIs, chart, table, filters and both languages.
  if (CATALOG.some((m) => m.id === 'births-deaths-per-day')) {
    const { default: Pd } = await import('../src/viz/births-deaths-per-day/index');
    check('ready:per-day chart', h(Pd, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      'role="timer"',
      'Since you opened this page',
      'Pause',
      '362,714',
      '174,194',
      '+188,520',
      '2.18×',
      'Showing 1–15 of 235',
      'Find Ukraine',
      'UN estimates',
    ]);
    check('ready:per-day uk', h(Pd, { params: {}, setParams: noop }), 'uk', 1500, [
      'Відколи ви відкрили цю сторінку',
      '362\u00a0714',
      'Знайти: Україна',
      '2,18×',
    ]);
    check('ready:per-day table', h(Pd, { params: { view: 'table' }, setParams: noop }), 'en', 5000, [
      '<table',
      'India',
      '62,939',
      'Ukraine',
      '−780',
      'is-home',
      '—',
    ]);
    const africa = check('ready:per-day africa', h(Pd, { params: { region: 'africa', view: 'table' }, setParams: noop }), 'en', 2000, ['Nigeria']);
    ok(!africa.includes('>India<') && !africa.includes(' India<'), 'ready:per-day africa filter excludes Asia');
    const asia = check('ready:per-day asia', h(Pd, { params: { region: 'asia' }, setParams: noop }), 'en', 1000);
    ok(!asia.includes('Find Ukraine'), 'ready:per-day hides "Find Ukraine" when Ukraine is filtered out');
    // CHANGED (S3-bdd2): region chips, the "deaths > births" filter and the sort keys.
    const chips = check('ready:per-day chips', h(Pd, { params: {}, setParams: noop }), 'en', 1500, [
      'aria-pressed="true"',
      'Deaths &gt; births (47)',
      'Sort',
    ]);
    ok(chips.includes('Africa') && chips.includes('Oceania'), 'ready:per-day offers every region in one click');
    const shrinking = check(
      'ready:per-day shrinking',
      h(Pd, { params: { only: 'shrinking', sort: 'ratio' }, setParams: noop }),
      'en',
      1500,
      ['47 countries and territories where more people die than are born', 'Ukraine'],
    );
    ok(!shrinking.includes('>1  India<') && !shrinking.includes('1  India'), 'ready:per-day shrinking drops growing countries');
    check('ready:per-day sort net', h(Pd, { params: { sort: 'net', view: 'table' }, setParams: noop }), 'en', 5000, ['China']);
    check('ready:per-day shrinking uk', h(Pd, { params: { only: 'shrinking' }, setParams: noop }), 'uk', 1500, [
      'Смертей більше (47)',
    ]);
  }

  // CHANGED (S3-tl): human life in numbers — every angle, both tables, filters and both languages.
  if (CATALOG.some((m) => m.id === 'time-of-life')) {
    const { default: Tl } = await import('../src/viz/time-of-life/index');
    const { SHOWS } = await import('../src/viz/time-of-life/state');
    check('ready:time-of-life chart', h(Tl, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      '17.6 years',
      '10.2 years',
      'Life in weeks',
      'OECD average (30 countries)',
      'Women vs men',
      'Ukraine has no national time-use survey',
    ]);
    check('ready:time-of-life uk', h(Tl, { params: {}, setParams: noop }), 'uk', 1500, ['17,6 року', 'Життя в тижнях', 'Середнє по OECD (30 країн)']);
    for (const show of SHOWS) {
      for (const lang of langs) {
        const html = check(`ready:time-of-life ${show}`, h(Tl, { params: { show }, setParams: noop }), lang, 1500, ['role="img"']);
        ok(html.includes('class="is-on"'), `ready:time-of-life ${show} [${lang}] marks the active angle`);
      }
    }
    check('ready:time-of-life table', h(Tl, { params: { view: 'table' }, setParams: noop }), 'en', 3000, ['<table', 'Sleep', '2,600', 'Total', '17.56']);
    check('ready:time-of-life japan women', h(Tl, { params: { country: 'JP', sex: 'women', show: 'ranking', unit: 'hours' }, setParams: noop }), 'en', 1500, ['Japan · 2021', 'Women']);
    check('ready:time-of-life countries table', h(Tl, { params: { show: 'countries', measure: 'unpaid', view: 'table' }, setParams: noop }), 'en', 3000, ['<table', 'Japan', 'Mexico', 'Women − men']);
    const gender = check('ready:time-of-life gender', h(Tl, { params: { show: 'gender', measure: 'unpaid', country: 'JP' }, setParams: noop }), 'en', 1500, ['Unpaid work (OECD category)']);
    ok(!gender.includes('Japan · 2021'), 'ready:time-of-life gender hides the country picker');
  }

  // CHANGED (S3-br): global brands race — player, groups, table, strip, URL year, EN + UK.
  if (CATALOG.some((m) => m.id === 'global-brands-race')) {
    const { default: Br } = await import('../src/viz/global-brands-race/index');
    check('ready:brands chart', h(Br, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      'type="range"',
      'Replay',
      '2025 · #1 Apple, $471bn · 100 brands ranked',
      'Technology &amp; media',
      'Share of the ranking',
    ]);
    check('ready:brands 2000', h(Br, { params: { year: '2000' }, setParams: noop }), 'en', 1500, ['Play', '#1 Coca-Cola', '75 brands ranked']);
    check('ready:brands uk', h(Br, { params: { year: '2010' }, setParams: noop }), 'uk', 1500, ['Відтворити', 'Технології й медіа', '№1 Coca-Cola']);
    check('ready:brands table', h(Br, { params: { view: 'table' }, setParams: noop }), 'en', 5000, [
      '<table',
      'Apple',
      '470.9',
      '−3.7%',
      'BlackRock',
      'new',
      'United States',
    ]);
    check('ready:brands table 2000', h(Br, { params: { view: 'table', year: '2000' }, setParams: noop }), 'en', 3000, ['72.5', 'Coca-Cola']);
    const auto = check('ready:brands auto table', h(Br, { params: { group: 'auto', view: 'table' }, setParams: noop }), 'en', 2000, ['Toyota', 'in Automotive']);
    ok(!auto.includes('>Apple<'), 'ready:brands group filter hides other groups');
    check('ready:brands table uk', h(Br, { params: { view: 'table' }, setParams: noop }), 'uk', 5000, ['Сполучені Штати', 'Технології', 'новий']);
  }

  // CHANGED (S3-aa): air attacks — every angle in EN + UK, KPIs, every table, a single year.
  if (CATALOG.some((m) => m.id === 'air-attacks-on-ukraine')) {
    const { default: Aa } = await import('../src/viz/air-attacks-on-ukraine/index');
    const { SHOWS: AA_SHOWS } = await import('../src/viz/air-attacks-on-ukraine/state');
    check('ready:air chart', h(Aa, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      '130,596', // CHANGED (S3-aa5): refresh to 7 Nov 2026
      '7,897',
      '87%',
      '61%',
      '823',
      'Launched and stopped',
      'Locationally lost (reported separately)',
      'How the numbers are counted',
    ]);
    check('ready:air uk', h(Aa, { params: {}, setParams: noop }), 'uk', 1500, ['Запущено й зупинено', 'Як пораховано числа', 'Збито або придушено']);
    for (const show of AA_SHOWS) {
      for (const lang of langs) {
        const html = check(`ready:air ${show}`, h(Aa, { params: { show }, setParams: noop }), lang, 1500, ['role="img"']);
        ok(html.includes('class="is-on"'), `ready:air ${show} [${lang}] marks the active angle`);
      }
    }
    check('ready:air 2025', h(Aa, { params: { year: '2025' }, setParams: noop }), 'en', 1500, ['54,536', 'In 2025']);
    check('ready:air week', h(Aa, { params: { step: 'week', year: '2026' }, setParams: noop }), 'en', 1500, ['per week']);
    check('ready:air timeline table', h(Aa, { params: { view: 'table' }, setParams: noop }), 'en', 5000, ['<table', 'September 2022 · partial', 'May 2026']);
    const types = check('ready:air types table', h(Aa, { params: { show: 'types', view: 'table' }, setParams: noop }), 'en', 3000, ['<table', 'Kh-101/Kh-555', 'Kalibr', 'Iskander-M']);
    ok(!types.includes('Shahed-136/131 &amp; decoys'), 'ready:air types table lists missiles only');
    check('ready:air types share', h(Aa, { params: { show: 'types', mode: 'share' }, setParams: noop }), 'en', 1500, ['Missiles by model']);
    check('ready:air rates table', h(Aa, { params: { show: 'interception', view: 'table' }, setParams: noop }), 'en', 2000, ['<table', 'Cruise missiles', 'All years']);
    check('ready:air largest table', h(Aa, { params: { show: 'largest', view: 'table' }, setParams: noop }), 'en', 2000, ['<table', '823', '17:00–09:30']);
    check('ready:air largest missiles', h(Aa, { params: { show: 'largest', rank: 'missiles' }, setParams: noop }), 'en', 1500, ['127']);
    // CHANGED (S3-aa5): HRMMU now Jan–Sep 2026; ICU writes Sep or Sept.
    check('ready:air civilians table', h(Aa, { params: { show: 'civilians', view: 'table' }, setParams: noop }), 'en', 2000, ['<table', '2,514', 'not published', '2026 (Jan–Sep']);
    check('ready:air civilians uk', h(Aa, { params: { show: 'civilians', who: 'killed' }, setParams: noop }), 'uk', 1500, ['Далекобійні ракети й дрони']);
  }

  // ── Sanity: the language switch took ───────────────────────────────────────────────────────────
  // CHANGED (S3-rb): population by country — population and density metrics, table, region filter, EN + UK.
  if (CATALOG.some((m) => m.id === 'population-by-country')) {
    const { default: Pop } = await import('../src/viz/population-by-country/index');
    check('ready:population chart', h(Pop, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      'Showing 1–15 of 237',
      'World population, 2025: 8.23bn',
      'Share of world population by region',
      '56.8%',
      'Density',
    ]);
    check('ready:population uk', h(Pop, { params: {}, setParams: noop }), 'uk', 1500, ['8,23\u00a0млрд', 'Щільність', 'Частка населення світу']);
    check('ready:population table', h(Pop, { params: { view: 'table' }, setParams: noop }), 'en', 5000, [
      '<table',
      '1,463,865,525',
      'Ukraine',
      '38,980,376*',
      'the UN includes Crimea',
      '237 rows',
    ]);
    const dens = check('ready:population density', h(Pop, { params: { metric: 'density' }, setParams: noop }), 'en', 1500, [
      'Showing 1–15 of 234',
      'Monaco',
      'World: 63/km²',
      'Land area by country',
      'Densest',
      'Sparsest',
    ]);
    ok(!dens.includes('Share of world population by region'), 'ready:population density has no share strip');
    check('ready:population density table', h(Pop, { params: { metric: 'density', view: 'table' }, setParams: noop }), 'en', 5000, [
      'Kosovo',
      'No land-area figure',
      'approximate',
      'People per km²',
    ]);
    check('ready:population density uk', h(Pop, { params: { metric: 'density', view: 'table' }, setParams: noop }), 'uk', 5000, ['Осіб на км²', 'Косово']);
    const europe = check('ready:population europe', h(Pop, { params: { region: 'europe', view: 'table' }, setParams: noop }), 'en', 2000, ['Germany']);
    ok(!europe.includes(' India</th>'), 'ready:population europe filter excludes Asia (the global KPI still names India)');
  }

  // CHANGED (S3-oil): oil — five angles (consumption + per person, race, U.S. imports incl. the partial year and the
  // unitemised remainder, China customs + the relabelling note, trade between areas both sides), tables, EN + UK,
  // hostile params. Expectations come from the shipped files through the entry's own derivations.
  if (CATALOG.some((m) => m.id === 'oil')) {
    const { default: Oil } = await import('../src/viz/oil/index');
    const oD = await import('../src/viz/oil/data');
    const { formatKbd } = await import('../src/lib/format');
    const { countryName: cName } = await import('../src/lib/countries');
    const O = (f: string): unknown => JSON.parse(readFileSync(`public/data/oil/${f}`, 'utf8'));
    const cons = oD.parseConsumption(O(oD.FILES.consumption));
    const usD = oD.parseUsImports(O(oD.FILES.us));
    const cnD = oD.parseChinaImports(O(oD.FILES.china));
    const ranked = oD.rankConsumption(cons, 'total', null);
    const uaPos = ranked.find((r) => r.code === 'UA')!;
    const r = (label: string, params: Record<string, string>, lang: 'en' | 'uk', inc: string[]): string => {
      const html = check(`ready:oil ${label}`, h(Oil, { params, setParams: noop }), lang, 1500, inc);
      ok(!/NaN|undefined|\{[a-z]+\}/.test(html.replace(/<[^>]+>/g, ' ')), `ready:oil ${label} [${lang}] no NaN / undefined / unfilled {placeholder}`);
      return html;
    };
    const top2 = `${cName(ranked[0]!.code, 'en')} + ${cName(ranked[1]!.code, 'en')}: share of the world`;
    r('consumption', {}, 'en', [
      'role="img"',
      `Showing 1–15 of ${ranked.length}`,
      `World, ${cons.to}: ${formatKbd(cons.world.at(-1)!, 'en')}`,
      top2,
      `Ukraine · #${uaPos.rank}`,
      'kpi kpi-home',
      `Ukraine: rank ${uaPos.rank} of ${ranked.length}`,
      'Barrels a day',
    ]);
    r('consumption uk', {}, 'uk', ['Хто споживає', `Україна · №${uaPos.rank}`, 'Світ, 2025']);
    const pc = r('per person', { metric: 'per-capita' }, 'en', ['Per person', 'Highest per person', 'Population by country', 'ships and aircraft']);
    ok(pc.includes('Singapore'), 'ready:oil per person names the top hub');
    const table = r('table', { view: 'table' }, 'en', ['<table', '19,404', 'Change since 2015', '<tr class="is-home">']);
    ok(inTable(table).indexOf('United States') < inTable(table).indexOf('China'), 'ready:oil table order');
    ok(!inTable(r('europe', { region: 'europe', view: 'table' }, 'en', ['Germany'])).includes('>  India<'), 'ready:oil europe filter');
    r('race', { show: 'race' }, 'en', ['Race controls', `${cons.to} · #1 United States`, 'USSR: the EI reports']);
    r('race 1970 table', { show: 'race', year: '1970', view: 'table' }, 'en', ['<table', 'USSR', 'Oil consumption by country, 1970']);
    r('race uk', { show: 'race', year: '1990' }, 'uk', ['Керування перегонами', `1990 · №1 ${cName('US', 'uk')}`]);
    const top = oD.usSuppliers(usD, usD.to)[0]!;
    r('us', { show: 'us' }, 'en', [
      `U.S. crude imports, ${usD.to}: ${formatKbd(usD.total.at(-1)!, 'en')}`,
      `#1 ${cName(top.code, 'en')}: share of all imports`,
      'The five largest suppliers ever',
      `${usD.partial.year} (Jan–Jul)`,
    ]);
    r('us partial', { show: 'us', year: String(usD.partial.year) }, 'en', [`U.S. crude imports, ${usD.partial.year} (Jan–Jul)`]);
    r('us 1980 table', { show: 'us', year: '1980', view: 'table' }, 'en', ['Not itemised by the EIA', 'not itemised by country']);
    r('us uk', { show: 'us' }, 'uk', ['Імпорт сирої нафти США', 'П’ять найбільших постачальників']);
    const cnTop = oD.chinaSuppliers(cnD, cnD.years.at(-1)!)[0]!;
    r('china', { show: 'china' }, 'en', [`#1 ${cName(cnTop.code, 'en')}: share of all imports`, 'Malaysia', 'Other Middle East', 'Iran itself does not appear', '7.33 barrels a tonne']);
    const cn24 = r('china 2024', { show: 'china', year: '2024' }, 'en', ['China’s crude imports, 2024']);
    ok(!cn24.includes('Other Middle East'), 'ready:oil china 2024: no EI 2025 note');
    r('china table', { show: 'china', view: 'table' }, 'en', ['<table', '≈ US$ a barrel', 'Change vs 2024']);
    r('china uk', { show: 'china' }, 'uk', ['Імпорт сирої нафти Китаю', 'Малайзія']);
    r('flows', { show: 'flows' }, 'en', ['Buyers', 'Sellers', 'Where the oil comes from', 'Middle East: share of world exports', 'China: share of world imports']);
    r('flows exporters table', { show: 'flows', side: 'exporters', view: 'table' }, 'en', ['<table', 'Saudi Arabia', 'Crude oil exports by area and buyer']);
    r('flows uk', { show: 'flows' }, 'uk', ['Хто в кого купує', 'Звідки нафта']);
    r('hostile', { show: 'x', metric: '<b>', year: '99999', side: 'all', page: '-3', focus: 'qq', region: 'mars' }, 'en', ['QQ: not in this list']);
    r('hostile us year', { show: 'us', year: '1900' }, 'en', [`U.S. crude imports, ${usD.to}:`]);
  }

  // CHANGED (S3-el): electricity — seven angles (producers + per person, mix in three orders, the world since 2000, the
  // solar / wind race, carbon both orders, access both measures, Ukraine + Zaporizhzhia), tables, EN + UK, the note on
  // Ukraine's missing years, hostile params. Expectations come from the shipped files through the entry's own derivations.
  if (CATALOG.some((m) => m.id === 'electricity')) {
    const { default: El } = await import('../src/viz/electricity/index');
    const eD = await import('../src/viz/electricity/data');
    const { formatTwh } = await import('../src/lib/format');
    const { countryName: cName } = await import('../src/lib/countries');
    const E = (f: string): unknown => JSON.parse(readFileSync(`public/data/electricity/${f}`, 'utf8'));
    const cds = eD.parseCountries(E(eD.FILES.countries));
    const producers = eD.rankProducers(cds, 'total');
    const ua = producers.find((r) => r.code === 'UA')!;
    const r = (label: string, params: Record<string, string>, lang: 'en' | 'uk', inc: string[]): string => {
      const html = check(`ready:electricity ${label}`, h(El, { params, setParams: noop }), lang, 1500, inc);
      ok(!/NaN|undefined|\{[a-z]+\}/.test(html.replace(/<[^>]+>/g, ' ')), `ready:electricity ${label} [${lang}] no NaN / undefined / unfilled {placeholder}`);
      return html;
    };
    r('producers', {}, 'en', [
      'role="img"',
      `Showing 1–15 of ${producers.length}`,
      `World, ${cds.rankYear}: ${formatTwh(eD.worldTotal(cds), 'en')}`,
      `${cName(producers[0]!.code, 'en')} + ${cName(producers[1]!.code, 'en')}: share of the world`,
      `Ukraine · #${ua.rank}`,
      'kpi kpi-home',
      `Ukraine: rank ${ua.rank} of ${producers.length}`,
      'Why Ukraine’s figures stop in 2022',
      'Ember, Yearly Electricity Data (CC BY 4.0)',
    ]);
    r('producers uk', {}, 'uk', ['Хто виробляє', `Україна · №${ua.rank}`, 'Чому дані України закінчуються 2022 роком', 'ТВт·год']);
    const pc = r('per person', { metric: 'per-capita' }, 'en', ['Per person', 'Highest per person', 'World, per person a year']);
    ok(pc.includes('Iceland'), 'ready:electricity per person names Iceland');
    const table = r('table', { view: 'table' }, 'en', ['<table', 'Low-carbon share', '<tr class="is-home">', '2022*']);
    ok(inTable(table).indexOf('China') < inTable(table).indexOf('India'), 'ready:electricity table order');
    ok(!inTable(r('europe', { region: 'europe', view: 'table' }, 'en', ['Germany'])).includes('> India<'), 'ready:electricity europe filter');
    r('mix', { show: 'mix' }, 'en', ['Gas, oil &amp; other fossil', 'World: fossil fuels', 'Countries where coal gives over half', 'Ukraine · #']);
    r('mix clean', { show: 'mix', order: 'clean' }, 'en', ['Cleanest first', 'low-carbon']);
    r('mix table uk', { show: 'mix', view: 'table' }, 'uk', ['<table', 'Вугілля', 'Сонце', 'Низьковуглец.']);
    r('world', { show: 'world' }, 'en', ['Share of world generation', 'First year renewables generated more than coal', '2025', 'solar generated more than wind']);
    r('world table', { show: 'world', view: 'table' }, 'en', ['<table', 'gCO2/kWh', '2000']);
    r('world uk', { show: 'world' }, 'uk', ['Світ, 2025', 'Відновлювані']);
    r('race', { show: 'race' }, 'en', ['Race controls', '2025 · #1 China', 'Ember’s 2025 figures cover 91 countries']);
    r('race wind 2010 table', { show: 'race', source: 'wind', year: '2010', view: 'table' }, 'en', ['<table', 'Wind power by country, 2010', 'United States']);
    r('race uk', { show: 'race', year: '2010' }, 'uk', ['Керування перегонами', `2010 · №1 ${cName('DE', 'uk')}`]);
    r('carbon', { show: 'carbon' }, 'en', ['Cleanest first', 'World average, 2024', '471\u00a0g/kWh', 'Ukraine · #']);
    r('carbon dirtiest', { show: 'carbon', order: 'dirtiest' }, 'en', ['Dirtiest first', cName('TM', 'en')]);
    r('access', { show: 'access' }, 'en', ['Share with access', 'People without electricity, 2024', 'Sub-Saharan Africa', cName('SS', 'en')]);
    r('access people', { show: 'access', metric: 'people' }, 'en', ['People without', 'Nigeria', 'World Bank']);
    r('access uk table', { show: 'access', view: 'table' }, 'uk', ['<table', 'З доступом', 'Україна']);
    r('ukraine', { show: 'ukraine' }, 'en', ['Ukraine, 1990: 300.7\u00a0TWh → 2022: 111.5\u00a0TWh', 'Zaporizhzhia NPP, 2021', '23.1%', 'Why Ukraine’s figures stop in 2022', 'Energoatom, management report 2021']);
    r('ukraine table', { show: 'ukraine', view: 'table' }, 'en', ['<table', '1990', 'Net imports']);
    r('ukraine uk', { show: 'ukraine' }, 'uk', ['Запорізька АЕС, 2021', 'Чому дані України закінчуються 2022 роком']);
    r('hostile', { show: 'x', metric: '<b>', order: 'zz', year: '99999', source: 'coal', page: '-3', focus: 'qq', region: 'mars' }, 'en', ['QQ: not in this list']);
    r('hostile race year', { show: 'race', year: '1900' }, 'en', ['2025 · #1']);
  }

  // CHANGED (S3-tx): taxes — five angles (burden both orders, mix in two units, the wage tax with Ukraine computed, the
  // corporate rates with the zero-rate list and the 15 % minimum, Ukraine's budget), tables, EN + UK, hostile params.
  // Expected numbers come from the shipped files through the entry's own derivations.
  if (CATALOG.some((m) => m.id === 'taxes')) {
    const { default: Tx } = await import('../src/viz/taxes/index');
    const tD = await import('../src/viz/taxes/data');
    const { formatShare, formatUahBn } = await import('../src/lib/format');
    const { countryName: cName } = await import('../src/lib/countries');
    const T = (f: string): unknown => JSON.parse(readFileSync(`public/data/taxes/${f}`, 'utf8'));
    const rev = tD.parseRevenue(T(tD.FILES.revenue));
    const burden = tD.rankRevenue(rev);
    const uaB = burden.find((r) => r.code === 'UA')!;
    const corp = tD.parseCorporate(T(tD.FILES.corporate));
    const uaC = tD.rankCorporate(corp).find((r) => r.code === 'UA')!;
    const bud = tD.fullYears(tD.parseBudget(T(tD.FILES.budget))).at(-1)!;
    const r = (label: string, params: Record<string, string>, lang: 'en' | 'uk', inc: string[]): string => {
      const html = check(`ready:taxes ${label}`, h(Tx, { params, setParams: noop }), lang, 1500, inc);
      ok(!/NaN|undefined|\{[a-z]+\}/.test(html.replace(/<[^>]+>/g, ' ')), `ready:taxes ${label} [${lang}] no NaN / undefined / unfilled {placeholder}`);
      return html;
    };
    r('burden', {}, 'en', [
      'role="img"',
      `Showing 1–15 of ${burden.length}`,
      `OECD average, ${rev.year}: ${formatShare(rev.oecd.total / 100, 'en')}`,
      `${cName(burden[0]!.code, 'en')} collects the most in taxes`,
      `Ukraine · #${uaB.rank}`,
      'kpi kpi-home',
      `Ukraine: rank ${uaB.rank} of ${burden.length}`,
      'Did you know',
      'of the 10 highest are European countries',
      'Global Revenue Statistics (CC BY 4.0)',
    ]);
    r('burden uk', {}, 'uk', ['Скільки забирає держава', `Україна · №${uaB.rank}`, 'Цікаво']);
    const bt = r('burden table', { view: 'table' }, 'en', ['<table', '<tr class="is-home">', 'Tax revenue by country']);
    ok(inTable(bt).indexOf(cName(burden[0]!.code, 'en')) < inTable(bt).indexOf(cName('UA', 'en')), 'ready:taxes burden table order');
    const low = r('burden lowest table', { order: 'lowest', view: 'table' }, 'en', ['Lowest first']);
    ok(inTable(low).indexOf(cName(burden.at(-1)!.code, 'en')) < inTable(low).indexOf(cName(burden[0]!.code, 'en')), 'ready:taxes lowest first');
    ok(!inTable(r('burden europe', { region: 'europe', view: 'table' }, 'en', ['Denmark'])).includes(`> ${cName('SO', 'en')}<`), 'ready:taxes europe filter');
    r('mix', { show: 'mix' }, 'en', ['What taxes are made of', 'OECD average', 'Goods &amp; services (VAT, excise, customs)', 'Ukraine collects', 'Property taxes: Ukraine']);
    r('mix share', { show: 'mix', unit: 'share' }, 'en', ['Share of all taxes']);
    r('mix table uk', { show: 'mix', view: 'table' }, 'uk', ['<table', 'Товари', 'Україна']);
    r('wage', { show: 'wage' }, 'en', [
      'Tax on a wage',
      'Belgium',
      '36.9%*',
      'personal income tax 18% + military levy 5%',
      'rose in 24 OECD countries, fell in 11',
      'Not an OECD figure',
      'Taxing Wages 2026 (CC BY 4.0)',
    ]);
    r('wage uk', { show: 'wage' }, 'uk', ['Податок на зарплату', 'Це не цифра OECD', 'ЄСВ']);
    r('wage table', { show: 'wage', view: 'table' }, 'en', ['<table', '<tr class="is-home">', 'Employer’s social contributions']);
    r('corporate', { show: 'corporate' }, 'en', [
      `${cName('KM', 'en')} has the highest corporate tax rate, 50%`,
      `No corporate income tax, ${corp.year}`,
      'Top-up to 15 % (QDMTT)',
      `Ukraine · #${uaC.rank}`,
      'World average, 2026',
      'law No. 4015-IX',
      'Tax Foundation',
    ]);
    r('corporate table', { show: 'corporate', view: 'table' }, 'en', ['<table', 'With 15 % minimum', '<tr class="is-home">']);
    r('corporate uk', { show: 'corporate', order: 'lowest' }, 'uk', ['Податок на прибуток', 'Найнижчі спершу', 'Закон № 4015-IX']);
    r('budget', { show: 'budget' }, 'en', [
      `In ${bud.year} taxes brought ${formatUahBn(bud.lines.tax, 'en')}`,
      'more than all taxes',
      '2026, January–October',
      'What covered spending',
      'Ministry of Finance of Ukraine',
    ]);
    r('budget table', { show: 'budget', view: 'table' }, 'en', ['<table', 'Defence', 'Taxes ÷ spending', '2021']);
    r('budget uk', { show: 'budget' }, 'uk', ['Бюджет України', 'більше за всі податки', 'січень–жовтень', 'Міністерство фінансів України']);
    r('hostile', { show: 'x', order: 'zz', unit: '<b>', page: '-3', focus: 'qq', region: 'mars', view: 'x' }, 'en', ['QQ: not in this list']);
  }

  // CHANGED (S3-ai1): AI models — angles A · B · F, tables, EN + UK, the rule, hostile params. Expected numbers come
  // from the shipped files through the entry's own derivations. CHANGED (S3-ai2): published; + angles C · D · E.
  if (CATALOG.some((m) => m.id === 'ai-models')) {
    const { default: Ai } = await import('../src/viz/ai-models/index');
    const aD = await import('../src/viz/ai-models/data');
    const { formatNumber } = await import('../src/lib/format');
    const A = (f: string): unknown => JSON.parse(readFileSync(`public/data/ai-models/${f}`, 'utf8'));
    const rel = aD.parseReleases(A(aD.FILES.releases));
    const cmp = aD.parseCompute(A(aD.FILES.compute));
    const top = aD.largest(cmp.rows);
    const newest = rel.rows.at(-1)!;
    const r = (label: string, params: Record<string, string>, lang: 'en' | 'uk', inc: string[]): string => {
      const html = check(`ready:ai ${label}`, h(Ai, { params, setParams: noop }), lang, 1500, inc);
      ok(!/NaN|undefined|\{[a-z0-9]+\}/.test(html.replace(/<[^>]+>/g, ' ')), `ready:ai ${label} [${lang}] no NaN / undefined / unfilled {placeholder}`);
      return html;
    };
    r('timeline', {}, 'en', ['role="img"', 'Timeline', `${rel.rows.length} models`, 'Why these eight companies', 'AllenAI/UW', newest.model]);
    const whole = r('timeline whole', {}, 'en', []);
    ok(!whole.includes('>Whole period<'), 'ready:ai timeline: no reset button over the whole period');
    r('timeline 2024', { from: '2024-01', to: '2024-12' }, 'en', ['Jan 2024 – Dec 2024', 'Whole period']);
    r('timeline table openai', { company: 'openai', view: 'table' }, 'en', ['<table', 'OpenAI: every model', 'GPT-1']);
    r('timeline uk', {}, 'uk', ['Хронологія', 'Чому саме ці вісім компаній']);
    r('scale', { show: 'scale' }, 'en', ['Scale', formatNumber(cmp.rows.length, 'en'), '×4.7', top.model, 'Zoom in', 'Anthropic 3 of 30']);
    r('scale table', { show: 'scale', view: 'table' }, 'en', ['<table', 'The 50 largest training runs since 2017', top.model]);
    r('scale uk company', { show: 'scale', company: 'meta', view: 'table' }, 'uk', ['<table', 'Meta: усі моделі з числом']);
    r('origins', { show: 'origins' }, 'en', ['Who and where', '148 : 160', 'China vs the U.S., 2025', '* 2026: to 30 Sep']); // Sep / Sept by ICU version
    r('origins access table', { show: 'origins', split: 'access', view: 'table' }, 'en', ['<table', 'Open weights', 'Not recorded', '2026*']);
    r('origins uk', { show: 'origins' }, 'uk', ['Хто й звідки', 'Китай проти США, 2025']);
    // CHANGED (S3-ai2): C · D · E are lazy chunks — a first render starts their imports, then they render at once.
    for (const show of ['arena', 'users', 'lineage']) check(`ready:ai ${show} first render`, h(Ai, { params: { show }, setParams: noop }), 'en', 100);
    await Promise.all([import('../src/viz/ai-models/arena'), import('../src/viz/ai-models/users'), import('../src/viz/ai-models/lineage')]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    check('ready:ai lazy angle C renders after its chunk loads', h(Ai, { params: { show: 'arena' }, setParams: noop }), 'en', 100, ['LMArena leaderboard-dataset']);
    // CHANGED (S3-ai2): C — No. 1 on LMArena.
    const ar = aD.parseArena(A(aD.FILES.arena));
    const runs = aD.arenaRuns(ar);
    const longest = runs.reduce((a, b) => (b.days > a.days ? b : a));
    r('arena', { show: 'arena' }, 'en', [
      'role="img"',
      'No. 1 on LMArena',
      '1,042 days',
      `${runs.length} runs at No. 1, 5 companies`,
      String(runs.length - 1),
      `longest run: ${longest.model}`,
      runs.at(-1)!.model,
      'style control from',
      'Claude 1, 2.0 and 2.1',
      'LMArena leaderboard-dataset (CC BY 4.0)',
    ]);
    r('arena table', { show: 'arena', view: 'table' }, 'en', ['<table', `Every run at No. 1`, runs[0]!.model, 'No. 1 when read', 'Days in the top 3', 'Mistral', '>501<', '>44<']);
    r('arena uk google', { show: 'arena', company: 'google' }, 'uk', ['№1 на LMArena', 'kpi kpi-home', 'Google: частка днів на №1', 'днів']);
    // D — users.
    const cl = aD.parseClaims(A(aD.FILES.claims));
    r('users', { show: 'users' }, 'en', ['role="img"', 'Users', 'more than 1.2 billion', 'ChatGPT, weekly active users', 'Gemini app', 'Anthropic, Alibaba, Mistral, DeepSeek', 'weekly users', 'never joined', 'not drawn']);
    const ut = r('users table', { show: 'users', view: 'table' }, 'en', ['<table', `Every figure`, `(${cl.claims.length})`, 'href="https://openai.com/index/scale-the-benefits-of-ai/"', 'blog.google', 'www.sec.gov', 'rel="noopener noreferrer"', '400 million']);
    ok(!/href="http:/.test(ut), 'ready:ai users table links https only');
    r('users uk', { show: 'users' }, 'uk', ['Користувачі', 'понад 1,2', 'Сімейство Copilot', 'не знайдено']);
    r('users anthropic', { show: 'users', company: 'anthropic' }, 'en', ['Anthropic: no user count published by the company was found.']);
    r('users openai', { show: 'users', company: 'openai' }, 'en', ['kpi kpi-home']);
    // E — built on.
    const ln = aD.parseLineage(A(aD.FILES.lineage));
    const mostBuilt = ln.heroes[0]!;
    const fam = aD.familyTrees(mostBuilt)[0]!;
    const le = r('lineage', { show: 'lineage' }, 'en', ['Built on', `${formatNumber(mostBuilt.derived, 'en')} models`, `by ${mostBuilt.orgs} other organizations`, `largest family: ${fam.model}`, '* 2026', 'aria-expanded="false"', 'Epoch AI']);
    ok(!le.includes('aria-expanded="true"'), 'ready:ai lineage: no tree open without a company');
    r('lineage meta', { show: 'lineage', company: mostBuilt.id }, 'en', ['aria-expanded="true"', 'role="img"', `of ${mostBuilt.derived} shown`, 'the largest families first', 'fam-row is-home']);
    r('lineage table meta', { show: 'lineage', company: mostBuilt.id, view: 'table' }, 'en', ['<table', `every model built on its models (${mostBuilt.derived})`, fam.children[0]!.model, '2026*']);
    r('lineage table', { show: 'lineage', view: 'table' }, 'en', ['<table', 'Pick a company']);
    r('lineage uk', { show: 'lineage' }, 'uk', ['Родовід', `моделей — ${mostBuilt.derived}`, 'Дерево']);
    const hl = r('hostile lineage', { show: 'lineage', company: '<x>', view: 'zz' }, 'en', ['Built on']);
    ok(!hl.includes('aria-expanded="true"') && !hl.includes('<x>'), 'ready:ai hostile lineage: no tree, nothing echoed');
    r('hostile users', { show: 'users', company: 'nobody', split: 'access', from: '2024-01' }, 'en', ['Users']);
    // CHANGED (S3-ai3): a headline sentence + "Did you know" on every angle; events on the timeline (numbers from insights.ts).
    const ins = await import('../src/viz/ai-models/insights');
    const { formatMonth, formatPeople, formatYears } = await import('../src/lib/format');
    const peak = ins.busiestMonth(rel.rows)!;
    const firsts = ins.arenaFirsts(ar);
    r('S3-ai3 timeline', {}, 'en', ['class="angle-lead"', 'models of the eight companies; the busiest month was', 'Did you know', `The busiest month on the lanes: ${formatMonth(peak.month, 'en')}, with ${peak.n}`, 'ChatGPT launched (OpenAI), 30 Nov 2022', 'events (hover']);
    r('S3-ai3 timeline openai', { company: 'openai' }, 'en', ['OpenAI: ', 'the first GPT-1']);
    r('S3-ai3 timeline xai 2019', { company: 'xai', from: '2019-01', to: '2019-12' }, 'en', ['xAI: no models, Jan 2019 – Dec 2019.']);
    r('S3-ai3 timeline table', { view: 'table' }, 'en', [`Events on the timeline (${firsts.length + ins.MANUAL_EVENTS.length})`, 'href="https://openai.com/index/chatgpt/"', 'Anthropic: first day at No. 1 on LMArena', firsts[0]!.model]);
    r('S3-ai3 timeline uk', {}, 'uk', ['Цікаво', 'Запуск ChatGPT (OpenAI)', 'Найбільше моделей вісімки за місяць']);
    const vs = ins.firstVsLargest(cmp.rows);
    r('S3-ai3 scale', { show: 'scale' }, 'en', ['The largest training run grew from', `took ${formatPeople(vs.ratio, 'en')} times the compute of ${vs.first.model}`, `would take ${formatYears(vs.years, 'en')}`]);
    r('S3-ai3 scale anthropic', { show: 'scale', company: 'anthropic' }, 'en', ['Anthropic: the largest training run with a figure is']);
    r('S3-ai3 scale uk', { show: 'scale' }, 'uk', ['Найбільше навчання зросло з', `тривало б ${formatYears(vs.years, 'uk')}`]);
    const vw = await import('../src/viz/ai-models/views');
    const lf = vw.leadFacts(vw.companyRuns(ar));
    r('S3-ai3 arena', { show: 'arena' }, 'en', ['held No. 1 the longest', `The lead passed from one company to another ${lf.changes} times.`, 'The longest stretch of one company:', 'The shortest:']);
    r('S3-ai3 arena mistral', { show: 'arena', company: 'mistral' }, 'en', ['Mistral: never No. 1 from']);
    r('S3-ai3 arena anthropic uk', { show: 'arena', company: 'anthropic' }, 'uk', ['Anthropic: №1 —', 'Переходів першого місця']);
    const pop = JSON.parse(readFileSync('public/data/population-by-country/population-2025.json', 'utf8')) as { world: number };
    const big = Math.max(...cl.claims.map((c) => c.value));
    r('S3-ai3 users', { show: 'users' }, 'en', ['ChatGPT: more than 1.2 billion weekly active users as of', 'The fastest doubling: ChatGPT', `as many as 1 in ${vw.oneIn(pop.world, big)} of the world’s`, 'is not a count of people']);
    r('S3-ai3 users uk', { show: 'users' }, 'uk', ['Найшвидше подвоєння', `кожен ${vw.oneIn(pop.world, big)}-й`]);
    const bf = vw.baseFacts(ln)!;
    r('S3-ai3 lineage', { show: 'lineage' }, 'en', ['The most models are built on', `${bf.top.model} (Meta) has the most models built directly on it: ${bf.top.children}.`, 'Next, among the other companies:']);
    r('S3-ai3 lineage xai', { show: 'lineage', company: 'xai' }, 'en', ['xAI: no model in Epoch AI’s database is recorded as built on its models.']);
    r('S3-ai3 lineage uk', { show: 'lineage', company: 'meta' }, 'uk', ['Meta: моделей на її моделях —', 'Далі, серед інших компаній']);
    const jump = ins.biggestJump(aD.parseOrigins(A(aD.FILES.origins)))!;
    r('S3-ai3 origins', { show: 'origins' }, 'en', ['— the most models recorded,', `The biggest jump: ${jump.year}`, 'more than half of the models recorded had open weights']);
    r('S3-ai3 origins access uk', { show: 'origins', split: 'access' }, 'uk', ['з відкритими вагами —', 'Найбільший стрибок']);
    const hostile = r('hostile', { show: '<x>', company: '<script>', from: '9999-99', to: '2010-01', split: 'zz' }, 'en', ['Timeline']);
    ok(!hostile.includes('<script>'), 'ready:ai hostile params never echoed');
    // CHANGED (S3-ai4): G — "Then and now", a lazy chunk: warm it up like C · D · E, then check the day against dayState.
    check('ready:ai day first render', h(Ai, { params: { show: 'day' }, setParams: noop }), 'en', 100);
    await import('../src/viz/ai-models/day');
    await new Promise((resolve) => setTimeout(resolve, 0));
    const ds = await import('../src/viz/ai-models/dayState');
    const recs = aD.parseRecords(A(aD.FILES.records)).rows;
    const lastDay = ds.dayLast(ar, rel);
    const def = ds.defaultDay(lastDay);
    const { formatDate } = await import('../src/lib/format');
    const mDef = ds.modelsOn(rel, def);
    const lDef = ds.leaderOn(runs, def)!;
    const g = r('day', { show: 'day' }, 'en', [
      'Then and now',
      'class="angle-lead"',
      `On ${formatDate(def, 'en')}, the eight companies had released ${formatNumber(mDef.then, 'en')} models`,
      `by ${formatDate(rel.through, 'en')}, ${formatNumber(rel.rows.length, 'en')}`,
      `value="${def}"`,
      'type="range"',
      'A year earlier',
      'ChatGPT launched (OpenAI)',
      'Anthropic: first No. 1',
      lDef.run.model,
      runs.at(-1)!.model,
      ds.recordOn(recs, def)!.model,
      recs.at(-1)!.model,
      'Did you know',
      'nothing is interpolated',
      'Users, as each company counts them',
    ]);
    ok(g.includes('aria-pressed="true"'), 'ready:ai day: the default day is pressed among the jumps');
    r('day chatgpt', { show: 'day', on: '2022-11-30' }, 'en', [
      'value="2022-11-30"',
      'The LMArena data begin on',
      'No company had published a user count yet (the first: 2 Oct 2024)',
      `the eight companies had released ${ds.modelsOn(rel, '2022-11-30').then} models`,
      ds.recordOn(recs, '2022-11-30')!.model,
      'where the LMArena data begin',
    ]);
    r('day 2018', { show: 'day', on: '2018-06-01' }, 'en', ['the eight companies had released 1 model;']);
    r('day 2017', { show: 'day', on: '2017-01-02' }, 'en', ['none of the eight companies had a model on the lanes yet', 'No figure yet.']);
    r('day last', { show: 'day', on: lastDay }, 'en', ['is still the record']);
    r('day table', { show: 'day', on: '2025-03-31', view: 'table' }, 'en', ['<table', 'On 31 Mar 2025 and in the latest data', 'Models per company', 'GPT-4.5', '>202<', 'Users, as each company counts them: ChatGPT']);
    r('day uk', { show: 'day' }, 'uk', ['Тоді й тепер', 'у восьми компаній було моделей —', 'Рік тому', 'Запуск ChatGPT (OpenAI)', 'Цікаво', 'Найбільше навчання']);
    const gUk = r('day uk 2022', { show: 'day', on: '2022-11-30' }, 'uk', ['Дані LMArena починаються', 'Жодна компанія ще не публікувала']);
    ok(!/р\.\./.test(gUk.replace(/<[^>]+>/g, '')), 'ready:ai day uk: no double full stop after an abbreviated date');
    for (const on of ['2016-01-01', '2099-01-01', '2025-02-29', '<script>']) {
      const bad = r(`day hostile ${on}`, { show: 'day', on }, 'en', [`value="${def}"`]);
      ok(!bad.includes('<script>'), `ready:ai day hostile ${on}: nothing echoed`);
    }
  }

  // CHANGED (S3-rb): GDP (PPP) per capita — three years, "× world average", table, region filter, EN + UK.
  if (CATALOG.some((m) => m.id === 'gdp-ppp-per-capita')) {
    const { default: Ppp } = await import('../src/viz/gdp-ppp-per-capita/index');
    check('ready:ppp chart', h(Ppp, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      'Showing 1–15 of 185',
      'World average, 2025: $25,704',
      'Singapore',
      '130.9×',
      '80 / 185',
      'GDP by country',
    ]);
    check('ready:ppp uk', h(Ppp, { params: {}, setParams: noop }), 'uk', 1500, ['Світове середнє', 'Сінгапур', 'ПКС']);
    check('ready:ppp 2023 table', h(Ppp, { params: { year: '2023', view: 'table' }, setParams: noop }), 'en', 5000, [
      '<table',
      '197 rows',
      'Luxembourg',
      '152,596',
      'Ukraine',
      '0.76×',
    ]);
    const africa = check('ready:ppp africa', h(Ppp, { params: { region: 'africa', view: 'table' }, setParams: noop }), 'en', 2000, ['Burundi']);
    ok(!africa.includes(' Singapore</th>'), 'ready:ppp africa filter excludes Asia');
  }

  // CHANGED (S3-rb): robotization — top 15, joint Belgium & Luxembourg row, table, region filter, EN + UK.
  if (CATALOG.some((m) => m.id === 'robotization')) {
    const { default: Rb } = await import('../src/viz/robotization/index');
    check('ready:robots chart', h(Rb, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      'Top 15 of the 22 economies',
      '9.2×',
      '9 / 15',
      'rank 22 of 22',
    ]);
    check('ready:robots uk', h(Rb, { params: {}, setParams: noop }), 'uk', 1500, ['Світове середнє', 'Бельгію й Люксембург']);
    const table = check('ready:robots table', h(Rb, { params: { view: 'table' }, setParams: noop }), 'en', 3000, [
      '<table',
      'South Korea',
      '1,220',
      'Belgium &amp; Luxembourg',
      '232*',
      'Taiwan',
    ]);
    ok(!table.includes(' China</th>'), 'ready:robots table shows the top 15 only (China is 22nd)');
    check('ready:robots table uk', h(Rb, { params: { view: 'table' }, setParams: noop }), 'uk', 3000, ['Бельгія і Люксембург', 'Південна Корея']);
    const asia = check('ready:robots asia', h(Rb, { params: { region: 'asia', view: 'table' }, setParams: noop }), 'en', 1500, ['Singapore']);
    ok(!asia.includes(' Germany</th>'), 'ready:robots asia filter excludes Europe');
  }

  // CHANGED (S3-rb): crime index — UNODC homicide rate (+ Numbeo when its file ships), table, filter, EN + UK.
  if (CATALOG.some((m) => m.id === 'crime-index')) {
    const { default: Cr } = await import('../src/viz/crime-index/index');
    const { default: crMeta } = await import('../src/viz/crime-index/meta');
    for (const file of crMeta.data) {
      primeDataset(dataUrl('crime-index', file), JSON.parse(readFileSync(`public/data/crime-index/${file}`, 'utf8')));
    }
    check('ready:crime chart', h(Cr, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      'Showing 1–15 of 166',
      '>166</option>', // CHANGED (S3-fx): a last page of one row is one number, not "166–166"
      'World estimate, 2024: 5.1 per 100,000',
      'War deaths are not intentional homicides',
    ]);
    check('ready:crime uk', h(Cr, { params: {}, setParams: noop }), 'uk', 1500, ['Світова оцінка', 'на 100 000']);
    check('ready:crime table', h(Cr, { params: { view: 'table' }, setParams: noop }), 'en', 5000, [
      '<table',
      'Haiti',
      '7,574',
      'United Kingdom',
      'combined here',
      'Central Iraq only',
      'latest UNODC figure is for 2021',
    ]);
    const americas = check('ready:crime americas', h(Cr, { params: { region: 'americas', view: 'table' }, setParams: noop }), 'en', 2000, ['Haiti']);
    ok(!americas.includes(' Germany</th>'), 'ready:crime americas filter excludes Europe (Haiti is in the Americas)');
    if (crMeta.data.length > 1) {
      // CHANGED (S3-rb): Numbeo shipped — both tabs, its chart, its table order and the UK strings.
      check('ready:crime tabs', h(Cr, { params: {}, setParams: noop }), 'en', 1500, ['Homicide rate (UNODC)', 'Crime Index (Numbeo)']);
      check('ready:crime numbeo chart', h(Cr, { params: { show: 'numbeo' }, setParams: noop }), 'en', 1500, [
        'Showing 1–15 of 148',
        'Highest: Papua New Guinea, 80.8',
        'Numbeo 2026 Mid-Year',
        'Data © Numbeo',
      ]);
      const nt = check('ready:crime numbeo', h(Cr, { params: { show: 'numbeo', view: 'table' }, setParams: noop }), 'en', 3000, ['Safety Index', 'Numbeo', 'Andorra', '19.2']);
      ok(inTable(nt).indexOf('Jamaica') < inTable(nt).indexOf('Guyana'), 'ready:crime numbeo keeps Numbeo’s order for equal indexes (Jamaica before Guyana)');
      check('ready:crime numbeo uk', h(Cr, { params: { show: 'numbeo' }, setParams: noop }), 'uk', 1500, ['Індекс злочинності (Numbeo)', 'Дані © Numbeo']);
    } else {
      const fallback = check('ready:crime numbeo pending', h(Cr, { params: { show: 'numbeo' }, setParams: noop }), 'en', 1500, ['World estimate']);
      ok(!fallback.includes('Crime Index (Numbeo)'), 'ready:crime hides the Numbeo tab while its file is not shipped');
    }
  }

  // CHANGED (S3-rb): Global Peace Index 2026 — both orders, ties, the Honduras note, table, filter, EN + UK.
  if (CATALOG.some((m) => m.id === 'global-peace-index')) {
    const { default: Gp } = await import('../src/viz/global-peace-index/index');
    const { default: gpMeta } = await import('../src/viz/global-peace-index/meta');
    for (const file of gpMeta.data) {
      primeDataset(dataUrl('global-peace-index', file), JSON.parse(readFileSync(`public/data/global-peace-index/${file}`, 'utf8')));
    }
    check('ready:gpi chart', h(Gp, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      'Showing 1–15 of 163',
      'First: 1 Iceland, 1.161',
      '99 countries became less peaceful, 62 more peaceful',
      'Most peaceful first',
      'educational, non-commercial purposes',
    ]);
    check('ready:gpi least', h(Gp, { params: { order: 'least' }, setParams: noop }), 'en', 1500, ['First: 163 Russia, 3.367']);
    check('ready:gpi uk', h(Gp, { params: {}, setParams: noop }), 'uk', 1500, ['Спершу наймирніші', 'Нижчий бал = мирніше', 'Ісландія']);
    const table = check('ready:gpi table', h(Gp, { params: { view: 'table' }, setParams: noop }), 'en', 5000, [
      '<table',
      '=70',
      '=142',
      'Ukraine',
      '3.184',
      '▲2',
      'rank 96, level with Cambodia (2.075)',
      '2.075*',
    ]);
    ok(inTable(table).indexOf('Iceland') < inTable(table).indexOf('Russia'), 'ready:gpi table in the report order by default');
    const europe = check('ready:gpi europe', h(Gp, { params: { region: 'europe', order: 'least', view: 'table' }, setParams: noop }), 'en', 2000, ['Russia', 'Ukraine']);
    ok(!europe.includes(' Japan</th>'), 'ready:gpi europe filter excludes Asia');
    ok(inTable(europe).indexOf('Russia') < inTable(europe).indexOf('Iceland'), 'ready:gpi least-peaceful order puts Russia before Iceland');
    // CHANGED (S3-fx): the shared Pager (sized from its longest label) and the "bars start at 1" wording.
    // The axis title itself is drawn by D3 in an effect — covered by the jsdom test (test-ranked-bar.ts).
    check('ready:gpi pager', h(Gp, { params: {}, setParams: noop }), 'en', 1500, [
      'class="field field-pager"',
      'style="--pager-ch:7"',
      '>1–15</option>',
      '>151–163</option>',
      'aria-label="Previous rows" disabled=""',
      '(1–5, lower = more peaceful; bars start at 1)',
    ]);
    check('ready:gpi pager last', h(Gp, { params: { page: '11' }, setParams: noop }), 'en', 1500, [
      'Showing 151–163 of 163',
      'aria-label="Next rows" disabled=""',
      '<option value="11" selected="">151–163</option>',
    ]);
    check('ready:gpi pager uk', h(Gp, { params: {}, setParams: noop }), 'uk', 1500, [
      '>Рядки</label>',
      'aria-label="Попередні рядки"',
      '(1–5, нижчий = мирніше; стовпці від 1)',
    ]);
    ok(!table.includes('field-pager'), 'ready:gpi table view has no pager');
  }

  // CHANGED (S3-uf): «Ukraine in focus» on the six country rankings — Finder (rank in the current list, "of N"), the
  // country picker (chip), the table's is-home row, the KPI tile on pages with a KPI row, ?focus=none / pl, a region
  // that hides Ukraine (the button stays: the jump resets the region), EN + UK. Ranks come from the shipped files.
  {
    const gdpD = await import('../src/viz/gdp-by-country/data');
    const pppD = await import('../src/viz/gdp-ppp-per-capita/data');
    const popD = await import('../src/viz/population-by-country/data');
    const landD = await import('../src/viz/land-area/data');
    const crD = await import('../src/viz/crime-index/data');
    const gpD = await import('../src/viz/global-peace-index/data');
    const J = (id: string, f: string): unknown => JSON.parse(readFileSync(`public/data/${id}/${f}`, 'utf8'));
    const areaD = landD.parseAreaDataset(J('land-area', landD.DATA_FILE));
    type Pos = { rank: number | null; code: string };
    const ua = (list: readonly Pos[]): { rank: number; total: number } => {
      const charted = list.filter((r) => r.rank !== null);
      return { rank: charted.find((r) => r.code === 'UA')!.rank!, total: charted.length };
    };
    const pages: Array<{ id: string; tile: boolean; pos: { rank: number; total: number }; detail?: string }> = [
      { id: 'gdp-by-country', tile: false, pos: ua(gdpD.rankGdp(gdpD.parseGdpDataset(J('gdp-by-country', gdpD.dataFile('total', gdpD.LATEST_YEAR))))), detail: 'bn' },
      { id: 'gdp-ppp-per-capita', tile: true, pos: ua(pppD.rankPpp(pppD.parsePppDataset(J('gdp-ppp-per-capita', pppD.dataFile(pppD.LATEST_YEAR))))) },
      { id: 'population-by-country', tile: true, pos: ua(popD.rankPopulation(popD.parsePopDataset(J('population-by-country', popD.DATA_FILE)), 'population', null)) },
      { id: 'land-area', tile: true, pos: ua(landD.rankArea(areaD, 'land', 'area')) },
      { id: 'crime-index', tile: false, pos: ua(crD.rankHomicide(crD.parseHomicideDataset(J('crime-index', crD.HOMICIDE_FILE)))) },
      { id: 'global-peace-index', tile: false, pos: ua(gpD.parseGpiDataset(J('global-peace-index', gpD.DATA_FILE)).rows) },
    ];
    for (const { id, tile, pos, detail } of pages) {
      if (!CATALOG.some((m) => m.id === id)) continue;
      const Body = (await getVizLoader(id)!()).default as ComponentType<{ params: object; setParams: () => void }>;
      const r = (params: Record<string, string>, lang: 'en' | 'uk', inc: string[]): string =>
        check(`ready:${id} focus ${JSON.stringify(params)}`, h(Body, { params, setParams: noop }), lang, 1500, inc);
      const en = r({}, 'en', [`Ukraine · #${pos.rank}`, `In this ranking of ${pos.total}:`, 'Highlight countries', 'class="fp-chip"', 'Go to the row of Ukraine']);
      ok(/class="fp-chip"[^>]*>Ukraine /.test(en), `ready:${id} focus: Ukraine chip`);
      r({}, 'uk', [`Україна · №${pos.rank}`, `У цьому рейтингу з ${pos.total}:`, 'Виділити країни', 'Перейти до рядка «Україна»']);
      if (tile) {
        ok(en.includes('kpi kpi-home') && en.includes(`Ukraine: rank ${pos.rank} of ${pos.total}`), `ready:${id} focus: KPI tile`);
        ok(!en.includes('finder-detail'), `ready:${id} focus: value in the tile, not in the Finder`);
        r({}, 'uk', [`Україна: місце ${pos.rank} з ${pos.total}`]);
      } else {
        ok(!en.includes('kpi-home'), `ready:${id} focus: no tile without a KPI row`);
        ok(en.includes('class="finder-detail muted"') && (!detail || en.includes(detail)), `ready:${id} focus: value after the button`);
      }
      const table = r({ view: 'table' }, 'en', ['<tr class="is-home">']);
      const at = table.indexOf('<tr class="is-home">');
      ok(table.slice(at, at + 400).includes('Ukraine'), `ready:${id} focus: the table's is-home row is Ukraine`);
      ok(table.split('class="is-home"').length === 2, `ready:${id} focus: one is-home row by default`);
      const none = r({ focus: 'none' }, 'en', ['No highlighted countries.']);
      ok(!none.includes('class="finder"') && !none.includes('kpi-home'), `ready:${id} focus=none: no Finder, no tile`);
      ok(!r({ focus: 'none', view: 'table' }, 'en', []).includes('is-home'), `ready:${id} focus=none: no table highlight`);
      const pl = r({ focus: 'pl,ua' }, 'en', ['Poland · #', `Ukraine · #${pos.rank}`]);
      ok(pl.indexOf('Poland · #') < pl.indexOf('Ukraine · #'), `ready:${id} focus=pl,ua: buttons in the order added`);
      ok(!r({ focus: 'pl' }, 'en', ['Poland · #']).includes('Ukraine · #'), `ready:${id} focus=pl: Ukraine not highlighted`);
      r({ region: 'asia' }, 'en', [`Ukraine · #${pos.rank}`]);
      r({ focus: 'qq' }, 'en', ['QQ: not in this list']);
    }
  }

  // CHANGED (S3-re): real-estate-world — six angles, the city picker (default: Ukrainian cities; none; one city),
  // eight measures, KPIs, the shared table, region filter, pager, EN + UK. Expectations come from the shipped file
  // (ranks, names, counts), so a data refresh needs no new literals. D3 draws in effects: SSR checks the frames,
  // labels, KPIs, lists and tables; the drawn marks are covered by the jsdom tests (test-scatter-swarm.ts).
  if (CATALOG.some((m) => m.id === 'real-estate-world')) {
    const { default: Re } = await import('../src/viz/real-estate-world/index');
    const { default: reMeta } = await import('../src/viz/real-estate-world/meta');
    const reDataMod = await import('../src/viz/real-estate-world/data');
    const { defaultCities } = await import('../src/viz/real-estate-world/state');
    const { countryName: reCountry } = await import('../src/lib/countries');
    for (const file of reMeta.data) {
      primeDataset(dataUrl('real-estate-world', file), JSON.parse(readFileSync(`public/data/real-estate-world/${file}`, 'utf8')));
    }
    const reData = reDataMod.parseRealEstateDataset(JSON.parse(readFileSync(`public/data/real-estate-world/${reDataMod.DATA_FILE}`, 'utf8')));
    const centre = reDataMod.rankBy(reData, 'centre');
    const mortgage = reDataMod.rankByMeasure(reData, 'mortgage');
    const both = reData.rows.filter((r) => r.centre !== undefined && r.income !== undefined);
    const html = (v: string): string =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
    const ua = defaultCities(reData.rows).map((id) => reData.rows.find((r) => r.id === id)!);
    const bestUa = ua.filter((r) => r.centreRank !== undefined).sort((a, b) => a.centreRank! - b.centreRank!)[0]!;
    const kyiv = reData.rows.find((r) => r.id === 'kyiv-ua')!;
    const chart = check('ready:realestate chart', h(Re, { params: {}, setParams: noop }), 'en', 1500, [
      'role="img"',
      `Showing 1–15 of ${centre.length}`,
      `Median of ${centre.length} cities`,
      html(centre[0]!.row.name.en),
      'the dearest city centre',
      'class="field field-pager"',
      'Data © Numbeo',
      'Highlight cities',
      `aria-label="Remove ${html(kyiv.name.en)}"`,
      `value="${html(`${centre[0]!.row.name.en}, ${reCountry(centre[0]!.row.code, 'en')}`)}"`,
      `${html(bestUa.name.en)}: rank ${bestUa.centreRank} of ${centre.length}, the highest of your cities`,
      'Your cities in this ranking',
      `${html(bestUa.name.en)} · #${bestUa.centreRank}`,
    ]);
    for (const tab of ['Ranking', 'Price vs affordability', 'A year of income &amp; mortgage', 'Centre vs outskirts', 'World map', 'Compare']) {
      ok(chart.includes(`>${tab}</label>`), `ready:realestate angle tab "${tab}"`);
    }
    check('ready:realestate uk', h(Re, { params: {}, setParams: noop }), 'uk', 1500, [
      'Медіана',
      html(centre[0]!.row.name.uk),
      'Дані © Numbeo',
      'Виділити міста',
      `aria-label="Прибрати ${html(kyiv.name.uk)}"`,
      'Ціна vs доступність',
      'Рік доходу та іпотека',
      'Центр vs околиці',
      'Карта світу',
      'Порівняння',
    ]);
    check('ready:realestate page 2', h(Re, { params: { page: '2' }, setParams: noop }), 'en', 1500, [`Showing 16–30 of ${centre.length}`]);
    const table = check('ready:realestate table', h(Re, { params: { view: 'table' }, setParams: noop }), 'en', 8000, [
      '<table',
      'Centre, $/m²',
      'Outside, $/m²',
      'Centre ÷ outside',
      'Years of income',
      'm² a year',
      'Mortgage, % of income',
      'Price ÷ rent, centre',
      'Price ÷ rent, outside',
      'aria-sort="descending"',
      'class="is-home"',
      html(centre[centre.length - 1]!.row.name.en),
    ]);
    ok(!table.includes('field-pager'), 'ready:realestate table view has no pager');
    const over = mortgage.filter((c) => c.value > 100).length;
    check('ready:realestate mortgage', h(Re, { params: { measure: 'mortgage' }, setParams: noop }), 'en', 1500, [
      `${over} of ${mortgage.length} cities: the payment exceeds the whole income`,
      `${html(mortgage[0]!.row.name.en)}`,
      'the heaviest mortgage',
    ]);
    check('ready:realestate premium', h(Re, { params: { measure: 'premium' }, setParams: noop }), 'en', 1500, ['the outskirts cost more than the centre', 'the widest gap']);
    check('ready:realestate m2', h(Re, { params: { measure: 'm2' }, setParams: noop }), 'en', 1500, ['the most home for a year of income']);
    const firstEurope = centre.find((c) => c.row.region === 'europe')!;
    const firstAmericas = centre.find((c) => c.row.region === 'americas')!;
    const americas = check('ready:realestate americas', h(Re, { params: { region: 'americas', view: 'table' }, setParams: noop }), 'en', 2000, [
      html(firstAmericas.row.name.en),
    ]);
    const europeLabel = `${html(firstEurope.row.name.en)}, ${html(reCountry(firstEurope.row.code, 'en'))}`;
    const americasTable = americas.slice(americas.indexOf('<table'), americas.indexOf('</table>')); // the picker lists every city
    ok(americasTable.length > 0 && !americasTable.includes(europeLabel), `ready:realestate americas filter excludes Europe (${europeLabel})`);
    check('ready:realestate scatter', h(Re, { params: { show: 'scatter' }, setParams: noop }), 'en', 1500, [
      `Scatter plot of ${both.length} cities`,
      'rank correlation',
      'Cheap m², out of reach · ',
      'Dear m², high incomes · ',
      'For example',
    ]);
    check('ready:realestate scatter uk', h(Re, { params: { show: 'scatter' }, setParams: noop }), 'uk', 1500, ['Дешевий м², недосяжне житло', 'рангова кореляція']);
    check('ready:realestate scatter table', h(Re, { params: { show: 'scatter', view: 'table' }, setParams: noop }), 'en', 5000, ['<table', 'ordered by Years of income for a 90 m² home']);
    const noIncome = ua.filter((r) => r.income === undefined).map((r) => html(r.name.en));
    check('ready:realestate income', h(Re, { params: { show: 'income' }, setParams: noop }), 'en', 1500, [
      'What a year of income buys',
      `${html(kyiv.name.en)}: a year of income buys ${(90 / kyiv.income!).toFixed(1)}`,
      'Median of',
      `${over} of ${mortgage.length} cities: the payment exceeds the whole income`,
      `Beeswarm of ${mortgage.length} cities`,
      ...(noIncome.length ? [`${noIncome.join(', ')}: not in Numbeo’s property index`] : []),
    ]);
    check('ready:realestate centre', h(Re, { params: { show: 'centre' }, setParams: noop }), 'en', 1500, [
      'Median centre premium',
      'Dumbbell chart',
      '<option value="premium" selected="">Widest gap</option>',
      'Buy or rent?',
      'outside the centre',
      'class="field field-pager"',
    ]);
    check('ready:realestate centre inverse', h(Re, { params: { show: 'centre', sort: 'inverse' }, setParams: noop }), 'en', 1500, [
      '<option value="inverse" selected="">Outskirts dearer</option>',
    ]);
    check('ready:realestate map', h(Re, { params: { show: 'map', measure: 'income' }, setParams: noop }), 'en', 1500, [
      `World map of ${reDataMod.rankBy(reData, 'income').length} cities`,
      `Quartiles of ${reDataMod.rankBy(reData, 'income').length} cities`,
      `${reData.rows.length - reDataMod.rankBy(reData, 'income').length} cities have no value for this measure`,
    ]);
    check('ready:realestate compare', h(Re, { params: { show: 'compare' }, setParams: noop }), 'en', 1500, [
      'class="re-compare"',
      `#${kyiv.centreRank} of ${centre.length}`,
      'The bar under each value',
    ]);
    check('ready:realestate compare uk', h(Re, { params: { show: 'compare' }, setParams: noop }), 'uk', 1500, [`№${kyiv.centreRank} з ${centre.length}`]);
    const none = check('ready:realestate none', h(Re, { params: { show: 'compare', cities: 'none' }, setParams: noop }), 'en', 1000, [
      'Pick up to 5 cities above',
      'No highlighted cities.',
    ]);
    ok(!none.includes('class="fp-chip"'), 'ready:realestate cities=none shows no chips');
    check('ready:realestate one city', h(Re, { params: { cities: 'warsaw-pl' }, setParams: noop }), 'en', 1500, ['aria-label="Remove Warsaw"', 'Warsaw · #']);
  }

  // CHANGED (S3-cp): "Ukraine in numbers" (#/c/ua) — loading state, ready state in EN + UK, 404 for other codes,
  // the top-bar link, the banner on the Ukraine tab only.
  {
    const { CountryPage } = await import('../src/components/country/CountryPage');
    const { FACTS_URL, FACTS_FILE } = await import('../src/catalog/facts');
    check('country:loading', h(CountryPage, { code: 'UA' }), 'en', 300, ['Ukraine in numbers', 'Loading']);
    primeDataset(FACTS_URL, JSON.parse(readFileSync(`public/data/${FACTS_FILE}`, 'utf8')));
    const en = check('country:ua', h(CountryPage, { code: 'UA' }), 'en', 6000, [
      'Ukraine in numbers',
      'in 21 rankings of the gallery',
      'Population, 2025',
      'Economy',
      'Energy',
      '3 rankings',
      '#58',
      'of 218',
      '▲1 since 2024',
      'shared 94–214',
      'same as 120 other countries',
      'Figure for 2022; the ranking is for 2024',
      'Figure for 2021; the ranking is for 2024',
      '#1 = most peaceful',
      '#1 = most (the source lists 79 countries)',
      'Not in the data:',
      'Industrial robots per 10,000 workers (the ranking lists 22 countries)',
      'About Ukraine only',
      'href="#/v/gdp-by-country?page=4"',
      'href="#/v/gdp-by-country?metric=per-capita&amp;page=10"',
      'href="#/v/births-deaths-per-day?sort=ratio"',
      'href="#/v/air-attacks-on-ukraine"',
      '* Internationally recognized borders',
      'aria-label="Open the ranking: GDP"',
    ]);
    const uk = check('country:ua', h(CountryPage, { code: 'UA' }), 'uk', 6000, [
      'Україна в цифрах',
      'Де Україна у 21 рейтингу галереї',
      'Населення, 2025',
      'Економіка',
      'Територія',
      '1 рейтинг',
      '7 рейтингів',
      '№58',
      'з 218',
      '▲1 з 2024',
      'спільне 94–214',
      'як і ще 120 країн',
      'Дані за 2022 рік, рейтинг — за 2024',
      'Немає в даних:',
      '(у рейтингу 22 країни)',
      'Лише про Україну',
      'Відкрити →',
    ]);
    for (const [lang, html] of [['en', en], ['uk', uk]] as const) {
      ok(!/NaN|undefined|\{[a-z]+\}/.test(html), `country:ua [${lang}] has no NaN / undefined / unfilled placeholder`);
      ok((html.match(/class="prof-row"/g) ?? []).length === 21, `country:ua [${lang}] draws 21 rows`);
      ok((html.match(/class="prof-group"/g) ?? []).length === 6, `country:ua [${lang}] has 5 sections + "about Ukraine only"`);
    }
    check('country:pl', h(CountryPage, { code: 'PL' }), 'en', 150, ['Page not found']);
    ok(!ssr(h(CountryPage, { code: 'PL' }), 'en').includes('prof-row'), 'country: no public profile for PL yet');
    loc.hash = '#/c/ua';
    check('App #/c/ua', h(App), 'en', 600, ['href="#/c/ua"', 'aria-current="page"', 'Ukraine in numbers']);
    check('App #/c/ua', h(App), 'uk', 600, ['href="#/c/ua"', 'Україна в цифрах']);
    loc.hash = '#/c/pl';
    check('App #/c/pl', h(App), 'en', 600, ['Page not found']);
    loc.hash = '#/c/ukr';
    check('App #/c/ukr', h(App), 'en', 600, ['Page not found']);
    loc.hash = '';
    check('catalog:ukraine banner', h(CatalogPage, { tab: 'ukraine', params: {} }), 'en', 1500, ['class="country-banner" href="#/c/ua"', 'Where Ukraine stands in every ranking']);
    check('catalog:ukraine banner', h(CatalogPage, { tab: 'ukraine', params: {} }), 'uk', 1500, ['Місце України в кожному рейтингу галереї']);
    ok(!ssr(h(CatalogPage, { tab: 'all', params: {} }), 'en').includes('country-banner'), 'catalog: no banner outside the Ukraine tab');
  }

  ok(ssr(h(AboutPage), 'en') !== ssr(h(AboutPage), 'uk'), 'EN and UK renders differ (language toggle works)');
  // CHANGED (S3-an): every page above rendered without a single request (fetch · sendBeacon · Image).
  ok(network.fetch + network.beacon + network.image === 0, `no request during render (${JSON.stringify(network)})`);

  console.log('— SSR / render smoke —');
  console.log(`  ${CATALOG.length} visualization(s) · ${TAB_IDS.length} tabs · ${hashes.length} hashes · EN + UK`);
  console.log(`  ${checks} checks total`);
  if (failures > 0) {
    console.error(`\n✖ ${failures} smoke failure(s).`);
    process.exit(1);
  }
  console.log('\n✓ All SSR/render smoke checks passed.');
}

main().catch((e) => {
  console.error('smoke crashed:', e);
  process.exit(1);
});
