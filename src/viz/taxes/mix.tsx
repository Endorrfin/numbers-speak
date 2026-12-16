// mix.tsx — CHANGED (S3-tx): angle B, what taxes are made of (OECD, 2024): five groups per country as stacked bars, in
// % of GDP or as a share of all taxes. Rows: the three highest, the countries in focus (Ukraine by default), the OECD
// average and the three lowest — picked by rank and by the reader, never by a code here. The table lists every country.
import { useId, useMemo } from 'react';
import { StackedRows } from '../../charts/StackedRows';
import type { SrRow, SrSpec } from '../../charts/renderStackedRows';
import { REGION_COLOR, TAX_COLOR } from '../../charts/palette';
import { CountryFocus } from '../../components/viz/CountryFocus';
import { useLang } from '../../i18n/lang';
import type { Lang } from '../../i18n/lang';
import { fill, ui } from '../../i18n/ui';
import { countryName, flagUrl } from '../../lib/countries';
import { formatNumber, formatShare } from '../../lib/format';
import { dataUrl, useDataset } from '../../lib/useDataset';
import { Credit, DataState, Facts, KeyList, Lead } from './common';
import type { AngleProps } from './common';
import { FILES, TAX_GROUPS, groupShares, parseRevenue, rankRevenue } from './data';
import type { RankedRevenue, RevenueDataset, TaxGroup } from './data';
import { useRanking } from './ranking';
import { UNITS } from './state';
import type { Unit } from './state';
import { GROUP_TEXT, txt as shared } from './text';

type L = { en: string; uk: string };
type T = (v: L) => string;

const parse = (json: unknown): RevenueDataset => parseRevenue(json, FILES.revenue);
const pctOf = (v: number, lang: Lang): string => formatShare(v / 100, lang);
const GOODS = TAX_GROUPS.indexOf('goods');
const PROPERTY = TAX_GROUPS.indexOf('property');
const PICK = 3;

const txt = {
  unit: { en: 'Unit', uk: 'Одиниця' },
  unitName: {
    gdp: { en: '% of GDP', uk: '% ВВП' },
    share: { en: 'Share of all taxes', uk: 'Частка всіх податків' },
  },
  chartLabel: {
    en: 'Stacked bar chart: tax revenue in {year} by kind of tax, {unit}: the three highest, the countries in focus, the OECD average and the three lowest. {rows}. The table view lists every country.',
    uk: 'Стовпчикова діаграма з накопиченням: податкові надходження у {year} році за видами податків, {unit}: три найвищі, вибрані країни, середнє OECD і три найнижчі. {rows}. Таблиця містить усі країни.',
  },
  status: { en: '{n} rows: the 3 highest, countries in focus, the OECD average, the 3 lowest', uk: '{n} рядків: 3 найвищі, вибрані країни, середнє OECD, 3 найнижчі' },
  lead: {
    en: '{name} collects {goods} of GDP in taxes on goods and services (VAT, excise, customs) — {share} of all its taxes; the OECD average is {oGoods} ({oShare}).',
    uk: '{name} збирає податками на товари й послуги (ПДВ, акцизи, мита) {goods} ВВП — {share} усіх своїх податків; середнє OECD — {oGoods} ({oShare}).',
  },
  leadNone: {
    en: 'Taxes on goods and services (VAT, excise, customs) bring {oShare} of all taxes on the OECD average, income and profit taxes {oIncome}.',
    uk: 'Податки на товари й послуги (ПДВ, акцизи, мита) дають у середньому по OECD {oShare} усіх податків, податки на доходи й прибуток — {oIncome}.',
  },
  factProperty: { en: 'Property taxes: {name} {v} of GDP, the OECD average {o}.', uk: 'Податки на майно: {name} — {v} ВВП, середнє OECD — {o}.' },
  factTop: { en: '{name} (#1) collects the most through {group}: {v} of GDP.', uk: '{name} (№1) найбільше збирає через {group}: {v} ВВП.' },
  factLow: {
    en: 'In {n} of the 10 lowest, taxes on goods and services bring more than half of all taxes.',
    uk: 'У {n} з 10 найнижчих податки на товари й послуги дають понад половину всіх податків.',
  },
  groupIn: {
    income: { en: 'income and profit taxes', uk: 'податки на доходи й прибуток' },
    social: { en: 'social contributions', uk: 'соціальні внески' },
    property: { en: 'property taxes', uk: 'податки на майно' },
    goods: { en: 'taxes on goods and services', uk: 'податки на товари й послуги' },
    other: { en: 'other taxes', uk: 'інші податки' },
  },
  tipTotal: { en: 'Total', uk: 'Усього' },
  colTotal: { en: 'Total, % of GDP', uk: 'Усього, % ВВП' },
  tableCaption: { en: 'Tax revenue by kind of tax, {unit}, {year}', uk: 'Податкові надходження за видами, {unit}, {year}' },
  note: {
    en: '“Other” = payroll taxes (OECD group 3000), other taxes (6000) and revenue the OECD does not split. Social contributions are compulsory payments to social security funds (pensions, health, unemployment).',
    uk: '«Інші» = податки на фонд оплати праці (група OECD 3000), інші податки (6000) і надходження, які OECD не розподіляє. Соціальні внески — обов’язкові платежі до фондів соцстраху (пенсії, медицина, безробіття).',
  },
} as const;

type Pick = { key: string; label: string; sublabel?: string; region?: RankedRevenue['region']; code?: string; total: number; groups: number[]; home: boolean };

function segValues(p: { total: number; groups: readonly number[] }, unit: Unit): number[] {
  return unit === 'gdp' ? [...p.groups] : groupShares(p).map((v) => v * 100);
}

function toRow(p: Pick, unit: Unit, lang: Lang, t: T): SrRow {
  const vals = segValues(p, unit);
  return {
    key: p.key,
    label: p.label,
    sublabel: p.sublabel,
    segments: TAX_GROUPS.map((g, k) => ({ key: g, value: vals[k]!, color: TAX_COLOR[g] })),
    valueLabel: unit === 'gdp' ? pctOf(p.total, lang) : `${pctOf(p.groups[GOODS]! / p.total * 100, lang)} ${t(GROUP_TEXT.goods.short).toLowerCase()}`,
    emphasis: p.home,
    imageUrl: p.code ? flagUrl(p.code) : undefined,
    tooltip: {
      title: p.label.replace(/^\d+\s+/, ''),
      lines: [
        ...TAX_GROUPS.map((g, k) => ({
          label: t(GROUP_TEXT[g].name),
          value: `${pctOf(p.groups[k]!, lang)} · ${formatShare(groupShares(p)[k]!, lang)}`,
          color: TAX_COLOR[g],
        })),
        { label: t(txt.tipTotal), value: pctOf(p.total, lang) },
      ],
    },
  };
}

export function MixAngle({ settings, update }: AngleProps) {
  const state = useDataset(dataUrl('taxes', FILES.revenue), parse);
  if (state.status !== 'ready') return <DataState status={state.status} retry={state.status === 'error' ? state.retry : undefined} />;
  return <MixView ds={state.data} settings={settings} update={update} />;
}

function MixView({ ds, settings, update }: AngleProps & { ds: RevenueDataset }) {
  const { t, lang } = useLang();
  const base = useId();
  const unit = settings.unit;
  const ranked = useMemo(() => rankRevenue(ds, 'highest'), [ds]);
  const view = useRanking(ranked, { ...settings, region: 'all', page: 1 }, 0);

  const picks = useMemo((): Pick[] => {
    const chosen = new Set<string>();
    const out: Pick[] = [];
    const add = (r: RankedRevenue): void => {
      if (chosen.has(r.code)) return;
      chosen.add(r.code);
      out.push({ key: r.code, code: r.code, region: r.region, label: `${r.rank}  ${countryName(r.code, lang)}`, total: r.total, groups: r.groups, home: view.hi.has(r.code) });
    };
    ranked.slice(0, PICK).forEach(add);
    ranked.filter((r) => view.hi.has(r.code)).forEach(add);
    ranked.slice(-PICK).forEach(add);
    out.push({ key: 'oecd', label: t(shared.oecdAverage), total: ds.oecd.total, groups: ds.oecd.groups, home: false });
    return out.sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
  }, [ranked, view.hi, ds.oecd, lang, t]);

  const spec = useMemo<SrSpec>(() => ({ rows: picks.map((p) => toRow(p, unit, lang, t)) }), [picks, unit, lang, t]);

  const home = view.home;
  const oShares = groupShares(ds.oecd);
  const lead = home
    ? fill(t(txt.lead), {
        name: countryName(home.code, lang),
        goods: pctOf(home.groups[GOODS]!, lang),
        share: formatShare(groupShares(home)[GOODS]!, lang),
        oGoods: pctOf(ds.oecd.groups[GOODS]!, lang),
        oShare: formatShare(oShares[GOODS]!, lang),
      })
    : fill(t(txt.leadNone), { oShare: formatShare(oShares[GOODS]!, lang), oIncome: formatShare(oShares[0]!, lang) });

  const top = ranked[0]!;
  const topGroup = top.groups.indexOf(Math.max(...top.groups));
  const facts: string[] = [];
  if (home) facts.push(fill(t(txt.factProperty), { name: countryName(home.code, lang), v: pctOf(home.groups[PROPERTY]!, lang), o: pctOf(ds.oecd.groups[PROPERTY]!, lang) }));
  facts.push(fill(t(txt.factTop), { name: countryName(top.code, lang), group: t(txt.groupIn[TAX_GROUPS[topGroup] as TaxGroup]), v: pctOf(top.groups[topGroup]!, lang) }));
  facts.push(fill(t(txt.factLow), { n: ranked.slice(-10).filter((r) => r.groups[GOODS]! > r.total / 2).length }));

  const label = fill(t(txt.chartLabel), {
    year: ds.year,
    unit: t(txt.unitName[unit]),
    rows: picks.map((p) => `${p.label.replace(/^\d+\s+/, '')} ${pctOf(p.total, lang)}`).join('; '),
  });

  return (
    <>
      <Lead text={lead} />
      <div className="controls" role="group" aria-label={t(ui.chartSettings)}>
        <div className="field field-auto">
          <span className="field-label" id={`${base}-unit`}>
            {t(txt.unit)}
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby={`${base}-unit`}>
            {UNITS.map((u) => (
              <label key={u} className={unit === u ? 'is-on' : undefined}>
                <input type="radio" name={`${base}-unit`} value={u} checked={unit === u} onChange={() => update({ unit: u })} />
                {t(txt.unitName[u])}
              </label>
            ))}
          </div>
        </div>
      </div>
      <CountryFocus
        codes={view.focus}
        all={ranked}
        filtered={ranked}
        region="all"
        size={Math.max(1, ranked.length)}
        rankOf={(r) => r.rank}
        detail={(r) => pctOf(r.total, lang)}
        onFocus={(f) => update({ focus: f })}
        onJump={() => update({ view: 'chart' })}
      />
      <p className="viz-status" aria-live="polite">
        {settings.view === 'chart' ? fill(t(txt.status), { n: picks.length }) : fill(t(ui.showingAll), { total: ranked.length })}
      </p>
      {settings.view === 'chart' ? (
        <>
          <KeyList label={t(ui.legend)} items={TAX_GROUPS.map((g) => ({ name: t(GROUP_TEXT[g].name), color: TAX_COLOR[g] }))} />
          <StackedRows spec={spec} label={label} />
        </>
      ) : (
        <MixTable rows={ranked} hi={view.hi} unit={unit} caption={fill(t(txt.tableCaption), { unit: t(txt.unitName[unit]), year: ds.year })} />
      )}
      <Facts items={facts} />
      <p className="chart-note muted">{t(txt.note)}</p>
      <Credit text={fill(t(shared.creditOecd), { dataset: t(shared.revenueDataset), date: '{date}' })} date={ds.retrieved} />
    </>
  );
}

function MixTable({ rows, hi, unit, caption }: { rows: readonly RankedRevenue[]; hi: ReadonlySet<string>; unit: Unit; caption: string }) {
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
            <th scope="col" className="num">
              {t(txt.colTotal)}
            </th>
            {TAX_GROUPS.map((g) => (
              <th key={g} scope="col" className="num">
                {t(GROUP_TEXT[g].short)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const vals = segValues(r, unit);
            return (
              <tr key={r.code} className={hi.has(r.code) ? 'is-home' : undefined}>
                <td className="num">{r.rank}</td>
                <th scope="row">
                  <span className="swatch" style={{ background: REGION_COLOR[r.region] }} aria-hidden="true" /> {countryName(r.code, lang)}
                </th>
                <td className="num">{formatNumber(r.total, lang)}</td>
                {vals.map((v, k) => (
                  <td key={TAX_GROUPS[k]} className="num">
                    {unit === 'gdp' ? formatNumber(v, lang) : formatShare(v / 100, lang)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
