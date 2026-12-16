// data.ts — CHANGED (S3-tx): the taxes entry's dataset contract — four files, one parser each (prep, check:data and the
// browser use the same code), and the pure derivations the five angles draw.
//
//   revenue.json    OECD Global Revenue Statistics: tax revenue in % of GDP, every country, its latest year ≤ 2024, by
//                   group (income & profits · social contributions · property · goods & services · other) + 2012–2024
//   wages.json      OECD Taxing Wages: tax on the average wage, % of labour costs, 2025 (+ 2024 total) — 38 OECD
//                   countries + Ukraine computed from the Tax Code with OECD's method (marked `own`, “*” on the page)
//   corporate.json  Tax Foundation: statutory corporate income tax rates 2026 (+ with the 15 % global minimum), 2000–2026
//                   per jurisdiction, and the unweighted world average with its count of jurisdictions, 1980–2026
//   budget.json     Ministry of Finance of Ukraine: the consolidated budget, full years 2021–2025 + January–October 2025
//                   and 2026, UAH bn — revenue by tax, non-tax revenue, grants, spending by function, financing
import { ISO2 } from '../../lib/countries';
import { REGIONS } from '../../lib/regions';
import type { Region } from '../../lib/regions';
import { array, fail, finite, record, string, oneOf } from '../../lib/dataset';

export const FILES = {
  revenue: 'revenue.json',
  wages: 'wages.json',
  corporate: 'corporate.json',
  budget: 'budget.json',
} as const;
export const DATA_FILES: readonly string[] = Object.values(FILES);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const nullable = <T>(v: unknown, read: (v: unknown) => T): T | null => (v === null ? null : read(v));
export const sum = (values: readonly number[]): number => values.reduce((s, v) => s + v, 0);

function code(raw: unknown, at: string, seen: Set<string>): string {
  const c = string(raw, at, ISO2);
  if (seen.has(c)) fail(at, `duplicate code ${c}`);
  seen.add(c);
  return c;
}

function fixed(raw: unknown, at: string, n: number, read: (v: unknown, at: string) => number): number[] {
  const a = array(raw, at, n);
  if (a.length !== n) fail(at, `${a.length} values, expected ${n}`);
  return a.map((v, i) => read(v, `${at}[${i}]`));
}

function nullableSeries(raw: unknown, at: string, n: number, read: (v: unknown, at: string) => number): (number | null)[] {
  const a = array(raw, at, n);
  if (a.length !== n) fail(at, `${a.length} values, expected ${n}`);
  return a.map((v, i) => (v === null ? null : read(v, `${at}[${i}]`)));
}

/** Competition ranks over `value`: equal values share the rank of the first of them. Ties are ordered by code. */
export function ranked<T extends { value: number; code: string }>(rows: readonly T[], desc: boolean): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => (desc ? b.value - a.value : a.value - b.value) || a.code.localeCompare(b.code));
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || r.value !== sorted[i - 1]!.value) rank = i + 1;
    return { ...r, rank };
  });
}

export const ORDERS = ['highest', 'lowest'] as const;
export type Order = (typeof ORDERS)[number];

// ── 1. Revenue (OECD Global Revenue Statistics) ────────────────────────────────────────────────────

/** Five groups drawn on the page; `other` = total − the four named ones (payroll taxes, OECD group 6000, unallocated). */
export const TAX_GROUPS = ['income', 'social', 'property', 'goods', 'other'] as const;
export type TaxGroup = (typeof TAX_GROUPS)[number];

const pct = (v: unknown, at: string): number => finite(v, at, 0, 100);

export type RevenueRow = {
  code: string;
  region: Region;
  /** The row's year: the ranking year, or an earlier one (≥ year − 2) when the OECD has nothing newer (“*”). */
  year: number;
  /** Tax revenue, % of GDP. */
  total: number;
  /** % of GDP by group, TAX_GROUPS order; they add up to `total`. */
  groups: number[];
  /** Total, % of GDP, from `from` to the ranking year (null = no figure). */
  series: (number | null)[];
};

export type RevenueAverage = { total: number; groups: number[]; series: number[] };

export type RevenueDataset = {
  retrieved: string;
  /** Ranking year (the latest the OECD publishes for most countries). */
  year: number;
  /** First year of `series`. */
  from: number;
  /** Unweighted average of the OECD members (OECD's own OECD_REP figure). */
  oecd: RevenueAverage;
  rows: RevenueRow[];
};

function groups(raw: unknown, at: string, total: number): number[] {
  const g = fixed(raw, at, TAX_GROUPS.length, (v, a) => finite(v, a, -0.05, 100));
  if (Math.abs(sum(g) - total) > 0.1) fail(at, `groups add up to ${sum(g)}, total is ${total}`);
  return g.map((v) => Math.max(0, v));
}

export function parseRevenue(json: unknown, where: string = FILES.revenue): RevenueDataset {
  const o = record(json, where);
  const retrieved = string(o.retrieved, `${where}.retrieved`, DATE);
  const year = finite(o.year, `${where}.year`, 2020, 2100);
  const from = finite(o.from, `${where}.from`, 1965, year);
  const n = year - from + 1;
  const oa = record(o.oecd, `${where}.oecd`);
  const oTotal = pct(oa.total, `${where}.oecd.total`);
  const oecd: RevenueAverage = {
    total: oTotal,
    groups: groups(oa.groups, `${where}.oecd.groups`, oTotal),
    series: fixed(oa.series, `${where}.oecd.series`, n, pct),
  };
  if (Math.abs(oecd.series[n - 1]! - oTotal) > 0.01) fail(`${where}.oecd.series`, 'last value is not the total');
  const seen = new Set<string>();
  const rows = array(o.rows, `${where}.rows`, 1).map((raw, i): RevenueRow => {
    const at = `${where}.rows[${i}]`;
    const r = record(raw, at);
    const total = pct(r.total, `${at}.total`);
    const row: RevenueRow = {
      code: code(r.code, `${at}.code`, seen),
      region: oneOf(r.region, REGIONS, `${at}.region`),
      year: finite(r.year, `${at}.year`, year - 2, year),
      total,
      groups: groups(r.groups, `${at}.groups`, total),
      series: nullableSeries(r.series, `${at}.series`, n, pct),
    };
    const own = row.series[row.year - from];
    if (own === null || own === undefined || Math.abs(own - total) > 0.01) fail(`${at}.series`, `no value for its own year ${row.year}`);
    return row;
  });
  return { retrieved, year, from, oecd, rows };
}

export type RankedRevenue = RevenueRow & { rank: number; value: number; dated: boolean };

/** Angle A: tax revenue in % of GDP, highest (default) or lowest first. */
export function rankRevenue(ds: RevenueDataset, order: Order = 'highest'): RankedRevenue[] {
  return ranked(
    ds.rows.map((r) => ({ ...r, value: r.total, dated: r.year !== ds.year })),
    order === 'highest',
  );
}

/** Years of `series`. */
export const seriesYears = (ds: { from: number; year: number }): number[] => Array.from({ length: ds.year - ds.from + 1 }, (_, i) => ds.from + i);

/** Share of each group in the groups' sum, 0–1 (TAX_GROUPS order); the sum, not the total, so shares add up to 1 when
 *  the OECD's groups and total differ by rounding (New Zealand: 0.03 pp). */
export function groupShares(r: { groups: readonly number[] }): number[] {
  const all = sum(r.groups);
  return r.groups.map((g) => (all > 0 ? g / all : 0));
}

// ── 2. Tax on wages (OECD Taxing Wages + Ukraine computed) ─────────────────────────────────────────

export const WEDGE_PARTS = ['incomeTax', 'employee', 'employer'] as const;
export type WedgePart = (typeof WEDGE_PARTS)[number];

export type WageRow = {
  code: string;
  region: Region;
  /** % of labour costs, WEDGE_PARTS order: income tax (central + local), employee and employer social contributions. */
  parts: number[];
  /** The total of the previous year, % of labour costs (null = none). */
  prev: number | null;
  /** Not an OECD figure: computed by this site from the country's tax law with OECD's method (Ukraine). */
  own: boolean;
};

export type UkraineWageRule = {
  /** Personal income tax and military levy, % of the gross wage; employer's unified social contribution, % on top. */
  pit: number;
  levy: number;
  esv: number;
};

export type WagesDataset = {
  retrieved: string;
  year: number;
  /** OECD average (OECD_REP), parts and the previous year's total. */
  oecd: { parts: number[]; prev: number };
  ukraine: UkraineWageRule;
  rows: WageRow[];
};

export function parseWages(json: unknown, where: string = FILES.wages): WagesDataset {
  const o = record(json, where);
  const retrieved = string(o.retrieved, `${where}.retrieved`, DATE);
  const year = finite(o.year, `${where}.year`, 2020, 2100);
  const oa = record(o.oecd, `${where}.oecd`);
  const oecd = { parts: fixed(oa.parts, `${where}.oecd.parts`, WEDGE_PARTS.length, pct), prev: pct(oa.prev, `${where}.oecd.prev`) };
  const u = record(o.ukraine, `${where}.ukraine`);
  const ukraine = { pit: pct(u.pit, `${where}.ukraine.pit`), levy: pct(u.levy, `${where}.ukraine.levy`), esv: pct(u.esv, `${where}.ukraine.esv`) };
  const seen = new Set<string>();
  const rows = array(o.rows, `${where}.rows`, 1).map((raw, i): WageRow => {
    const at = `${where}.rows[${i}]`;
    const r = record(raw, at);
    const row: WageRow = {
      code: code(r.code, `${at}.code`, seen),
      region: oneOf(r.region, REGIONS, `${at}.region`),
      parts: fixed(r.parts, `${at}.parts`, WEDGE_PARTS.length, pct),
      prev: nullable(r.prev, (v) => pct(v, `${at}.prev`)),
      own: r.own === true,
    };
    if (sum(row.parts) > 100) fail(`${at}.parts`, 'more than 100 % of labour costs');
    return row;
  });
  const own = rows.filter((r) => r.own);
  if (own.length > 1) fail(`${where}.rows`, `${own.length} rows not from the OECD`);
  for (const r of own) {
    const w = ukraineWedge(ukraine);
    if (WEDGE_PARTS.some((_, k) => Math.abs(w[k]! - r.parts[k]!) > 0.01)) fail(`${where}.rows`, `${r.code} does not follow the stated rule`);
  }
  return { retrieved, year, oecd, ukraine, rows };
}

/** OECD's method on Ukraine's rates: gross wage 100, employer's contribution on top → labour cost 100 + esv. */
export function ukraineWedge(rule: UkraineWageRule): number[] {
  const cost = 100 + rule.esv;
  return [((rule.pit + rule.levy) / cost) * 100, 0, (rule.esv / cost) * 100];
}

export type RankedWage = WageRow & { rank: number; value: number };

/** Angle C: tax on the average wage, highest first. */
export const rankWages = (ds: WagesDataset): RankedWage[] => ranked(ds.rows.map((r) => ({ ...r, value: sum(r.parts) })), true);
export const oecdWedge = (ds: WagesDataset): number => sum(ds.oecd.parts);

/** Change against the previous year in the OECD rows: up / down by more than 0.01 pp (OECD's rounding), else the same. */
export function wageChanges(ds: WagesDataset): { up: number; down: number; same: number; year: number } {
  let up = 0;
  let down = 0;
  let same = 0;
  for (const r of ds.rows) {
    if (r.own || r.prev === null) continue;
    const d = sum(r.parts) - r.prev;
    if (d > 0.01) up++;
    else if (d < -0.01) down++;
    else same++;
  }
  return { up, down, same, year: ds.year - 1 };
}

// ── 3. Corporate tax (Tax Foundation) ──────────────────────────────────────────────────────────────

export type CorporateRow = {
  code: string;
  region: Region;
  /** Statutory rate in the ranking year, %. */
  rate: number;
  /** The rate once a qualified domestic minimum top-up tax (Pillar Two) applies, % (= rate when none). */
  min: number;
  /** Rates from `from` to the ranking year (null = no figure). */
  series: (number | null)[];
};

export type WorldRate = { year: number; mean: number; count: number };

export type CorporateDataset = {
  retrieved: string;
  year: number;
  from: number;
  /** Unweighted average of every jurisdiction with a rate in that year, 1980 → year (the set grows). */
  world: WorldRate[];
  rows: CorporateRow[];
};

/** The global minimum effective tax rate (OECD Pillar Two), %. */
export const GLOBAL_MINIMUM = 15;

export function parseCorporate(json: unknown, where: string = FILES.corporate): CorporateDataset {
  const o = record(json, where);
  const retrieved = string(o.retrieved, `${where}.retrieved`, DATE);
  const year = finite(o.year, `${where}.year`, 2020, 2100);
  const from = finite(o.from, `${where}.from`, 1980, year);
  const n = year - from + 1;
  const world = array(o.world, `${where}.world`, 1).map((raw, i): WorldRate => {
    const at = `${where}.world[${i}]`;
    const w = record(raw, at);
    return { year: finite(w.year, `${at}.year`, 1900, year), mean: pct(w.mean, `${at}.mean`), count: finite(w.count, `${at}.count`, 1, 400) };
  });
  world.forEach((w, i) => {
    if (i > 0 && w.year !== world[i - 1]!.year + 1) fail(`${where}.world[${i}]`, 'years are not consecutive');
  });
  if (world.at(-1)!.year !== year) fail(`${where}.world`, `ends in ${world.at(-1)!.year}, expected ${year}`);
  const seen = new Set<string>();
  const rows = array(o.rows, `${where}.rows`, 1).map((raw, i): CorporateRow => {
    const at = `${where}.rows[${i}]`;
    const r = record(raw, at);
    const row: CorporateRow = {
      code: code(r.code, `${at}.code`, seen),
      region: oneOf(r.region, REGIONS, `${at}.region`),
      rate: pct(r.rate, `${at}.rate`),
      min: pct(r.min, `${at}.min`),
      series: nullableSeries(r.series, `${at}.series`, n, pct),
    };
    if (row.min < row.rate) fail(`${at}.min`, 'below the statutory rate');
    if (row.min > row.rate && row.min !== GLOBAL_MINIMUM) fail(`${at}.min`, `a top-up to ${row.min}, not to ${GLOBAL_MINIMUM}`);
    if (row.series[n - 1] !== row.rate) fail(`${at}.series`, 'last value is not the rate');
    return row;
  });
  const last = world.at(-1)!;
  if (last.count !== rows.length) fail(`${where}.world`, `${last.count} jurisdictions in ${year}, ${rows.length} rows`);
  if (Math.abs(last.mean - sum(rows.map((r) => r.rate)) / rows.length) > 0.01) fail(`${where}.world`, `the ${year} average is not the rows' average`);
  return { retrieved, year, from, world, rows };
}

export type RankedCorporate = CorporateRow & { rank: number; value: number; toppedUp: boolean };

/** Angle D: statutory rate, highest (default) or lowest first. */
export function rankCorporate(ds: CorporateDataset, order: Order = 'highest'): RankedCorporate[] {
  return ranked(
    ds.rows.map((r) => ({ ...r, value: r.rate, toppedUp: r.min > r.rate })),
    order === 'highest',
  );
}

export const worldMean = (ds: CorporateDataset): WorldRate => ds.world.at(-1)!;
export const zeroRate = (ds: CorporateDataset): CorporateRow[] => ds.rows.filter((r) => r.rate === 0).sort((a, b) => a.code.localeCompare(b.code));
/** Jurisdictions whose rate is below the minimum and that already top it up to 15 % (QDMTT), lowest rate first. */
export const toppedUp = (ds: CorporateDataset): CorporateRow[] =>
  ds.rows.filter((r) => r.min > r.rate).sort((a, b) => a.rate - b.rate || a.code.localeCompare(b.code));

// ── 4. Ukraine's consolidated budget (Ministry of Finance) ─────────────────────────────────────────

/** Lines of the consolidated budget table, UAH bn. `vatDomestic` is net of VAT refunds; `vatImport` is VAT on imports. */
export const BUDGET_LINES = [
  'revenue',
  'tax',
  'pit',
  'cit',
  'rent',
  'excise',
  'vat',
  'vatDomestic',
  'vatImport',
  'duty',
  'local',
  'nontax',
  'grants',
  'spending',
  'debt',
  'defence',
  'order',
  'health',
  'education',
  'social',
  'lending',
  'financing',
  'borrowing',
] as const;
export type BudgetLine = (typeof BUDGET_LINES)[number];

export type BudgetPeriod = {
  year: number;
  /** Months covered from January: 12 = the full year. */
  months: number;
  lines: Record<BudgetLine, number>;
};

export type BudgetDataset = { retrieved: string; periods: BudgetPeriod[] };

const SIGNED: ReadonlySet<BudgetLine> = new Set(['vatDomestic', 'lending', 'financing']);

export function parseBudget(json: unknown, where: string = FILES.budget): BudgetDataset {
  const o = record(json, where);
  const retrieved = string(o.retrieved, `${where}.retrieved`, DATE);
  const seen = new Set<string>();
  const periods = array(o.periods, `${where}.periods`, 1).map((raw, i): BudgetPeriod => {
    const at = `${where}.periods[${i}]`;
    const p = record(raw, at);
    const year = finite(p.year, `${at}.year`, 2000, 2100);
    const months = finite(p.months, `${at}.months`, 1, 12);
    if (!Number.isInteger(months)) fail(`${at}.months`, 'not a whole number');
    const key = `${year}-${months}`;
    if (seen.has(key)) fail(at, `duplicate period ${key}`);
    seen.add(key);
    const l = record(p.lines, `${at}.lines`);
    const lines = Object.fromEntries(
      BUDGET_LINES.map((k) => [k, finite(l[k], `${at}.lines.${k}`, SIGNED.has(k) ? -100_000 : 0, 100_000)]),
    ) as Record<BudgetLine, number>;
    // The table's own identity: spending + lending − revenue = financing (the deficit and how it was covered).
    if (Math.abs(lines.spending + lines.lending - lines.revenue - lines.financing) > 0.5) fail(at, 'spending + lending − revenue ≠ financing');
    if (lines.tax > lines.revenue || lines.defence > lines.spending) fail(at, 'a part is larger than its whole');
    return { year, months, lines };
  });
  periods.sort((a, b) => a.year - b.year || a.months - b.months);
  return { retrieved, periods };
}

/** Taxes drawn on angle E, in order; `otherTax` = tax − the seven named ones. */
export const BUDGET_TAXES = ['vatImport', 'vatDomestic', 'pit', 'cit', 'excise', 'rent', 'duty', 'local', 'otherTax'] as const;
export type BudgetTax = (typeof BUDGET_TAXES)[number];
/** What covers spending: taxes, non-tax revenue (+ the small rest of revenue), grants, and the deficit. */
export const COVER_PARTS = ['tax', 'nontax', 'grants', 'deficit'] as const;
export type CoverPart = (typeof COVER_PARTS)[number];

export type BudgetYear = BudgetPeriod & {
  taxes: Record<BudgetTax, number>;
  cover: Record<CoverPart, number>;
  /** Taxes ÷ spending, 0–1. */
  taxCover: number;
};

export function budgetYear(p: BudgetPeriod): BudgetYear {
  const l = p.lines;
  const named = l.vatImport + l.vatDomestic + l.pit + l.cit + l.excise + l.rent + l.duty + l.local;
  const taxes: Record<BudgetTax, number> = {
    vatImport: l.vatImport,
    vatDomestic: Math.max(0, l.vatDomestic),
    pit: l.pit,
    cit: l.cit,
    excise: l.excise,
    rent: l.rent,
    duty: l.duty,
    local: l.local,
    otherTax: Math.max(0, l.tax - named),
  };
  const deficit = Math.max(0, l.spending - l.revenue);
  return {
    ...p,
    taxes,
    cover: { tax: l.tax, nontax: Math.max(0, l.revenue - l.tax - l.grants), grants: l.grants, deficit },
    taxCover: l.tax / l.spending,
  };
}

/** Full years, oldest first. */
export const fullYears = (ds: BudgetDataset): BudgetYear[] => ds.periods.filter((p) => p.months === 12).map(budgetYear);
/** The latest partial year and the same months a year earlier (null when the data end with a full year). */
export function partialPair(ds: BudgetDataset): { now: BudgetYear; before: BudgetYear } | null {
  const last = ds.periods.filter((p) => p.months < 12).sort((a, b) => b.year - a.year)[0];
  if (!last) return null;
  const before = ds.periods.find((p) => p.year === last.year - 1 && p.months === last.months);
  return before ? { now: budgetYear(last), before: budgetYear(before) } : null;
}

// ── check:data ────────────────────────────────────────────────────────────────────────────────────

/** Validates one shipped file with the parser the page uses (scripts/check-data.ts). */
export function validateDataFile(file: string, json: unknown): void {
  if (file === FILES.revenue) parseRevenue(json, file);
  else if (file === FILES.wages) parseWages(json, file);
  else if (file === FILES.corporate) parseCorporate(json, file);
  else if (file === FILES.budget) parseBudget(json, file);
  else fail(file, `no parser for this file (expected one of ${DATA_FILES.join(', ')})`);
}
