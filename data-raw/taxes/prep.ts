/*
 * prep.ts — CHANGED (S3-tx): data-raw/taxes/*.csv → public/data/taxes/*.json. Run: `npm run prep -- taxes`.
 *
 * Inputs (sources, licences and sha256 in README.md):
 *   oecd-revenue.csv        extract-oecd.py ← OECD Global Revenue Statistics (CC BY 4.0): tax revenue, % of GDP, 2012–2024
 *   oecd-tax-wedge.csv      extract-oecd.py ← OECD Taxing Wages (CC BY 4.0): tax on the average wage, 2024–2025
 *   tf-corporate-rates.csv  extract-tf.py ← Tax Foundation, Corporate Tax Rates around the World 2026 (no licence; quoted)
 *   mof-budget.csv          extract-mof.py ← Ministry of Finance of Ukraine on data.gov.ua (CC BY): consolidated budget
 *   ukraine-wage.csv        the three rates of the Tax Code / ESV law that give Ukraine's tax on wages (typed, cited)
 *
 * Codes: ISO3 → ISO2 through the Tax Foundation file (it lists both for every ISO jurisdiction); regions: UN M49.
 * Checks that abort the prep: an unknown code or region; a revenue group total that is off the OECD total by more than
 * 0.1 pp; a wedge whose parts do not add up; the world average of corporate rates not equal to the rows' average; a
 * budget period whose two printings (this year's and next year's archive) differ by more than 1 % on revenue, taxes,
 * spending or defence; a budget identity that does not hold (parseBudget).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvParse } from 'd3';
import { M49_REGION } from '../_shared/m49';
import type { Region } from '../../src/lib/regions';
import {
  BUDGET_LINES,
  FILES,
  parseBudget,
  parseCorporate,
  parseRevenue,
  parseWages,
  ukraineWedge,
} from '../../src/viz/taxes/data';
import type { BudgetLine, BudgetPeriod, CorporateRow, RevenueRow, WageRow, WorldRate } from '../../src/viz/taxes/data';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '../..');
const OUT_DIR = join(ROOT, 'public/data/taxes');
const problems: string[] = [];
const read = (f: string) => csvParse(readFileSync(join(here, f), 'utf8'));

/** Date the four sources were downloaded (README.md). */
const RETRIEVED = '2026-12-16';
const REVENUE_YEAR = 2024;
const REVENUE_FROM = 2012;
const WAGE_YEAR = 2025;
const CORPORATE_YEAR = 2026;
const CORPORATE_FROM = 2000;
const OECD = 'OECD_REP';

const r2 = (v: number): number => Math.round(v * 100) / 100;

// ── Codes ────────────────────────────────────────────────────────────────────────────────────────
const tf = read('tf-corporate-rates.csv');
const ISO2_OF = new Map<string, string>(tf.map((d) => [d.iso3!, d.iso2!]));

function iso2(iso3: string, at: string): string | null {
  const c = ISO2_OF.get(iso3);
  if (!c) problems.push(`${at}: no ISO2 for ${iso3}`);
  return c ?? null;
}
function regionOf(code: string, at: string): Region {
  const region = M49_REGION.get(code);
  if (!region) problems.push(`${at}: ${code} has no M49 region`);
  return region ?? 'europe';
}

// ── 1. Revenue ───────────────────────────────────────────────────────────────────────────────────
const GROUP_CODE = ['T_1000', 'T_2000', 'T_4000', 'T_5000'] as const; // income, social, property, goods; other = rest
const rev = new Map<string, Map<number, Map<string, number>>>();
for (const d of read('oecd-revenue.csv')) {
  const area = rev.get(d.iso3!) ?? new Map<number, Map<string, number>>();
  const year = area.get(Number(d.year)) ?? new Map<string, number>();
  year.set(d.code!, Number(d.value));
  area.set(Number(d.year), year);
  rev.set(d.iso3!, area);
}
const yearsN = REVENUE_YEAR - REVENUE_FROM + 1;

function groupsOf(at: string, y: Map<string, number>): { total: number; groups: number[] } {
  const total = r2(y.get('_T')!);
  const named = GROUP_CODE.map((c) => r2(y.get(c) ?? 0));
  const other = r2(total - named.reduce((s, v) => s + v, 0));
  if (other < -0.1) problems.push(`${at}: named groups exceed the total by ${-other}`);
  return { total, groups: [...named, Math.max(0, other)] };
}
const seriesOf = (area: Map<number, Map<string, number>>): (number | null)[] =>
  Array.from({ length: yearsN }, (_, i) => {
    const v = area.get(REVENUE_FROM + i)?.get('_T');
    return v === undefined ? null : r2(v);
  });

const revRows: RevenueRow[] = [];
const dropped: string[] = [];
for (const [iso3, area] of [...rev].sort(([a], [b]) => a.localeCompare(b))) {
  if (iso3 === OECD) continue;
  const code = iso2(iso3, `oecd-revenue ${iso3}`);
  if (!code) continue;
  const year = [REVENUE_YEAR, REVENUE_YEAR - 1, REVENUE_YEAR - 2].find((y) => area.get(y)?.has('_T'));
  if (year === undefined) {
    dropped.push(iso3);
    continue;
  }
  const { total, groups } = groupsOf(`oecd-revenue ${iso3} ${year}`, area.get(year)!);
  const series = seriesOf(area);
  series[year - REVENUE_FROM] = total;
  revRows.push({ code, region: regionOf(code, `oecd-revenue ${iso3}`), year, total, groups, series });
}
const oecdArea = rev.get(OECD)!;
const oecdG = groupsOf('oecd-revenue OECD', oecdArea.get(REVENUE_YEAR)!);
const oecdSeries = seriesOf(oecdArea);
if (oecdSeries.some((v) => v === null)) problems.push('oecd-revenue: OECD average has a missing year');
const revenue = parseRevenue({
  retrieved: RETRIEVED,
  year: REVENUE_YEAR,
  from: REVENUE_FROM,
  oecd: { ...oecdG, series: oecdSeries },
  rows: revRows,
});

// ── 2. Tax on wages ──────────────────────────────────────────────────────────────────────────────
const wedge = new Map<string, Map<number, Record<string, number>>>();
for (const d of read('oecd-tax-wedge.csv')) {
  const area = wedge.get(d.iso3!) ?? new Map<number, Record<string, number>>();
  const y = area.get(Number(d.year)) ?? {};
  y[d.measure!] = Number(d.value);
  area.set(Number(d.year), y);
  wedge.set(d.iso3!, area);
}
const partsOf = (m: Record<string, number>): number[] => [r2((m.AV_CIT ?? 0) + (m.AV_LIT ?? 0)), r2(m.EESSC ?? 0), r2(m.ERSSC_PT ?? 0)];
const wageRows: WageRow[] = [];
for (const [iso3, area] of [...wedge].sort(([a], [b]) => a.localeCompare(b))) {
  if (iso3 === OECD) continue;
  const now = area.get(WAGE_YEAR);
  const code = iso2(iso3, `oecd-tax-wedge ${iso3}`);
  if (!now || !code) continue;
  const prev = area.get(WAGE_YEAR - 1)?.AV_TW;
  wageRows.push({ code, region: regionOf(code, `oecd-tax-wedge ${iso3}`), parts: partsOf(now), prev: prev === undefined ? null : r2(prev), own: false });
}
const rule = Object.fromEntries(read('ukraine-wage.csv').map((d) => [d.param!, Number(d.value)]));
if (rule.year !== WAGE_YEAR) problems.push(`ukraine-wage.csv: year ${rule.year}, expected ${WAGE_YEAR}`);
const ukraine = { pit: rule.pit!, levy: rule.levy!, esv: rule.esv! };
if (wageRows.some((r) => r.code === 'UA')) problems.push('oecd-tax-wedge: the OECD now publishes Ukraine — use its figure');
wageRows.push({ code: 'UA', region: 'europe', parts: ukraineWedge(ukraine).map(r2), prev: null, own: true });
const oecdW = wedge.get(OECD)!;
const wages = parseWages({
  retrieved: RETRIEVED,
  year: WAGE_YEAR,
  oecd: { parts: partsOf(oecdW.get(WAGE_YEAR)!), prev: r2(oecdW.get(WAGE_YEAR - 1)!.AV_TW!) },
  ukraine,
  rows: wageRows,
});

// ── 3. Corporate tax ─────────────────────────────────────────────────────────────────────────────
const rate = (d: Record<string, string | undefined>, y: number): number | null => (d[String(y)] ? Number(d[String(y)]) : null);
const corpRows: CorporateRow[] = [];
for (const d of tf) {
  const r = rate(d, CORPORATE_YEAR);
  if (r === null) continue;
  const code = d.iso2!;
  const min = d.min2026 ? Number(d.min2026) : r;
  corpRows.push({
    code,
    region: regionOf(code, `tf ${code}`),
    rate: r,
    min,
    series: Array.from({ length: CORPORATE_YEAR - CORPORATE_FROM + 1 }, (_, i) => rate(d, CORPORATE_FROM + i)),
  });
}
const world: WorldRate[] = [];
for (let y = 1980; y <= CORPORATE_YEAR; y++) {
  const rs = tf.map((d) => rate(d, y)).filter((v): v is number => v !== null);
  world.push({ year: y, mean: Math.round((rs.reduce((s, v) => s + v, 0) / rs.length) * 1e4) / 1e4, count: rs.length });
}
corpRows.sort((a, b) => a.code.localeCompare(b.code));
const corporate = parseCorporate({ retrieved: RETRIEVED, year: CORPORATE_YEAR, from: CORPORATE_FROM, world, rows: corpRows });

// ── 4. Budget ────────────────────────────────────────────────────────────────────────────────────
const FILE_ORDER = ['dec-2022', 'dec-2023', 'dec-2024', 'dec-2025', 'oct-2026'];
const printings = new Map<string, Map<string, Partial<Record<BudgetLine, number>>>>(); // "year-months" → file → lines
for (const d of read('mof-budget.csv')) {
  const key = `${d.year}-${d.months}`;
  const files = printings.get(key) ?? new Map<string, Partial<Record<BudgetLine, number>>>();
  const lines = files.get(d.file!) ?? {};
  lines[d.key as BudgetLine] = Number(d.value);
  files.set(d.file!, lines);
  printings.set(key, files);
}
const periods: BudgetPeriod[] = [];
for (const [key, files] of printings) {
  const [year, months] = key.split('-').map(Number) as [number, number];
  const order = [...files.keys()].sort((a, b) => FILE_ORDER.indexOf(a) - FILE_ORDER.indexOf(b));
  const newest = files.get(order.at(-1)!)!;
  for (const f of order.slice(0, -1)) {
    for (const k of ['revenue', 'tax', 'spending', 'defence'] as const) {
      const a = files.get(f)![k]!;
      const b = newest[k]!;
      if (Math.abs(a - b) > Math.max(a, b) * 0.01) problems.push(`mof-budget ${key} ${k}: ${f} ${a} vs ${order.at(-1)} ${b}`);
    }
  }
  const lines = Object.fromEntries(BUDGET_LINES.map((k) => [k, newest[k]])) as Record<BudgetLine, number>;
  if (BUDGET_LINES.some((k) => lines[k] === undefined)) problems.push(`mof-budget ${key}: a line is missing`);
  periods.push({ year, months, lines });
}
periods.sort((a, b) => a.year - b.year || a.months - b.months);
const budget = parseBudget({ retrieved: RETRIEVED, periods });

// ── Write ────────────────────────────────────────────────────────────────────────────────────────
if (problems.length) {
  console.error(`✖ taxes prep: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
mkdirSync(OUT_DIR, { recursive: true });
const write = (file: string, data: unknown): void => writeFileSync(join(OUT_DIR, file), `${JSON.stringify(data)}\n`);
write(FILES.revenue, revenue);
write(FILES.wages, wages);
write(FILES.corporate, corporate);
write(FILES.budget, budget);
const dated = revenue.rows.filter((r) => r.year !== revenue.year).map((r) => `${r.code} ${r.year}`);
console.log(`✓ taxes: revenue ${revenue.rows.length} countries (${dated.length} from an earlier year: ${dated.join(', ')}; no year since ${REVENUE_YEAR - 2}: ${dropped.join(', ') || '—'})`);
console.log(`  wages ${wages.rows.length} (incl. Ukraine computed) · corporate ${corporate.rows.length} jurisdictions · budget ${budget.periods.length} periods`);
