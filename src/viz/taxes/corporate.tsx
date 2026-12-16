// corporate.tsx — CHANGED (S3-tx): angle D, statutory corporate income tax rates in 2026 (Tax Foundation, 226
// jurisdictions): ranking with the world average as a dashed line, the jurisdictions with no corporate tax, the ones
// already topping up to the 15 % global minimum (Pillar Two), and the world average since 1980 with the countries in focus.
import { useCallback, useMemo } from 'react';
import { RankedBar } from '../../charts/RankedBar';
import type { RankedBarRow } from '../../charts/renderRankedBar';
import { REGION_COLOR, TAX_COLOR } from '../../charts/palette';
import { StackedRows } from '../../charts/StackedRows';
import type { SrSpec } from '../../charts/renderStackedRows';
import { YearChart } from '../../charts/YearChart';
import type { YearChartSpec } from '../../charts/renderYearChart';
import { focusText } from '../../components/viz/focusText';
import { useLang } from '../../i18n/lang';
import type { Lang } from '../../i18n/lang';
import { fill, ui } from '../../i18n/ui';
import { countryName, flagUrl } from '../../lib/countries';
import { formatPercentTick, formatRate, formatShare } from '../../lib/format';
import { REGION_LABELS } from '../../lib/regions';
import { dataUrl, useDataset } from '../../lib/useDataset';
import { Credit, DataState, Facts, KeyList, Lead, RankingFrame } from './common';
import type { AngleProps } from './common';
import { FILES, GLOBAL_MINIMUM, parseCorporate, rankCorporate, seriesYears, toppedUp, worldMean, zeroRate } from './data';
import type { CorporateDataset, RankedCorporate } from './data';
import { useRanking } from './ranking';
import { txt as shared } from './text';

type L = { en: string; uk: string };
type T = (v: L) => string;

const parse = (json: unknown): CorporateDataset => parseCorporate(json, FILES.corporate);
const avgOf = (v: number, lang: Lang): string => formatShare(v / 100, lang);
const LINE_COLORS = ['var(--accent)', 'var(--c-series-1)', 'var(--c-series-2)'] as const;

const txt = {
  chartLabel: {
    en: 'Horizontal bar chart: statutory corporate income tax rates in {year}, {region}, ranks {from} to {to} of {total}, {order}. First: {top}. A dashed line marks the world average, {avg}. The table view lists every rate.',
    uk: 'Горизонтальна стовпчикова діаграма: ставки податку на прибуток підприємств у {year} році ({region}), місця {from}–{to} з {total}, {order}. Перша: {top}. Пунктир — середня у світі, {avg}. Таблиця містить усі ставки.',
  },
  orderName: {
    highest: { en: 'highest first', uk: 'найвищі спершу' },
    lowest: { en: 'lowest first', uk: 'найнижчі спершу' },
  },
  axis: { en: 'Statutory rate', uk: 'Ставка' },
  refLabel: { en: 'World average: {avg}', uk: 'Середня у світі: {avg}' },
  summary: { en: 'World average, {year}: {avg} ({n} jurisdictions)', uk: 'Середня у світі, {year}: {avg} ({n} юрисдикцій)' },
  lead: {
    en: '{top} has the highest corporate tax rate, {v}; {n} jurisdictions have no corporate tax at all.',
    uk: 'Найвища ставка податку на прибуток — {top}, {v}; у {n} юрисдикціях цього податку немає зовсім.',
  },
  leadHome: {
    en: '{name}: {v}, rank {rank} of {total} from the highest — {cmp} the world average ({avg}).',
    uk: '{name}: {v}, місце {rank} з {total} від найвищої — {cmp} за середню у світі ({avg}).',
  },
  above: { en: 'above', uk: 'вище' },
  below: { en: 'below', uk: 'нижче' },
  same: { en: 'level with', uk: 'нарівні' },
  factWorld: {
    en: 'The world average fell from {a} in {ya} ({na} jurisdictions) to {b} in {yb} and {c} in {yc} ({nc}) — the set grows, so the line is a trend, not one panel.',
    uk: 'Середня ставка у світі знизилася з {a} у {ya} році ({na} юрисдикцій) до {b} у {yb} і {c} у {yc} ({nc}) — набір росте, тож це тенденція, а не одна й та сама вибірка.',
  },
  factMinimum: {
    en: 'The 15 % global minimum: {z} of the {n} jurisdictions with no corporate tax and {o} more with a low rate already top their large companies up to 15 % (QDMTT).',
    uk: 'Глобальний мінімум 15 %: {z} з {n} юрисдикцій без податку на прибуток і ще {o} з низькою ставкою вже доплачують до 15 % для великих компаній (QDMTT).',
  },
  factHome: { en: '{name}: the highest rate since {from} was {max} ({ymax}); {now} since {since}.', uk: '{name}: найвища ставка з {from} року — {max} ({ymax}); {now} — з {since} року.' },
  zeroTitle: { en: 'No corporate income tax, {year}', uk: 'Без податку на прибуток, {year}' },
  zeroHint: { en: '→ 15 %: tops up to the global minimum', uk: '→ 15 %: доплачує до глобального мінімуму' },
  minTitle: { en: 'Below 15 %: the statutory rate and the top-up to the global minimum', uk: 'Нижче 15 %: власна ставка і доплата до глобального мінімуму' },
  minLabel: {
    en: 'Stacked bar chart: {n} jurisdictions whose statutory rate is below 15 % and that already top it up to 15 % in {year}: {rows}.',
    uk: 'Стовпчикова діаграма з накопиченням: {n} юрисдикцій зі ставкою нижче 15 %, які вже доплачують до 15 % у {year} році: {rows}.',
  },
  own: { en: 'Statutory rate', uk: 'Власна ставка' },
  topUp: { en: 'Top-up to 15 % (QDMTT)', uk: 'Доплата до 15 % (QDMTT)' },
  lineTitle: { en: 'World average and countries in focus, {from}–{to}', uk: 'Середня у світі та вибрані країни, {from}–{to}' },
  lineLabel: { en: 'Line chart: corporate tax rates {from}–{to}: {lines}.', uk: 'Лінійна діаграма: ставки податку на прибуток {from}–{to}: {lines}.' },
  lineGap: { en: 'No complete {from}–{to} series for: {names}.', uk: 'Немає повного ряду {from}–{to} для: {names}.' },
  worldLine: { en: 'World average', uk: 'Середня у світі' },
  tipRate: { en: 'Rate, {year}: {v}', uk: 'Ставка, {year}: {v}' },
  tipMin: { en: 'With the 15 % top-up: {v}', uk: 'З доплатою до 15 %: {v}' },
  tipFrom: { en: 'In {year}: {v}', uk: 'У {year} році: {v}' },
  kpiWorld: { en: 'World average, {year}', uk: 'Середня у світі, {year}' },
  kpiZero: { en: 'Jurisdictions with no corporate tax', uk: 'Юрисдикцій без податку на прибуток' },
  kpiTopped: { en: 'Topping up to 15 %', uk: 'Доплачують до 15 %' },
  colRate: { en: 'Rate', uk: 'Ставка' },
  colMin: { en: 'With 15 % minimum', uk: 'З мінімумом 15 %' },
  tableCaption: { en: 'Corporate income tax rates, {year} — {region}', uk: 'Ставки податку на прибуток, {year} — {region}' },
  note: {
    en: 'Standard top statutory rate on domestic company profits, central + local; special regimes (patent boxes, free zones), lower rates for small firms and gross-revenue taxes are left out — the rate a company actually pays can differ. Ukraine: 18 %; banks paid 50 % for 2024 and financial institutions (except insurers) pay 25 % from 2025 (law No. 4015-IX), not shown here.',
    uk: 'Стандартна найвища ставка на прибуток місцевих компаній, центральна + місцева; спецрежими (патентні бокси, вільні зони), знижені ставки для малих фірм і податки з виручки не враховано — фактична ставка компанії може відрізнятися. Україна: 18 %; банки сплатили 50 % за 2024 рік, а фінустанови (крім страховиків) з 2025 року сплачують 25 % (Закон № 4015-IX) — тут не показано.',
  },
} as const;

function toBarRow(r: RankedCorporate, total: number, year: number, from: number, lang: Lang, t: T): RankedBarRow {
  const name = countryName(r.code, lang);
  const lines = [
    fill(t(shared.tipRank), { rank: r.rank, total }),
    fill(t(shared.tipRegion), { region: t(REGION_LABELS[r.region]) }),
    fill(t(txt.tipRate), { year, v: formatRate(r.rate, lang) }),
  ];
  if (r.toppedUp) lines.push(fill(t(txt.tipMin), { v: formatRate(r.min, lang) }));
  const first = r.series[0];
  if (first !== null && first !== undefined) lines.push(fill(t(txt.tipFrom), { year: from, v: formatRate(first, lang) }));
  return {
    key: r.code,
    label: `${r.rank}  ${name}`,
    value: r.rate,
    color: REGION_COLOR[r.region],
    valueLabel: r.toppedUp ? `${formatRate(r.rate, lang)} → ${formatRate(r.min, lang)}` : formatRate(r.rate, lang),
    imageUrl: flagUrl(r.code),
    tooltip: { title: name, lines },
  };
}

export function CorporateAngle({ settings, update }: AngleProps) {
  const state = useDataset(dataUrl('taxes', FILES.corporate), parse);
  if (state.status !== 'ready') return <DataState status={state.status} retry={state.status === 'error' ? state.retry : undefined} />;
  return <CorporateView ds={state.data} settings={settings} update={update} />;
}

function CorporateView({ ds, settings, update }: AngleProps & { ds: CorporateDataset }) {
  const { t, lang } = useLang();
  const ranked = useMemo(() => rankCorporate(ds, settings.order), [ds, settings.order]);
  const byRank = useMemo(() => rankCorporate(ds, 'highest'), [ds]);
  const view = useRanking(ranked, settings);
  const pageItems = view.page.items;
  const hi = view.hi;
  const rows = useMemo(
    () => pageItems.map((r) => ({ ...toBarRow(r, ranked.length, ds.year, ds.from, lang, t), emphasis: hi.has(r.code) })),
    [pageItems, ranked.length, ds.year, ds.from, lang, t, hi],
  );
  const tickFormat = useCallback((v: number) => formatPercentTick(v, lang), [lang]);
  const world = worldMean(ds);
  const avg = avgOf(world.mean, lang);
  const reference = useMemo(() => ({ value: world.mean, label: fill(t(txt.refLabel), { avg }) }), [world.mean, t, avg]);
  const zero = zeroRate(ds);
  const topped = toppedUp(ds);
  const zeroTopped = zero.filter((r) => r.min > r.rate).length;

  const top = byRank[0]!;
  const home = view.home && byRank.find((r) => r.code === view.home!.code);
  let lead = fill(t(txt.lead), { top: countryName(top.code, lang), v: formatRate(top.rate, lang), n: zero.length });
  if (home) {
    const cmp = home.rate > world.mean ? txt.above : home.rate < world.mean ? txt.below : txt.same;
    lead += ` ${fill(t(txt.leadHome), { name: countryName(home.code, lang), v: formatRate(home.rate, lang), rank: home.rank, total: byRank.length, cmp: t(cmp), avg })}`;
  }

  const facts: string[] = [];
  const w0 = ds.world[0]!;
  const w2000 = ds.world.find((w) => w.year === 2000) ?? w0;
  facts.push(fill(t(txt.factWorld), { a: avgOf(w0.mean, lang), ya: w0.year, na: w0.count, b: avgOf(w2000.mean, lang), yb: w2000.year, c: avg, yc: world.year, nc: world.count }));
  facts.push(fill(t(txt.factMinimum), { z: zeroTopped, n: zero.length, o: topped.length - zeroTopped }));
  if (home) {
    const pts = home.series.map((v, i) => ({ v, y: ds.from + i })).filter((p): p is { v: number; y: number } => p.v !== null);
    if (pts.length > 1) {
      const max = pts.reduce((a, b) => (b.v > a.v ? b : a));
      let since = pts.at(-1)!.y;
      for (let i = pts.length - 1; i >= 0 && pts[i]!.v === home.rate; i--) since = pts[i]!.y;
      facts.push(fill(t(txt.factHome), { name: countryName(home.code, lang), from: pts[0]!.y, max: formatRate(max.v, lang), ymax: max.y, now: formatRate(home.rate, lang), since }));
    }
  }

  const minSpec = useMemo<SrSpec>(
    () => ({
      rows: topped.map((r) => ({
        key: r.code,
        label: countryName(r.code, lang),
        segments: [
          { key: 'own', value: r.rate, color: TAX_COLOR.other },
          { key: 'top', value: r.min - r.rate, color: TAX_COLOR.income },
        ],
        valueLabel: `${formatRate(r.rate, lang)} → ${formatRate(r.min, lang)}`,
        imageUrl: flagUrl(r.code),
        emphasis: view.hi.has(r.code),
      })),
    }),
    [topped, lang, view.hi],
  );

  const chartLabel = fill(t(txt.chartLabel), {
    year: ds.year,
    region: view.regionName,
    from: view.page.from,
    to: view.page.to,
    total: view.page.total,
    order: t(txt.orderName[settings.order]),
    top: pageItems[0] ? `${countryName(pageItems[0].code, lang)}, ${formatRate(pageItems[0].rate, lang)}` : '—',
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
        summary={fill(t(txt.summary), { year: ds.year, avg, n: world.count })}
        detail={(r) => formatRate(r.rate, lang)}
        refKey={fill(t(txt.refLabel), { avg })}
        chart={<RankedBar rows={rows} label={chartLabel} tickFormat={tickFormat} axisLabel={t(txt.axis)} reference={reference} />}
        table={<CorporateTable rows={view.filtered} hi={view.hi} caption={fill(t(txt.tableCaption), { year: ds.year, region: view.regionName })} />}
      />

      <ul className="kpi-row" aria-label={t(txt.axis)}>
        <li className="kpi">
          <span className="kpi-value">{avg}</span>
          <span className="kpi-label">{fill(t(txt.kpiWorld), { year: ds.year })}</span>
        </li>
        <li className="kpi">
          <span className="kpi-value">{zero.length}</span>
          <span className="kpi-label">{t(txt.kpiZero)}</span>
        </li>
        <li className="kpi">
          <span className="kpi-value">{topped.length}</span>
          <span className="kpi-label">{t(txt.kpiTopped)}</span>
        </li>
        {home && (
          <li className="kpi kpi-home">
            <span className="kpi-value">{formatRate(home.rate, lang)}</span>
            <span className="kpi-label">{fill(t(focusText.focusKpi), { name: countryName(home.code, lang), rank: home.rank, total: byRank.length })}</span>
          </li>
        )}
      </ul>

      <Facts items={facts} />

      {settings.view === 'chart' && (
        <>
          <section className="race-share">
            <h3 className="race-share-title">{fill(t(txt.zeroTitle), { year: ds.year })}</h3>
            <ul className="key-list">
              {zero.map((r) => {
                const flag = flagUrl(r.code);
                return (
                  <li key={r.code}>
                    {flag && <img className="flag" src={flag} alt="" width={20} height={15} loading="lazy" />}
                    {countryName(r.code, lang)}
                    {r.min > r.rate && ` → ${formatRate(r.min, lang)}`}
                  </li>
                );
              })}
            </ul>
            <p className="chart-note muted">{t(txt.zeroHint)}</p>
          </section>

          <section className="race-share">
            <h3 className="race-share-title">{t(txt.minTitle)}</h3>
            <KeyList
              label={t(ui.legend)}
              items={[
                { name: t(txt.own), color: TAX_COLOR.other },
                { name: t(txt.topUp), color: TAX_COLOR.income },
              ]}
            />
            <StackedRows
              spec={minSpec}
              label={fill(t(txt.minLabel), { n: topped.length, year: ds.year, rows: topped.map((r) => `${countryName(r.code, lang)} ${formatRate(r.rate, lang)}`).join('; ') })}
            />
          </section>

          <TrendChart ds={ds} codes={view.focus} />
        </>
      )}

      <p className="chart-note muted">{t(txt.note)}</p>
      <Credit text={t(shared.creditTf)} date={ds.retrieved} />
    </>
  );
}

/** The world average since `from` and the countries in focus that have a rate in every year. */
function TrendChart({ ds, codes }: { ds: CorporateDataset; codes: readonly string[] }) {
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
    const mean = new Map(ds.world.map((w) => [w.year, w.mean]));
    out.push({ key: 'world', name: t(txt.worldLine), values: years.map((y) => mean.get(y)!), color: 'var(--tx3)' });
    return { out, gaps };
  }, [ds, codes, years, lang, t]);

  const spec = useMemo((): YearChartSpec => {
    const all = lines.out.flatMap((l) => l.values);
    const end = years.length - 1;
    return {
      years,
      yDomain: [0, Math.max(GLOBAL_MINIMUM, Math.ceil(Math.max(...all) / 10) * 10)],
      yFormat: (v) => formatPercentTick(v, lang),
      rules: [{ value: GLOBAL_MINIMUM, label: '15 %', labelAt: 'start', labelSide: 'above' }],
      lines: lines.out.map((l) => ({ key: l.key, values: l.values, color: l.color, width: l.key === 'world' ? 1.5 : 2.5 })),
      markers: lines.out.map((l) => ({ key: l.key, index: end, value: l.values[end]!, color: l.color })),
      hoverPoints: (i) => lines.out.map((l) => ({ value: l.values[i]!, color: l.color })),
      tooltip: (i) => ({ title: String(years[i]), lines: lines.out.map((l) => ({ label: l.name, value: formatRate(Math.round(l.values[i]! * 100) / 100, lang), color: l.color })) }),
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
        label={fill(t(txt.lineLabel), {
          from,
          to,
          lines: lines.out.map((l) => `${l.name} ${formatRate(Math.round(l.values[0]! * 10) / 10, lang)} → ${formatRate(Math.round(l.values.at(-1)! * 10) / 10, lang)}`).join('; '),
        })}
      />
      {lines.gaps.length > 0 && <p className="chart-note muted">{fill(t(txt.lineGap), { from, to, names: lines.gaps.join(', ') })}</p>}
    </section>
  );
}

function CorporateTable({ rows, hi, caption }: { rows: readonly RankedCorporate[]; hi: ReadonlySet<string>; caption: string }) {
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
              {t(txt.colRate)}
            </th>
            <th scope="col" className="num">
              {t(txt.colMin)}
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
                <td className="num">{formatRate(r.rate, lang)}</td>
                <td className="num">{r.toppedUp ? formatRate(r.min, lang) : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
