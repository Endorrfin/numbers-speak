// test-taxes.ts — CHANGED (S3-tx): the taxes entry — four dataset contracts (and their rejections), the derivations
// the five angles draw, the URL state, Ukraine's wage-tax rule, and the shipped files against their raw copies read
// with an independent parser. Run: npm test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { csvParse } from 'd3';
import { DatasetError } from '../src/lib/dataset';
import {
  BUDGET_LINES,
  DATA_FILES,
  FILES,
  GLOBAL_MINIMUM,
  TAX_GROUPS,
  budgetYear,
  fullYears,
  groupShares,
  oecdWedge,
  parseBudget,
  parseCorporate,
  parseRevenue,
  parseWages,
  partialPair,
  rankCorporate,
  rankRevenue,
  rankWages,
  ranked,
  sum,
  toppedUp,
  ukraineWedge,
  validateDataFile,
  wageChanges,
  worldMean,
  zeroRate,
} from '../src/viz/taxes/data';
import type { BudgetLine } from '../src/viz/taxes/data';
import meta from '../src/viz/taxes/meta';
import { parseTaxesState, switchShow, toTaxesParams } from '../src/viz/taxes/state';

let passed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`✖ taxes: ${name}\n`, e);
    process.exit(1);
  }
}
const rejects = (fn: () => unknown, re: RegExp): void => assert.throws(fn, (e: unknown) => e instanceof DatasetError && re.test(e.message));
const J = (f: string): Record<string, unknown> => JSON.parse(readFileSync(`public/data/taxes/${f}`, 'utf8')) as Record<string, unknown>;
const raw = (f: string) => csvParse(readFileSync(`data-raw/taxes/${f}`, 'utf8'));
const close = (a: number, b: number, eps: number, what = ''): void => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} vs ${b}`);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const revenue = parseRevenue(J(FILES.revenue));
const wages = parseWages(J(FILES.wages));
const corporate = parseCorporate(J(FILES.corporate));
const budget = parseBudget(J(FILES.budget));

test('meta.data lists exactly the four files; every file passes validateDataFile', () => {
  assert.deepEqual([...meta.data].sort(), [...DATA_FILES].sort());
  for (const f of DATA_FILES) validateDataFile(f, J(f));
  rejects(() => validateDataFile('nope.json', {}), /no parser/);
});

test('revenue: contract rejections', () => {
  const ok = J(FILES.revenue);
  const bad = (edit: (o: { rows: Array<Record<string, unknown>>; oecd: Record<string, unknown> }) => void): unknown => {
    const o = clone(ok) as { rows: Array<Record<string, unknown>>; oecd: Record<string, unknown> };
    edit(o);
    return o;
  };
  rejects(() => parseRevenue(bad((o) => (o.rows[0]!.code = o.rows[1]!.code))), /duplicate code/);
  rejects(() => parseRevenue(bad((o) => (o.rows[0]!.total = 101))), /between|range|≤|100/);
  rejects(() => parseRevenue(bad((o) => ((o.rows[0]!.groups as number[])[0]! += 1))), /groups add up/);
  rejects(() => parseRevenue(bad((o) => (o.rows[0]!.series = [1]))), /13/);
  rejects(() => parseRevenue(bad((o) => (o.rows[0]!.region = 'mars'))), /region/);
  rejects(() => parseRevenue(bad((o) => ((o.oecd.series as number[])[12] = 1))), /last value/);
});

test('revenue: 142 countries, Denmark first, Somalia last, Ukraine 18th, groups add up, shares sum to 1', () => {
  const r = rankRevenue(revenue);
  assert.equal(r.length, 142);
  assert.equal(revenue.year, 2024);
  assert.equal(r[0]!.code, 'DK');
  assert.equal(r.at(-1)!.code, 'SO');
  const ua = r.find((x) => x.code === 'UA')!;
  assert.equal(ua.rank, 18);
  close(ua.total, 35.93, 0.005, 'UA');
  close(revenue.oecd.total, 33.89, 0.005, 'OECD');
  for (const x of r) {
    close(sum(x.groups), x.total, 0.1, x.code);
    close(sum(groupShares(x)), 1, 1e-9, x.code);
  }
  const low = rankRevenue(revenue, 'lowest');
  assert.equal(low[0]!.code, 'SO');
  assert.equal(low.find((x) => x.code === 'UA')!.rank, 142 - 18 + 1);
  assert.deepEqual(TAX_GROUPS, ['income', 'social', 'property', 'goods', 'other']);
});

test('revenue: shipped file = the raw OECD extract (independent read)', () => {
  const rows = raw('oecd-revenue.csv');
  const val = (iso3: string, year: number, code: string): number | undefined => {
    const d = rows.find((x) => x.iso3 === iso3 && Number(x.year) === year && x.code === code);
    return d ? Number(d.value) : undefined;
  };
  const ua = revenue.rows.find((r) => r.code === 'UA')!;
  close(ua.total, val('UKR', 2024, '_T')!, 0.006, 'UA total');
  close(ua.groups[0]!, val('UKR', 2024, 'T_1000')!, 0.006, 'UA income');
  close(ua.groups[3]!, val('UKR', 2024, 'T_5000')!, 0.006, 'UA goods');
  close(ua.series[0]!, val('UKR', 2012, '_T')!, 0.006, 'UA 2012');
  const dk = revenue.rows.find((r) => r.code === 'DK')!;
  close(dk.total, val('DNK', 2024, '_T')!, 0.006, 'DK');
  close(revenue.oecd.total, val('OECD_REP', 2024, '_T')!, 0.006, 'OECD');
  // Every country with a 2024 total is in the file (Venezuela has none since 2022 and is left out).
  const with2024 = new Set(rows.filter((d) => d.year === '2024' && d.code === '_T' && d.iso3 !== 'OECD_REP').map((d) => d.iso3));
  assert.equal(with2024.size, 142);
  assert.ok(!revenue.rows.some((r) => r.code === 'VE'));
});

test('wages: Belgium first, Colombia last, Ukraine = the Tax Code rule (36.88 %*, 20th of 39), OECD 35.09', () => {
  const r = rankWages(wages);
  assert.equal(r.length, 39);
  assert.equal(r[0]!.code, 'BE');
  close(r[0]!.value, 52.49, 0.01, 'BE');
  assert.equal(r.at(-1)!.code, 'CO');
  assert.equal(r.at(-1)!.value, 0);
  const ua = r.find((x) => x.code === 'UA')!;
  assert.ok(ua.own);
  assert.equal(ua.rank, 20);
  close(ua.value, (23 / 122) * 100 + (22 / 122) * 100, 0.01, 'UA');
  assert.deepEqual(wages.ukraine, { pit: 18, levy: 5, esv: 22 });
  const w = ukraineWedge(wages.ukraine);
  close(w[0]!, 18.852, 0.001);
  assert.equal(w[1], 0);
  close(w[2]!, 18.033, 0.001);
  close(oecdWedge(wages), 35.09, 0.005, 'OECD'); // the sum of the three parts rounded to 0.01 (OECD prints 35.08)
  assert.equal(r.filter((x) => x.own).length, 1);
  // OECD's own statement for 2024 → 2025: up in 24, down in 11, the same in 3.
  assert.deepEqual(wageChanges(wages), { up: 24, down: 11, same: 3, year: 2024 });
});

test('wages: contract rejections and the raw extract', () => {
  const ok = J(FILES.wages) as { rows: Array<Record<string, unknown>>; ukraine: Record<string, unknown> };
  const a = clone(ok);
  (a.rows.find((x) => x.own)!.parts as number[])[0] = 10;
  rejects(() => parseWages(a), /does not follow the stated rule/);
  const b = clone(ok);
  b.rows[0]!.own = true;
  rejects(() => parseWages(b), /not from the OECD/);
  const c = clone(ok);
  c.rows[0]!.parts = [60, 30, 20];
  rejects(() => parseWages(c), /more than 100/);
  const rows = raw('oecd-tax-wedge.csv');
  const tw = (iso3: string, year: number, m: string): number => Number(rows.find((d) => d.iso3 === iso3 && Number(d.year) === year && d.measure === m)!.value);
  const be = wages.rows.find((x) => x.code === 'BE')!;
  close(sum(be.parts), tw('BEL', 2025, 'AV_TW'), 0.02, 'BE total');
  close(be.parts[0]!, tw('BEL', 2025, 'AV_CIT') + tw('BEL', 2025, 'AV_LIT'), 0.006, 'BE income tax');
  close(be.prev!, tw('BEL', 2024, 'AV_TW'), 0.006, 'BE 2024');
  const rule = Object.fromEntries(raw('ukraine-wage.csv').map((d) => [d.param, Number(d.value)]));
  assert.deepEqual({ pit: rule.pit, levy: rule.levy, esv: rule.esv }, wages.ukraine);
});

test('corporate: 226 jurisdictions, Comoros 50 %, 15 with none, 14 topping up to 15 %, Ukraine 18 % 169th, world mean', () => {
  const r = rankCorporate(corporate);
  assert.equal(r.length, 226);
  assert.equal(corporate.year, 2026);
  assert.equal(r[0]!.code, 'KM');
  assert.equal(r[0]!.rate, 50);
  const z = zeroRate(corporate);
  assert.equal(z.length, 15);
  assert.ok(z.every((x) => x.rate === 0));
  const t = toppedUp(corporate);
  assert.equal(t.length, 14);
  assert.ok(t.every((x) => x.min === GLOBAL_MINIMUM && x.rate < GLOBAL_MINIMUM));
  assert.equal(z.filter((x) => x.min > x.rate).map((x) => x.code).join(','), 'BH,BM,BS,GG,IM,JE');
  const ua = r.find((x) => x.code === 'UA')!;
  assert.equal(ua.rate, 18);
  assert.equal(ua.rank, 169);
  close(worldMean(corporate).mean, sum(corporate.rows.map((x) => x.rate)) / 226, 0.001, 'mean');
  assert.equal(worldMean(corporate).count, 226);
  assert.equal(corporate.world[0]!.year, 1980);
  assert.equal(corporate.world[0]!.count, 80);
  close(corporate.world[0]!.mean, 38.59, 0.01, '1980');
  // Ukraine: 30 % at its highest, 18 % since 2014 (Tax Foundation).
  const s = ua.series.map((v, i) => [corporate.from + i, v] as const);
  assert.equal(Math.max(...s.map(([, v]) => v ?? 0)), 30);
  assert.ok(s.filter(([y]) => y >= 2014).every(([, v]) => v === 18));
  // Ties share a rank.
  const tie = r.filter((x) => x.rate === 35);
  assert.ok(tie.length > 1 && tie.every((x) => x.rank === tie[0]!.rank));
});

test('corporate: contract rejections and the raw extract', () => {
  const ok = J(FILES.corporate) as { rows: Array<Record<string, unknown>>; world: Array<Record<string, unknown>> };
  const a = clone(ok);
  a.rows[0]!.min = 12;
  rejects(() => parseCorporate(a), /below the statutory rate|not to 15/);
  const b = clone(ok);
  b.world.pop();
  rejects(() => parseCorporate(b), /ends in/);
  const c = clone(ok);
  c.rows.pop();
  rejects(() => parseCorporate(c), /jurisdictions in/);
  const tf = raw('tf-corporate-rates.csv');
  for (const code of ['UA', 'FR', 'KM', 'IE', 'BM']) {
    const d = tf.find((x) => x.iso2 === code)!;
    const row = corporate.rows.find((x) => x.code === code)!;
    assert.equal(row.rate, Number(d['2026']), code);
    assert.equal(row.min, d.min2026 ? Number(d.min2026) : row.rate, `${code} min`);
    assert.equal(row.series[0], d['2000'] ? Number(d['2000']) : null, `${code} 2000`);
  }
  assert.equal(tf.filter((d) => d['2026']).length, 226);
});

test('budget: periods, identities, the 2025 figures as printed, taxes cover 42 % of spending, defence > taxes', () => {
  const full = fullYears(budget);
  assert.deepEqual(full.map((y) => y.year), [2021, 2022, 2023, 2024, 2025]);
  const y25 = full.at(-1)!;
  assert.equal(y25.lines.tax, 2520.34);
  assert.equal(y25.lines.spending, 5999.47);
  assert.equal(y25.lines.defence, 3069.86);
  close(y25.taxCover, 2520.34 / 5999.47, 1e-9);
  assert.ok(y25.lines.defence > y25.lines.tax);
  close(full[0]!.taxCover, 1453.8 / 1845.37, 1e-9, '2021');
  for (const y of full) {
    close(sum(Object.values(y.taxes)), y.lines.tax, 0.02, `${y.year} taxes`);
    close(sum(Object.values(y.cover)), y.lines.spending, 0.02, `${y.year} cover`);
  }
  const pair = partialPair(budget)!;
  assert.equal(pair.now.year, 2026);
  assert.equal(pair.now.months, 10);
  assert.equal(pair.before.year, 2025);
  assert.equal(pair.now.lines.grants, 1481.32);
  // The newest printing wins: 2024 comes from the December 2025 archive (3,588.59), not December 2024's (3,587.79).
  assert.equal(full.find((y) => y.year === 2024)!.lines.revenue, 3588.59);
  const rows = raw('mof-budget.csv');
  for (const k of BUDGET_LINES) {
    const d = rows.find((x) => x.file === 'dec-2025' && x.year === '2025' && x.key === k)!;
    assert.equal(y25.lines[k as BudgetLine], Number(d.value), k);
  }
});

test('budget: contract rejections; budgetYear splits taxes and cover exactly', () => {
  const ok = J(FILES.budget) as { periods: Array<{ year: number; months: number; lines: Record<string, number> }> };
  const a = clone(ok);
  a.periods[0]!.lines.financing! += 5;
  rejects(() => parseBudget(a), /financing/);
  const b = clone(ok);
  b.periods.push(clone(b.periods[0]!));
  rejects(() => parseBudget(b), /duplicate period/);
  const c = clone(ok);
  c.periods[0]!.lines.defence = c.periods[0]!.lines.spending! + 1;
  rejects(() => parseBudget(c), /larger than its whole/);
  const p = budget.periods[0]!;
  const y = budgetYear(p);
  assert.equal(y.taxes.otherTax, Math.max(0, p.lines.tax - (p.lines.vatImport + p.lines.vatDomestic + p.lines.pit + p.lines.cit + p.lines.excise + p.lines.rent + p.lines.duty + p.lines.local)));
  assert.equal(y.cover.deficit, Math.max(0, p.lines.spending - p.lines.revenue));
});

test('ranked: competition ranks, ties by code', () => {
  const r = ranked(
    [
      { code: 'B', value: 2 },
      { code: 'A', value: 2 },
      { code: 'C', value: 1 },
    ],
    true,
  );
  assert.deepEqual(r.map((x) => [x.code, x.rank]), [
    ['A', 1],
    ['B', 1],
    ['C', 3],
  ]);
});

test('URL state: defaults omitted, unknown values dropped, other angles’ parameters dropped, switch resets', () => {
  assert.deepEqual(toTaxesParams(parseTaxesState({})), {});
  const s = parseTaxesState({ show: 'corporate', order: 'lowest', region: 'europe', page: '3', focus: 'ua,pl', view: 'table', unit: 'share' });
  assert.deepEqual(toTaxesParams(s), { show: 'corporate', order: 'lowest', region: 'europe', page: '3', focus: 'ua,pl', view: 'table' });
  assert.deepEqual(toTaxesParams(parseTaxesState({ show: 'mix', unit: 'share', order: 'lowest', page: '2' })), { show: 'mix', unit: 'share' });
  assert.deepEqual(toTaxesParams(parseTaxesState({ show: 'budget', focus: 'pl', region: 'asia' })), { show: 'budget' });
  assert.deepEqual(toTaxesParams(parseTaxesState({ show: '<x>', order: 'zz', unit: 'q', region: 'mars', page: '-1', view: 'x' })), {});
  assert.deepEqual(toTaxesParams(parseTaxesState({ focus: 'none' })), { focus: 'none' });
  const sw = switchShow(s, 'burden');
  assert.deepEqual(toTaxesParams(sw), { focus: 'ua,pl', view: 'table' });
});

console.log(`✓ taxes: ${passed} tests passed.`);
process.exit(0);
