// wage.tsx — CHANGED (S3-tx): angle C, the tax on an average wage (OECD Taxing Wages 2026, year 2025): income tax,
// employee's and employer's social contributions, % of labour costs, 38 OECD countries + the OECD average + Ukraine
// computed from the Tax Code with OECD's method (marked “*”, the rule and the law quoted on the page).
import { useMemo } from 'react';
import { StackedRows } from '../../charts/StackedRows';
import type { SrRow, SrSpec } from '../../charts/renderStackedRows';
import { REGION_COLOR, TAX_COLOR } from '../../charts/palette';
import { CountryFocus } from '../../components/viz/CountryFocus';
import { useLang } from '../../i18n/lang';
import type { Lang } from '../../i18n/lang';
import { fill, ui } from '../../i18n/ui';
import { countryName, flagUrl } from '../../lib/countries';
import { formatNumber, formatPp, formatRate, formatShare } from '../../lib/format';
import { dataUrl, useDataset } from '../../lib/useDataset';
import { Credit, DataState, Facts, KeyList, Lead } from './common';
import type { AngleProps } from './common';
import { FILES, WEDGE_PARTS, oecdWedge, parseWages, rankWages, sum, wageChanges } from './data';
import type { RankedWage, WagesDataset } from './data';
import { useRanking } from './ranking';
import { PART_TEXT, txt as shared } from './text';

type L = { en: string; uk: string };
type T = (v: L) => string;

const parse = (json: unknown): WagesDataset => parseWages(json, FILES.wages);
const pctOf = (v: number, lang: Lang): string => formatShare(v / 100, lang);
const PART_COLOR = { incomeTax: TAX_COLOR.income, employee: TAX_COLOR.social, employer: TAX_COLOR.employer } as const;
const star = (r: { own: boolean }): string => (r.own ? '*' : '');

const txt = {
  chartLabel: {
    en: 'Stacked bar chart: tax on the average wage in {year}, percent of labour costs, {n} countries and the OECD average, highest first: income tax, employee’s and employer’s social contributions. First: {top}. The table view lists every value.',
    uk: 'Стовпчикова діаграма з накопиченням: податок на середню зарплату у {year} році, відсотків вартості праці, {n} країн і середнє OECD, найвищі спершу: податок на доходи, соцвнески працівника й роботодавця. Перша: {top}. Таблиця містить усі значення.',
  },
  status: { en: '{n} countries · OECD average, {year}: {avg}', uk: '{n} країн · середнє OECD, {year}: {avg}' },
  lead: {
    en: 'Of every 100 an employer spends on a worker on the average wage, taxes and contributions take from {hi} ({hiName}) to {lo} ({loName}).',
    uk: 'З кожних 100, які роботодавець витрачає на працівника із середньою зарплатою, податки й внески забирають від {hi} ({hiName}) до {lo} ({loName}).',
  },
  leadHome: {
    en: '{name}: {v}{star}, rank {rank} of {n} — {diff} against the OECD average ({avg}).',
    uk: '{name}: {v}{star}, місце {rank} з {n} — {diff} до середнього OECD ({avg}).',
  },
  factNoEmployee: {
    en: '{name}: the worker pays no social contributions — the employer pays all of them, {v} of labour costs.',
    uk: '{name}: працівник не сплачує соціальних внесків — їх повністю сплачує роботодавець, {v} вартості праці.',
  },
  factRule: {
    en: 'Ukraine*: personal income tax {pit} + military levy {levy} of the gross wage = {income} of labour costs; the employer adds {esv} on top = {employer}.',
    uk: 'Україна*: ПДФО {pit} + військовий збір {levy} брутто-зарплати = {income} вартості праці; роботодавець доплачує зверху {esv} ЄСВ = {employer}.',
  },
  factChange: {
    en: 'Since {prev} the tax on the average wage rose in {up} OECD countries, fell in {down} and stayed within 0.01 pp in {same}.',
    uk: 'З {prev} року податок на середню зарплату зріс у {up} країнах OECD, знизився в {down} і змінився менш ніж на 0,01 в. п. у {same}.',
  },
  tipTotal: { en: 'Total', uk: 'Усього' },
  tipPrev: { en: 'In {year}', uk: 'У {year} році' },
  tipOwn: { en: '* Computed by this site with OECD’s method', uk: '* Розраховано сайтом за методом OECD' },
  colTotal: { en: 'Total', uk: 'Усього' },
  colPrev: { en: '{year}', uk: '{year}' },
  tableCaption: { en: 'Tax on the average wage, % of labour costs, {year}', uk: 'Податок на середню зарплату, % вартості праці, {year}' },
  ownNote: {
    en: '* Ukraine is not in Taxing Wages; this site applies OECD’s method to the Tax Code: gross wage 100, the employer’s unified social contribution (ESV, 22 %, law No. 2464-VI, art. 8) on top → labour cost 122; personal income tax 18 % (Tax Code, para 167.1) and military levy 5 % (para 16-1 of subsection 10 of section XX, since 1 Dec 2024) of the gross wage. No allowance applies at the average wage, which is far below the ESV ceiling. Not an OECD figure.',
    uk: '* України немає в Taxing Wages; сайт застосовує метод OECD до Податкового кодексу: брутто-зарплата 100, єдиний соціальний внесок роботодавця (ЄСВ, 22 %, Закон № 2464-VI, ст. 8) зверху → вартість праці 122; ПДФО 18 % (ПКУ, п. 167.1) і військовий збір 5 % (п. 16-1 підрозд. 10 розд. XX, з 1 грудня 2024 року) з брутто-зарплати. Пільги на рівні середньої зарплати не діють, а вона значно нижча за максимальну базу ЄСВ. Це не цифра OECD.',
  },
  note: {
    en: 'Tax wedge = income tax + employee’s and employer’s social contributions, as a share of the employer’s labour cost, for a single worker without children on 100 % of the average wage. Cash benefits are not included at this wage.',
    uk: 'Податковий клин = податок на доходи + соцвнески працівника й роботодавця у частці витрат роботодавця на працівника; неодружений, без дітей, 100 % середньої зарплати. Грошові допомоги на цьому рівні зарплати не враховуються.',
  },
} as const;

type Line = { key: string; code?: string; label: string; parts: number[]; prev: number | null; own: boolean; home: boolean };

function toRow(l: Line, year: number, lang: Lang, t: T): SrRow {
  const total = sum(l.parts);
  const lines: { label: string; value: string; color?: string }[] = WEDGE_PARTS.map((p, k) => ({ label: t(PART_TEXT[p]), value: pctOf(l.parts[k]!, lang), color: PART_COLOR[p] }));
  lines.push({ label: t(txt.tipTotal), value: pctOf(total, lang) });
  if (l.prev !== null) lines.push({ label: fill(t(txt.tipPrev), { year: year - 1 }), value: pctOf(l.prev, lang) });
  if (l.own) lines.push({ label: t(txt.tipOwn), value: '' });
  return {
    key: l.key,
    label: l.label,
    segments: WEDGE_PARTS.map((p, k) => ({ key: p, value: l.parts[k]!, color: PART_COLOR[p] })),
    valueLabel: `${pctOf(total, lang)}${star(l)}`,
    emphasis: l.home,
    imageUrl: l.code ? flagUrl(l.code) : undefined,
    tooltip: { title: l.label.replace(/^\d+\s+/, ''), lines },
  };
}

export function WageAngle({ settings, update }: AngleProps) {
  const state = useDataset(dataUrl('taxes', FILES.wages), parse);
  if (state.status !== 'ready') return <DataState status={state.status} retry={state.status === 'error' ? state.retry : undefined} />;
  return <WageView ds={state.data} settings={settings} update={update} />;
}

function WageView({ ds, settings, update }: AngleProps & { ds: WagesDataset }) {
  const { t, lang } = useLang();
  const ranked = useMemo(() => rankWages(ds), [ds]);
  const view = useRanking(ranked, { ...settings, region: 'all', page: 1 }, 0);
  const avg = oecdWedge(ds);

  const lines = useMemo((): Line[] => {
    const out: Line[] = ranked.map((r) => ({
      key: r.code,
      code: r.code,
      label: `${r.rank}  ${countryName(r.code, lang)}${star(r)}`,
      parts: r.parts,
      prev: r.prev,
      own: r.own,
      home: view.hi.has(r.code),
    }));
    out.push({ key: 'oecd', label: t(shared.oecdAverage), parts: ds.oecd.parts, prev: ds.oecd.prev, own: false, home: false });
    return out.sort((a, b) => sum(b.parts) - sum(a.parts) || a.key.localeCompare(b.key));
  }, [ranked, ds.oecd, view.hi, lang, t]);
  const spec = useMemo<SrSpec>(() => ({ rows: lines.map((l) => toRow(l, ds.year, lang, t)) }), [lines, ds.year, lang, t]);

  const hi = ranked[0]!;
  const lo = ranked.at(-1)!;
  const home = view.home;
  let lead = fill(t(txt.lead), {
    hi: formatNumber(Math.round(hi.value * 10) / 10, lang),
    hiName: countryName(hi.code, lang),
    lo: formatNumber(Math.round(lo.value * 10) / 10, lang),
    loName: countryName(lo.code, lang),
  });
  if (home) {
    lead += ` ${fill(t(txt.leadHome), { name: countryName(home.code, lang), v: pctOf(home.value, lang), star: star(home), rank: home.rank, n: ranked.length, diff: formatPp(home.value - avg, lang), avg: pctOf(avg, lang) })}`;
  }

  const facts: string[] = [];
  if (home && home.parts[1] === 0) facts.push(fill(t(txt.factNoEmployee), { name: countryName(home.code, lang), v: pctOf(home.parts[2]!, lang) }));
  const own = ranked.find((r) => r.own);
  if (own) {
    facts.push(
      fill(t(txt.factRule), {
        pit: formatRate(ds.ukraine.pit, lang),
        levy: formatRate(ds.ukraine.levy, lang),
        income: pctOf(own.parts[0]!, lang),
        esv: formatRate(ds.ukraine.esv, lang),
        employer: pctOf(own.parts[2]!, lang),
      }),
    );
  }
  const ch = wageChanges(ds);
  facts.push(fill(t(txt.factChange), { prev: ch.year, up: ch.up, down: ch.down, same: ch.same }));

  return (
    <>
      <Lead text={lead} />
      <CountryFocus
        codes={view.focus}
        all={ranked}
        filtered={ranked}
        region="all"
        size={Math.max(1, ranked.length)}
        rankOf={(r) => r.rank}
        detail={(r) => `${pctOf(r.value, lang)}${star(r)}`}
        onFocus={(f) => update({ focus: f })}
        onJump={() => update({ view: 'chart' })}
      />
      <p className="viz-status" aria-live="polite">
        {fill(t(txt.status), { n: ranked.length, year: ds.year, avg: pctOf(avg, lang) })}
      </p>
      {settings.view === 'chart' ? (
        <>
          <KeyList label={t(ui.legend)} items={WEDGE_PARTS.map((p) => ({ name: t(PART_TEXT[p]), color: PART_COLOR[p] }))} />
          <StackedRows
            spec={spec}
            label={fill(t(txt.chartLabel), { year: ds.year, n: ranked.length, top: `${countryName(hi.code, lang)}, ${pctOf(hi.value, lang)}` })}
          />
        </>
      ) : (
        <WageTable rows={ranked} hi={view.hi} year={ds.year} caption={fill(t(txt.tableCaption), { year: ds.year })} />
      )}
      <Facts items={facts} />
      {own && <p className="chart-note">{t(txt.ownNote)}</p>}
      <p className="chart-note muted">{t(txt.note)}</p>
      <Credit text={fill(t(shared.creditOecd), { dataset: t(shared.wagesDataset), date: '{date}' })} date={ds.retrieved} />
    </>
  );
}

function WageTable({ rows, hi, year, caption }: { rows: readonly RankedWage[]; hi: ReadonlySet<string>; year: number; caption: string }) {
  const { t, lang } = useLang();
  return (
    <div className="table-wrap">
      <table className="data-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="num">
              {t(ui.rank)}
            </th>
            <th scope="col">{t(ui.country)}</th>
            {WEDGE_PARTS.map((p) => (
              <th key={p} scope="col" className="num">
                {t(PART_TEXT[p])}
              </th>
            ))}
            <th scope="col" className="num">
              {t(txt.colTotal)}
            </th>
            <th scope="col" className="num">
              {fill(t(txt.colPrev), { year: year - 1 })}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code} className={hi.has(r.code) ? 'is-home' : undefined}>
              <td className="num">{r.rank}</td>
              <th scope="row">
                <span className="swatch" style={{ background: REGION_COLOR[r.region] }} aria-hidden="true" /> {countryName(r.code, lang)}
                {star(r)}
              </th>
              {r.parts.map((v, k) => (
                <td key={WEDGE_PARTS[k]} className="num">
                  {formatNumber(v, lang)}
                </td>
              ))}
              <td className="num">{formatNumber(Math.round(r.value * 100) / 100, lang)}</td>
              <td className="num">{r.prev === null ? '—' : formatNumber(r.prev, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
