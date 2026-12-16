// burden.tsx — CHANGED (S3-tx): angle A, tax revenue in % of GDP (OECD Global Revenue Statistics, 2024), 142 countries.
// RankedBar with the OECD average as a dashed line, region filter, Pager, countries in focus (Ukraine by default), a
// headline + three facts computed from the data, and the focused countries' totals since 2012 against the OECD average.
import { useCallback, useMemo } from 'react';
import { RankedBar } from '../../charts/RankedBar';
import type { RankedBarRow } from '../../charts/renderRankedBar';
import { REGION_COLOR } from '../../charts/palette';
import { YearChart } from '../../charts/YearChart';
import type { YearChartSpec } from '../../charts/renderYearChart';
import { focusText } from '../../components/viz/focusText';
import { useLang } from '../../i18n/lang';
import type { Lang } from '../../i18n/lang';
import { fill, ui } from '../../i18n/ui';
import { countryName, flagUrl } from '../../lib/countries';
import { formatNumber, formatPercentTick, formatShare } from '../../lib/format';
import { REGION_LABELS } from '../../lib/regions';
import { dataUrl, useDataset } from '../../lib/useDataset';
import { Credit, DataState, Facts, KeyList, Lead, RankingFrame } from './common';
import type { AngleProps } from './common';
import { FILES, TAX_GROUPS, parseCorporate, parseRevenue, rankRevenue, seriesYears, worldMean } from './data';
import type { CorporateDataset, RankedRevenue, RevenueDataset } from './data';
import { useRanking } from './ranking';
import { GROUP_TEXT, txt as shared } from './text';

type L = { en: string; uk: string };
type T = (v: L) => string;

const parse = (json: unknown): RevenueDataset => parseRevenue(json, FILES.revenue);
const parseCorp = (json: unknown): CorporateDataset => parseCorporate(json, FILES.corporate);
/** A value already in percent → '35.9%'. */
const pctOf = (v: number, lang: Lang): string => formatShare(v / 100, lang);
const LINE_COLORS = ['var(--accent)', 'var(--c-series-1)', 'var(--c-series-2)'] as const;

const txt = {
  chartLabel: {
    en: 'Horizontal bar chart: tax revenue in {year}, percent of GDP, {region}, ranks {from} to {to} of {total}, {order}. First: {top}. A dashed line marks the OECD average, {avg}. The table view lists every value.',
    uk: 'Горизонтальна стовпчикова діаграма: податкові надходження у {year} році, відсотків ВВП ({region}), місця {from}–{to} з {total}, {order}. Перший: {top}. Пунктир — середнє OECD, {avg}. Таблиця містить усі значення.',
  },
  orderName: {
    highest: { en: 'highest first', uk: 'найвищі спершу' },
    lowest: { en: 'lowest first', uk: 'найнижчі спершу' },
  },
  axis: { en: 'Tax revenue, % of GDP', uk: 'Податкові надходження, % ВВП' },
  refLabel: { en: 'OECD average: {avg}', uk: 'Середнє OECD: {avg}' },
  summary: { en: 'OECD average, {year}: {avg}', uk: 'Середнє OECD, {year}: {avg}' },
  lead: {
    en: '{top} collects the most in taxes — {topV} of GDP; {bottom} the least — {botV}.',
    uk: 'Найбільше податків від ВВП збирає {top} — {topV}; найменше {bottom} — {botV}.',
  },
  leadHome: {
    en: '{name}: {value}, rank {rank} of {total} — {cmp} the OECD average ({avg}).',
    uk: '{name}: {value}, місце {rank} з {total} — {cmp} за середнє OECD ({avg}).',
  },
  above: { en: 'above', uk: 'вище' },
  below: { en: 'below', uk: 'нижче' },
  factEurope: { en: '{n} of the 10 highest are European countries.', uk: '{n} з 10 найвищих — європейські країни.' },
  factLow: {
    en: '{n} of the 10 lowest are in Africa or Asia — and in {m} of them the corporate tax rate is above the world average ({avg}, angle D) — the low share does not come from low rates.',
    uk: '{n} з 10 найнижчих — в Африці чи Азії, і у {m} з них ставка податку на прибуток вища за середню у світі ({avg}, погляд D) — низька частка не означає низьких ставок.',
  },
  factTrend: {
    en: '{name}: {first} in {y0}, lowest {min} in {ymin}, {last} in {y1}.',
    uk: '{name}: {first} у {y0} році, найменше {min} у {ymin}, {last} у {y1}.',
  },
  tipTotal: { en: 'Tax revenue, {year}', uk: 'Податкові надходження, {year}' },
  kpiOecd: { en: 'OECD average, {year}', uk: 'Середнє OECD, {year}' },
  kpiTop: { en: 'Highest: {value}', uk: 'Найвище: {value}' },
  kpiBottom: { en: 'Lowest: {value}', uk: 'Найнижче: {value}' },
  colTotal: { en: 'Total, % of GDP', uk: 'Усього, % ВВП' },
  colYear: { en: 'Year', uk: 'Рік' },
  tableCaption: { en: 'Tax revenue by country, % of GDP, {year} — {region}', uk: 'Податкові надходження за країнами, % ВВП, {year} — {region}' },
  lineTitle: { en: 'Tax revenue, % of GDP, {from}–{to}', uk: 'Податкові надходження, % ВВП, {from}–{to}' },
  lineLabel: {
    en: 'Line chart: tax revenue in percent of GDP, {from}–{to}: {lines}.',
    uk: 'Лінійна діаграма: податкові надходження у відсотках ВВП, {from}–{to}: {lines}.',
  },
  lineGap: { en: 'No complete {from}–{to} series for: {names}.', uk: 'Немає повного ряду {from}–{to} для: {names}.' },
  note: {
    en: 'Tax revenue = taxes and compulsory social contributions collected by central, state and local government and social security funds (OECD’s definition). Countries are ranked on their own latest year; the OECD publishes the world set with a lag (2024 now).',
    uk: 'Податкові надходження = податки й обов’язкові соціальні внески, які збирають центральний, регіональний і місцевий уряди та фонди соціального страхування (визначення OECD). Країни впорядковано за їхнім останнім роком; OECD публікує світовий набір із запізненням (зараз — 2024 рік).',
  },
} as const;

function toBarRow(r: RankedRevenue, total: number, lang: Lang, t: T): RankedBarRow {
  const name = countryName(r.code, lang);
  const lines = [
    fill(t(shared.tipRank), { rank: r.rank, total }),
    fill(t(shared.tipRegion), { region: t(REGION_LABELS[r.region]) }),
    fill(t(txt.tipTotal), { year: r.year }) + `: ${pctOf(r.total, lang)}`,
    ...TAX_GROUPS.map((g, k) => `${t(GROUP_TEXT[g].short)}: ${pctOf(r.groups[k]!, lang)}`),
  ];
  return {
    key: r.code,
    label: `${r.rank}  ${name}${r.dated ? '*' : ''}`,
    value: r.total,
    color: REGION_COLOR[r.region],
    valueLabel: pctOf(r.total, lang),
    imageUrl: flagUrl(r.code),
    tooltip: { title: name, lines },
  };
}

export function BurdenAngle({ settings, update }: AngleProps) {
  const state = useDataset(dataUrl('taxes', FILES.revenue), parse);
  const corp = useDataset(dataUrl('taxes', FILES.corporate), parseCorp);
  if (state.status !== 'ready') return <DataState status={state.status} retry={state.status === 'error' ? state.retry : undefined} />;
  return <BurdenView ds={state.data} corp={corp.status === 'ready' ? corp.data : null} settings={settings} update={update} />;
}

function BurdenView({ ds, corp, settings, update }: AngleProps & { ds: RevenueDataset; corp: CorporateDataset | null }) {
  const { t, lang } = useLang();
  const ranked = useMemo(() => rankRevenue(ds, settings.order), [ds, settings.order]);
  const byRank = useMemo(() => rankRevenue(ds, 'highest'), [ds]);
  const view = useRanking(ranked, settings);
  const pageItems = view.page.items;
  const hi = view.hi;
  const rows = useMemo(() => pageItems.map((r) => ({ ...toBarRow(r, ranked.length, lang, t), emphasis: hi.has(r.code) })), [pageItems, ranked.length, lang, t, hi]);
  const tickFormat = useCallback((v: number) => formatPercentTick(v, lang), [lang]);
  const avg = pctOf(ds.oecd.total, lang);
  const reference = useMemo(() => ({ value: ds.oecd.total, label: fill(t(txt.refLabel), { avg }) }), [ds.oecd.total, t, avg]);

  const top = byRank[0]!;
  const bottom = byRank.at(-1)!;
  const home = view.home;
  const homeRank = home && byRank.find((r) => r.code === home.code)!;
  let lead = fill(t(txt.lead), { top: countryName(top.code, lang), topV: pctOf(top.total, lang), bottom: countryName(bottom.code, lang), botV: pctOf(bottom.total, lang) });
  if (homeRank) {
    lead += ` ${fill(t(txt.leadHome), {
      name: countryName(homeRank.code, lang),
      value: pctOf(homeRank.total, lang),
      rank: homeRank.rank,
      total: byRank.length,
      cmp: t(homeRank.total >= ds.oecd.total ? txt.above : txt.below),
      avg,
    })}`;
  }

  const facts: string[] = [];
  facts.push(fill(t(txt.factEurope), { n: byRank.slice(0, 10).filter((r) => r.region === 'europe').length }));
  if (corp) {
    const low = byRank.slice(-10);
    const rate = new Map(corp.rows.map((r) => [r.code, r.rate]));
    const mean = worldMean(corp).mean;
    facts.push(
      fill(t(txt.factLow), {
        n: low.filter((r) => r.region === 'africa' || r.region === 'asia').length,
        m: low.filter((r) => (rate.get(r.code) ?? -1) > mean).length,
        avg: formatShare(mean / 100, lang),
      }),
    );
  }
  if (homeRank) {
    const years = seriesYears(ds);
    const pts = homeRank.series.map((v, i) => ({ v, y: years[i]! })).filter((p): p is { v: number; y: number } => p.v !== null);
    if (pts.length > 2) {
      const min = pts.reduce((a, b) => (b.v < a.v ? b : a));
      const first = pts[0]!;
      const last = pts.at(-1)!;
      facts.push(
        fill(t(txt.factTrend), {
          name: countryName(homeRank.code, lang),
          first: pctOf(first.v, lang),
          y0: first.y,
          min: pctOf(min.v, lang),
          ymin: min.y,
          last: pctOf(last.v, lang),
          y1: last.y,
        }),
      );
    }
  }

  const chartLabel = fill(t(txt.chartLabel), {
    year: ds.year,
    region: view.regionName,
    from: view.page.from,
    to: view.page.to,
    total: view.page.total,
    order: t(txt.orderName[settings.order]),
    top: pageItems[0] ? `${countryName(pageItems[0].code, lang)}, ${pctOf(pageItems[0].total, lang)}` : '—',
    avg,
  });

  return (
    <>
      <Lead text={lead} />
      <RankingFrame
        settings={settings}
        update={update}
        ranked={ranked}
        view={view}
        summary={fill(t(txt.summary), { year: ds.year, avg })}
        detail={(r) => pctOf(r.total, lang)}
        refKey={fill(t(txt.refLabel), { avg })}
        chart={<RankedBar rows={rows} label={chartLabel} tickFormat={tickFormat} axisLabel={t(txt.axis)} reference={reference} />}
        table={<BurdenTable rows={view.filtered} hi={view.hi} caption={fill(t(txt.tableCaption), { year: ds.year, region: view.regionName })} />}
      />

      <ul className="kpi-row" aria-label={t(txt.axis)}>
        <li className="kpi">
          <span className="kpi-value">{avg}</span>
          <span className="kpi-label">{fill(t(txt.kpiOecd), { year: ds.year })}</span>
        </li>
        <li className="kpi">
          <span className="kpi-value">{countryName(top.code, lang)}</span>
          <span className="kpi-label">{fill(t(txt.kpiTop), { value: pctOf(top.total, lang) })}</span>
        </li>
        <li className="kpi">
          <span className="kpi-value">{countryName(bottom.code, lang)}</span>
          <span className="kpi-label">{fill(t(txt.kpiBottom), { value: pctOf(bottom.total, lang) })}</span>
        </li>
        {homeRank && (
          <li className="kpi kpi-home">
            <span className="kpi-value">{pctOf(homeRank.total, lang)}</span>
            <span className="kpi-label">{fill(t(focusText.focusKpi), { name: countryName(homeRank.code, lang), rank: homeRank.rank, total: byRank.length })}</span>
          </li>
        )}
      </ul>

      <Facts items={facts} />
      {settings.view === 'chart' && <TrendChart ds={ds} codes={view.focus} />}
      <p className="chart-note muted">{t(txt.note)}</p>
      <Credit text={fill(t(shared.creditOecd), { dataset: t(shared.revenueDataset), date: '{date}' })} date={ds.retrieved} />
    </>
  );
}

/** The focused countries' totals against the OECD average (only countries with every year; others are named). */
function TrendChart({ ds, codes }: { ds: RevenueDataset; codes: readonly string[] }) {
  const { t, lang } = useLang();
  const years = useMemo(() => seriesYears(ds), [ds]);
  const lines = useMemo(() => {
    const out: { key: string; name: string; values: number[]; color: string }[] = [];
    const gaps: string[] = [];
    for (const code of codes) {
      const row = ds.rows.find((r) => r.code === code);
      if (!row) continue;
      if (row.series.some((v) => v === null)) gaps.push(countryName(code, lang));
      else out.push({ key: code, name: countryName(code, lang), values: row.series as number[], color: LINE_COLORS[out.length % LINE_COLORS.length]! });
    }
    out.push({ key: 'oecd', name: t(shared.oecdAverage), values: ds.oecd.series, color: 'var(--tx3)' });
    return { out, gaps };
  }, [ds, codes, lang, t]);

  const spec = useMemo((): YearChartSpec => {
    const all = lines.out.flatMap((l) => l.values);
    const end = years.length - 1;
    return {
      years,
      yDomain: [Math.floor(Math.min(...all) / 5) * 5, Math.ceil(Math.max(...all) / 5) * 5],
      yFormat: (v) => formatPercentTick(v, lang),
      lines: lines.out.map((l) => ({ key: l.key, values: l.values, color: l.color, width: l.key === 'oecd' ? 1.5 : 2.5 })),
      markers: lines.out.map((l) => ({ key: l.key, index: end, value: l.values[end]!, color: l.color })),
      hoverPoints: (i) => lines.out.map((l) => ({ value: l.values[i]!, color: l.color })),
      tooltip: (i) => ({ title: String(years[i]), lines: lines.out.map((l) => ({ label: l.name, value: pctOf(l.values[i]!, lang), color: l.color })) }),
    };
  }, [lines, years, lang]);

  const from = years[0]!;
  const to = years.at(-1)!;
  return (
    <section className="race-share">
      <h3 className="race-share-title">{fill(t(txt.lineTitle), { from, to })}</h3>
      <KeyList label={t(ui.legend)} items={lines.out.map((l) => ({ name: l.name, color: l.color }))} />
      <YearChart
        spec={spec}
        label={fill(t(txt.lineLabel), { from, to, lines: lines.out.map((l) => `${l.name} ${pctOf(l.values[0]!, lang)} → ${pctOf(l.values.at(-1)!, lang)}`).join('; ') })}
      />
      {lines.gaps.length > 0 && <p className="chart-note muted">{fill(t(txt.lineGap), { from, to, names: lines.gaps.join(', ') })}</p>}
    </section>
  );
}

type TableProps = { rows: readonly RankedRevenue[]; hi: ReadonlySet<string>; caption: string };

function BurdenTable({ rows, hi, caption }: TableProps) {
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
            <th scope="col">{t(ui.region)}</th>
            <th scope="col" className="num">
              {t(txt.colTotal)}
            </th>
            {TAX_GROUPS.map((g) => (
              <th key={g} scope="col" className="num">
                {t(GROUP_TEXT[g].short)}
              </th>
            ))}
            <th scope="col" className="num">
              {t(txt.colYear)}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const flag = flagUrl(r.code);
            return (
              <tr key={r.code} className={hi.has(r.code) ? 'is-home' : undefined}>
                <td className="num">{r.rank}</td>
                <th scope="row">
                  {flag && <img className="flag" src={flag} alt="" width={20} height={15} loading="lazy" />} {countryName(r.code, lang)}
                </th>
                <td>
                  <span className="swatch" style={{ background: REGION_COLOR[r.region] }} aria-hidden="true" /> {t(REGION_LABELS[r.region])}
                </td>
                <td className="num">{formatNumber(r.total, lang)}</td>
                {r.groups.map((v, k) => (
                  <td key={TAX_GROUPS[k]} className="num">
                    {formatNumber(v, lang)}
                  </td>
                ))}
                <td className="num">{r.year}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
