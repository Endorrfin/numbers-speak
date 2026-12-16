// budget.tsx — CHANGED (S3-tx): angle E, Ukraine's consolidated budget (Ministry of Finance, data.gov.ua): taxes by kind
// per year (2021–2025 + the current partial year), and what covers spending — taxes, non-tax revenue, grants and the
// deficit — with defence beside it. Nominal hryvnias; ESV (pension contributions) is outside the consolidated budget.
import { useMemo } from 'react';
import { StackedRows } from '../../charts/StackedRows';
import type { SrSpec } from '../../charts/renderStackedRows';
import { TAX_COLOR } from '../../charts/palette';
import { localeOf, useLang } from '../../i18n/lang';
import type { Lang } from '../../i18n/lang';
import { fill, ui } from '../../i18n/ui';
import { formatChangePct, formatNumber, formatShare, formatUahBn } from '../../lib/format';
import { dataUrl, useDataset } from '../../lib/useDataset';
import { Credit, DataState, Facts, KeyList, Lead } from './common';
import type { AngleProps } from './common';
import { BUDGET_TAXES, COVER_PARTS, FILES, fullYears, parseBudget, partialPair } from './data';
import type { BudgetDataset, BudgetTax, BudgetYear, CoverPart } from './data';
import { BUDGET_TAX_TEXT, COVER_TEXT, txt as shared } from './text';

type L = { en: string; uk: string };
type T = (v: L) => string;

const parse = (json: unknown): BudgetDataset => parseBudget(json, FILES.budget);

/** Six colour groups for nine taxes (six validated marks); the tooltip and the table keep all nine. */
const TAX_KINDS = ['vat', 'pit', 'cit', 'excise', 'resources', 'other'] as const;
type TaxKind = (typeof TAX_KINDS)[number];
const KIND_OF: Record<BudgetTax, TaxKind> = {
  vatImport: 'vat',
  vatDomestic: 'vat',
  pit: 'pit',
  cit: 'cit',
  excise: 'excise',
  duty: 'excise',
  rent: 'resources',
  local: 'resources',
  otherTax: 'other',
};
const KIND_COLOR: Record<TaxKind, string> = {
  vat: TAX_COLOR.goods,
  pit: TAX_COLOR.income,
  cit: TAX_COLOR.employer,
  excise: TAX_COLOR.social,
  resources: TAX_COLOR.property,
  other: TAX_COLOR.other,
};
const COVER_COLOR: Record<CoverPart, string> = {
  tax: TAX_COLOR.income,
  nontax: TAX_COLOR.property,
  grants: TAX_COLOR.employer,
  deficit: TAX_COLOR.other,
};

const txt = {
  kind: {
    vat: { en: 'VAT (on imports and domestic, net of refunds)', uk: 'ПДВ (з імпорту і внутрішній, мінус відшкодування)' },
    pit: { en: 'Personal income tax & military levy', uk: 'ПДФО і військовий збір' },
    cit: { en: 'Corporate profit tax', uk: 'Податок на прибуток' },
    excise: { en: 'Excise & import duty', uk: 'Акцизи й ввізне мито' },
    resources: { en: 'Rent & local taxes', uk: 'Рента й місцеві податки' },
    other: { en: 'Other taxes', uk: 'Інші податки' },
  },
  period: { en: '{year}, January–{month}', uk: '{year}, січень–{month}' },
  taxesTitle: { en: 'Tax revenue by kind, UAH bn', uk: 'Податкові надходження за видами, млрд грн' },
  coverTitle: { en: 'What covered spending, UAH bn', uk: 'Чим покрито видатки, млрд грн' },
  taxesLabel: { en: 'Stacked bar chart: tax revenue of Ukraine’s consolidated budget by kind, billions of hryvnias: {rows}.', uk: 'Стовпчикова діаграма з накопиченням: податкові надходження зведеного бюджету України за видами, млрд грн: {rows}.' },
  coverLabel: {
    en: 'Stacked bar chart: spending of Ukraine’s consolidated budget split into what covered it — taxes, non-tax revenue, grants, deficit — billions of hryvnias: {rows}.',
    uk: 'Стовпчикова діаграма з накопиченням: видатки зведеного бюджету України за джерелами покриття — податки, неподаткові надходження, гранти, дефіцит, млрд грн: {rows}.',
  },
  coverValue: { en: '{total} · taxes {share}', uk: '{total} · податки {share}' },
  defenceSub: { en: 'defence {v}', uk: 'оборона {v}' },
  status: { en: 'Consolidated budget, {from}–{to}: {n} periods', uk: 'Зведений бюджет, {from}–{to}: {n} періодів' },
  lead: {
    en: 'In {year} taxes brought {tax}; spending was {spending}, defence alone {defence} — {cmp}. Taxes covered {cover} of spending ({y0}: {cover0}).',
    uk: 'У {year} році податки дали {tax}; видатки — {spending}, з них оборона {defence} — {cmp}. Податки покрили {cover} видатків ({y0}: {cover0}).',
  },
  more: { en: 'more than all taxes', uk: 'більше за всі податки' },
  less: { en: 'less than all taxes', uk: 'менше за всі податки' },
  factPit: {
    en: 'Personal income tax and military levy: {a} → {b} in {year} ({g}); the levy has been 5 % of wages since 1 December 2024.',
    uk: 'ПДФО і військовий збір: {a} → {b} у {year} році ({g}); військовий збір — 5 % зарплати з 1 грудня 2024 року.',
  },
  factVat: {
    en: '{year}: VAT on imports brought {imp}, VAT on domestic sales after refunds {dom}.',
    uk: '{year}: ПДВ з імпорту дав {imp}, ПДВ з вироблених в Україні товарів після відшкодування — {dom}.',
  },
  factPartial: {
    en: '{period}: taxes {tax} ({g} against the same months of {prev}), grants {grants} (a year earlier {grants0}).',
    uk: '{period}: податки {tax} ({g} до тих самих місяців {prev} року), гранти {grants} (роком раніше {grants0}).',
  },
  tipTotal: { en: 'All taxes', uk: 'Усі податки' },
  tipSpending: { en: 'Spending', uk: 'Видатки' },
  tipDefence: { en: 'of which defence', uk: 'з них оборона' },
  colLine: { en: 'UAH bn', uk: 'млрд грн' },
  rowTax: { en: 'Tax revenue', uk: 'Податкові надходження' },
  rowRevenue: { en: 'All revenue', uk: 'Усі доходи' },
  rowSpending: { en: 'Spending', uk: 'Видатки' },
  rowDefence: { en: 'Defence', uk: 'Оборона' },
  rowCover: { en: 'Taxes ÷ spending', uk: 'Податки ÷ видатки' },
  tableCaption: { en: 'Ukraine’s consolidated budget, UAH bn', uk: 'Зведений бюджет України, млрд грн' },
  note: {
    en: 'Consolidated budget = the state budget + local budgets, cash execution as the Ministry of Finance reports it; nominal hryvnias (prices rose over these years). Pension contributions (ESV) go to the Pension Fund and are not in it. Deficit = spending − revenue; it was covered by borrowing. Grants = official transfers from the EU, foreign governments and international organisations.',
    uk: 'Зведений бюджет = державний + місцеві бюджети, касове виконання за даними Мінфіну; номінальні гривні (ціни за ці роки зросли). ЄСВ іде до Пенсійного фонду і сюди не входить. Дефіцит = видатки − доходи; його покрито запозиченнями. Гранти = офіційні трансферти від ЄС, урядів іноземних держав і міжнародних організацій.',
  },
} as const;

const monthName = (m: number, lang: Lang): string => new Intl.DateTimeFormat(localeOf(lang), { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, m - 1, 1));
const periodLabel = (y: BudgetYear, lang: Lang, t: T): string => (y.months === 12 ? String(y.year) : fill(t(txt.period), { year: y.year, month: monthName(y.months, lang) }));

function kinds(y: BudgetYear): Record<TaxKind, number> {
  const out = Object.fromEntries(TAX_KINDS.map((k) => [k, 0])) as Record<TaxKind, number>;
  for (const b of BUDGET_TAXES) out[KIND_OF[b]] += y.taxes[b];
  return out;
}

export function BudgetAngle({ settings }: AngleProps) {
  const state = useDataset(dataUrl('taxes', FILES.budget), parse);
  if (state.status !== 'ready') return <DataState status={state.status} retry={state.status === 'error' ? state.retry : undefined} />;
  return <BudgetView ds={state.data} table={settings.view === 'table'} />;
}

function BudgetView({ ds, table }: { ds: BudgetDataset; table: boolean }) {
  const { t, lang } = useLang();
  const full = useMemo(() => fullYears(ds), [ds]);
  const pair = useMemo(() => partialPair(ds), [ds]);
  const shown = useMemo(() => (pair ? [...full, pair.now] : full), [full, pair]);
  const bn = (v: number): string => formatUahBn(v, lang);

  const taxSpec = useMemo<SrSpec>(
    () => ({
      rows: shown.map((y) => {
        const k = kinds(y);
        return {
          key: `${y.year}-${y.months}`,
          label: periodLabel(y, lang, t),
          segments: TAX_KINDS.map((kind) => ({ key: kind, value: k[kind], color: KIND_COLOR[kind] })),
          valueLabel: formatUahBn(y.lines.tax, lang),
          tooltip: {
            title: periodLabel(y, lang, t),
            lines: [
              ...BUDGET_TAXES.map((b) => ({ label: t(BUDGET_TAX_TEXT[b]), value: formatUahBn(y.taxes[b], lang), color: KIND_COLOR[KIND_OF[b]] })),
              { label: t(txt.tipTotal), value: formatUahBn(y.lines.tax, lang) },
            ],
          },
        };
      }),
    }),
    [shown, lang, t],
  );
  const coverSpec = useMemo<SrSpec>(
    () => ({
      rows: shown.map((y) => ({
        key: `${y.year}-${y.months}`,
        label: periodLabel(y, lang, t),
        sublabel: fill(t(txt.defenceSub), { v: formatUahBn(y.lines.defence, lang) }),
        segments: COVER_PARTS.map((p) => ({ key: p, value: y.cover[p], color: COVER_COLOR[p] })),
        valueLabel: fill(t(txt.coverValue), { total: formatUahBn(y.lines.spending, lang), share: formatShare(y.taxCover, lang) }),
        tooltip: {
          title: periodLabel(y, lang, t),
          lines: [
            ...COVER_PARTS.map((p) => ({ label: t(COVER_TEXT[p]), value: formatUahBn(y.cover[p], lang), color: COVER_COLOR[p] })),
            { label: t(txt.tipSpending), value: formatUahBn(y.lines.spending, lang) },
            { label: t(txt.tipDefence), value: formatUahBn(y.lines.defence, lang) },
          ],
        },
      })),
    }),
    [shown, lang, t],
  );

  const last = full.at(-1)!;
  const first = full[0]!;
  const prev = full.at(-2);
  const lead = fill(t(txt.lead), {
    year: last.year,
    tax: bn(last.lines.tax),
    spending: bn(last.lines.spending),
    defence: bn(last.lines.defence),
    cmp: t(last.lines.defence > last.lines.tax ? txt.more : txt.less),
    cover: formatShare(last.taxCover, lang),
    y0: first.year,
    cover0: formatShare(first.taxCover, lang),
  });
  const facts: string[] = [];
  if (prev) facts.push(fill(t(txt.factPit), { g: formatChangePct(last.lines.pit / prev.lines.pit - 1, lang), year: last.year, a: bn(prev.lines.pit), b: bn(last.lines.pit) }));
  facts.push(fill(t(txt.factVat), { year: last.year, imp: bn(last.lines.vatImport), dom: bn(last.lines.vatDomestic) }));
  if (pair) {
    facts.push(
      fill(t(txt.factPartial), {
        period: periodLabel(pair.now, lang, t),
        tax: bn(pair.now.lines.tax),
        g: formatChangePct(pair.now.lines.tax / pair.before.lines.tax - 1, lang),
        prev: pair.before.year,
        grants: bn(pair.now.lines.grants),
        grants0: bn(pair.before.lines.grants),
      }),
    );
  }

  return (
    <>
      <Lead text={lead} />
      <p className="viz-status" aria-live="polite">
        {fill(t(txt.status), { from: shown[0]!.year, to: shown.at(-1)!.year, n: shown.length })}
      </p>
      {table ? (
        <BudgetTable years={shown} />
      ) : (
        <>
          <section className="race-share">
            <h3 className="race-share-title">{t(txt.taxesTitle)}</h3>
            <KeyList label={t(ui.legend)} items={TAX_KINDS.map((k) => ({ name: t(txt.kind[k]), color: KIND_COLOR[k] }))} />
            <StackedRows spec={taxSpec} label={fill(t(txt.taxesLabel), { rows: shown.map((y) => `${periodLabel(y, lang, t)} ${bn(y.lines.tax)}`).join('; ') })} />
          </section>
          <section className="race-share">
            <h3 className="race-share-title">{t(txt.coverTitle)}</h3>
            <KeyList label={t(ui.legend)} items={COVER_PARTS.map((p) => ({ name: t(COVER_TEXT[p]), color: COVER_COLOR[p] }))} />
            <StackedRows
              spec={coverSpec}
              label={fill(t(txt.coverLabel), { rows: shown.map((y) => `${periodLabel(y, lang, t)} ${bn(y.lines.spending)}, ${formatShare(y.taxCover, lang)}`).join('; ') })}
            />
          </section>
        </>
      )}
      <Facts items={facts} />
      <p className="chart-note muted">{t(txt.note)}</p>
      <Credit text={t(shared.creditMof)} date={ds.retrieved} />
    </>
  );
}

function BudgetTable({ years }: { years: readonly BudgetYear[] }) {
  const { t, lang } = useLang();
  const n = (v: number): string => formatNumber(Math.round(v * 10) / 10, lang);
  const lines: { key: string; label: string; value: (y: BudgetYear) => string; strong?: boolean }[] = [
    ...BUDGET_TAXES.map((b) => ({ key: b, label: t(BUDGET_TAX_TEXT[b]), value: (y: BudgetYear) => n(y.taxes[b]) })),
    { key: 'tax', label: t(txt.rowTax), value: (y) => n(y.lines.tax), strong: true },
    ...COVER_PARTS.filter((p) => p !== 'tax').map((p) => ({ key: p, label: t(COVER_TEXT[p]), value: (y: BudgetYear) => n(y.cover[p]) })),
    { key: 'revenue', label: t(txt.rowRevenue), value: (y) => n(y.lines.revenue) },
    { key: 'spending', label: t(txt.rowSpending), value: (y) => n(y.lines.spending), strong: true },
    { key: 'defence', label: t(txt.rowDefence), value: (y) => n(y.lines.defence) },
    { key: 'cover', label: t(txt.rowCover), value: (y) => formatShare(y.taxCover, lang) },
  ];
  return (
    <div className="table-wrap">
      <table className="data-table">
        <caption>{t(txt.tableCaption)}</caption>
        <thead>
          <tr>
            <th scope="col">{t(txt.colLine)}</th>
            {years.map((y) => (
              <th key={`${y.year}-${y.months}`} scope="col" className="num">
                {periodLabel(y, lang, t)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key}>
              <th scope="row">{l.strong ? <strong>{l.label}</strong> : l.label}</th>
              {years.map((y) => (
                <td key={`${y.year}-${y.months}`} className="num">
                  {l.value(y)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
