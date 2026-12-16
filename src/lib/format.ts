import type { Lang } from '../catalog/types';
import { localeOf } from '../i18n/lang';

/** '2026-09-17' → '17 Sep 2026' / '17 вер. 2026 р.' (UTC, so the date never shifts by timezone). */
export function formatDate(iso: string, lang: Lang): string {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms)) return iso;
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(ms);
}

export function formatPeriod(period: { from: number; to: number }): string {
  return period.from === period.to ? String(period.from) : `${period.from}–${period.to}`;
}

export function formatNumber(value: number, lang: Lang): string {
  return new Intl.NumberFormat(localeOf(lang)).format(value);
}

// CHANGED (S2): chart formatters. One cached Intl formatter per (language, style).
const formatters = new Map<string, Intl.NumberFormat>();
function nf(lang: Lang, key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const id = `${lang}:${key}`;
  let f = formatters.get(id);
  if (!f) {
    f = new Intl.NumberFormat(localeOf(lang), options);
    formatters.set(id, f);
  }
  return f;
}

/** 27_720_700_000_000 → '$27.7tn' / '27,7 трлн $' (always 3 significant digits). */
export function formatUsdCompact(value: number, lang: Lang): string {
  return nf(lang, 'usd-compact', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    notation: 'compact',
    minimumSignificantDigits: 3, // '$2.30tn', not '$2.3tn' next to '$2.17tn'
    maximumSignificantDigits: 3,
  }).format(value);
}

/** Tables: exact to 0.1 bn, no unit (the column header names it) — 27_720_700_000_000 → '27,720.7'. */
export function formatUsdBillions(value: number, lang: Lang): string {
  return nf(lang, 'bn', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value / 1e9);
}

/** Axis ticks: fewer digits, same unit words. */
export function formatUsdTick(value: number, lang: Lang): string {
  return nf(lang, 'usd-tick', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

/** 0.2611 → '26.1%'; shares below 0.1 % keep two significant digits ('0.0042%'), never a bare '0%'. */
export function formatShare(ratio: number, lang: Lang): string {
  if (ratio > 0 && ratio < 0.001) {
    return nf(lang, 'pct-small', { style: 'percent', maximumSignificantDigits: 2 }).format(ratio);
  }
  return nf(lang, 'pct', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ratio);
}

// CHANGED (S3-gdp): per-capita views.
/** Tables: whole US$, no unit (the column header names it) — 86_170 → '86,170'. */
export function formatUsdWhole(value: number, lang: Lang): string {
  return nf(lang, 'whole', { maximumFractionDigits: 0 }).format(value);
}

/** Ratio to an average: 6.26 → '6.3×', 0.0157 → '0.016×' (two significant digits below 1, never '0×'). */
export function formatMultiple(ratio: number, lang: Lang): string {
  const f =
    ratio < 1
      ? nf(lang, 'mult-small', { maximumSignificantDigits: 2 })
      : nf(lang, 'mult', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${f.format(ratio)}×`;
}

// CHANGED (land-area, 2026-09-22): area formatters. Intl's sanctioned unit list has no area unit
// (no "square-kilometer"), so these format the number and append the symbol as plain text — the same
// approach the legacy page used, just without its emoji globe.
const KM2 = ' km²'; // non-breaking space, so the unit never wraps onto its own line

/** 17_098_242 → '17.1M km²' / '17,1 млн км²' (always 3 significant digits, like formatUsdCompact). */
export function formatAreaCompact(value: number, lang: Lang): string {
  return (
    nf(lang, 'area-compact', {
      notation: 'compact',
      minimumSignificantDigits: 3,
      maximumSignificantDigits: 3,
    }).format(value) + KM2
  );
}

/** Axis ticks: fewer digits, same unit. */
export function formatAreaTick(value: number, lang: Lang): string {
  return nf(lang, 'area-tick', { notation: 'compact', maximumFractionDigits: 1 }).format(value) + KM2;
}

/** Tables: exact whole km² — 17_098_242 → '17,098,242 km²'. */
export function formatAreaWhole(value: number, lang: Lang): string {
  return nf(lang, 'area-whole', { maximumFractionDigits: 0 }).format(value) + KM2;
}

// CHANGED (S3-rb): counts (population) and density. Compact counts use Intl's own unit words
// ('1.46bn' / '1,46 млрд'); density is people per km² of land, written with the unit as plain text.
/** 1_463_865_525 → '1.46bn' / '1,46 млрд' (always 3 significant digits, like formatUsdCompact). */
export function formatCountCompact(value: number, lang: Lang): string {
  return nf(lang, 'count-compact', {
    notation: 'compact',
    minimumSignificantDigits: 3,
    maximumSignificantDigits: 3,
  }).format(value);
}

/** Axis ticks: fewer digits. */
export function formatCountTick(value: number, lang: Lang): string {
  return nf(lang, 'count-tick', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** People per km²: 482.4 → '482/km²' / '482/км²', 3.17 → '3.2/km²' (one decimal below 10, never '0/km²'). */
export function formatDensity(value: number, lang: Lang): string {
  const f =
    value < 10
      ? nf(lang, 'density-small', { maximumFractionDigits: 1 })
      : nf(lang, 'density', { maximumFractionDigits: 0 });
  const text = f.format(value);
  return `${text === '0' ? `<${f.format(0.1)}` : text}${lang === 'uk' ? '/км²' : '/km²'}`;
}

/** Axis ticks for density. */
export function formatDensityTick(value: number, lang: Lang): string {
  return nf(lang, 'density-tick', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

// CHANGED (S3-rb): index scores printed to three decimals (the Global Peace Index publishes them so).
/** 1.81 → '1.810' / '1,810' — always three decimals, so equal-looking scores line up in tables. */
export function formatScore(value: number, lang: Lang): string {
  return nf(lang, 'score', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value);
}

/** 0.016 → '+0.016', −0.032 → '-0.032' (the locale's minus), 0 → '0.000': a sign on every non-zero change. */
export function formatScoreChange(value: number, lang: Lang): string {
  return nf(lang, 'score-change', { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: 'exceptZero' }).format(value);
}

// CHANGED (S3-re): real-estate-world — prices per m² and years of income.
/** Whole US$ with the symbol: 30_978.66 → '$30,979' / '30 979 $'. */
export function formatUsdPrice(value: number, lang: Lang): string {
  return nf(lang, 'usd-price', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(value);
}

/** Years to one decimal with the locale's plural: 11.4 → '11.4 years' / '11,4 року'; `short` → '11.4 yr' / '11,4 р.'. */
export function formatYears(value: number, lang: Lang, display: 'long' | 'short' = 'long'): string {
  return nf(lang, `years-${display}`, { style: 'unit', unit: 'year', unitDisplay: display, minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

// CHANGED (S3-re): real-estate-world — square metres a year of income buys; whole-percent axis ticks.
/** 7.93 → '7.9 m²' / '7,9 м²' (one decimal; a non-breaking space keeps the unit on the number's line). */
export function formatSquareMetres(value: number, lang: Lang): string {
  return nf(lang, 'm2', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value) + (lang === 'uk' ? ' м²' : ' m²');
}

/** Axis ticks in percent units: 100 → '100%', 1500 → '1,500%' / '1500%'. */
export function formatPercentTick(value: number, lang: Lang): string {
  return nf(lang, 'pct-tick', { style: 'percent', maximumFractionDigits: 0 }).format(value / 100);
}

// CHANGED (S3-oil): oil volumes. Thousand barrels a day (kb/d) are written in barrels with Intl's compact words;
// the unit is plain text ("b/d" / "б/д"), like the area and density formatters above.
/** Thousand barrels a day: 19_403.8 → '19.4M b/d' / '19,4 млн б/д', 284.8 → '285K b/d' (3 significant digits). */
export function formatKbd(kbd: number, lang: Lang): string {
  return (
    nf(lang, 'kbd', { notation: 'compact', minimumSignificantDigits: 3, maximumSignificantDigits: 3 }).format(kbd * 1000) +
    (lang === 'uk' ? ' б/д' : ' b/d')
  );
}

/** Axis ticks for kb/d: 20_000 → '20M' / '20 млн' (the axis title names the unit). */
export function formatKbdTick(kbd: number, lang: Lang): string {
  return nf(lang, 'kbd-tick', { notation: 'compact', maximumFractionDigits: 1 }).format(kbd * 1000);
}

/** Barrels per person a year: 21.64 → '21.6 bbl' / '21,6 бар.'; below 10 one decimal too, never '0'. */
export function formatBarrels(value: number, lang: Lang): string {
  return nf(lang, 'bbl', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value) + (lang === 'uk' ? ' бар.' : ' bbl');
}

/** Signed change as a percentage with one decimal: 0.0123 → '+1.2%', −0.78 → '−78.0%'; 0 → '0.0%'. */
export function formatChangePct(ratio: number, lang: Lang): string {
  return nf(lang, 'chg-pct', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(ratio);
}

// CHANGED (S3-el): electricity. Units are plain text after the number with a non-breaking space, like km² above.
/** Terawatt-hours: 10_086.9 → '10,087 TWh' / '10 087 ТВт·год', 300.72 → '300.7 TWh', 0.58 → '0.58 TWh'. */
export function formatTwh(value: number, lang: Lang): string {
  const digits = value >= 1000 ? 0 : value >= 10 ? 1 : 2;
  return nf(lang, `twh-${digits}`, { maximumFractionDigits: digits }).format(value) + (lang === 'uk' ? '\u00a0ТВт·год' : '\u00a0TWh');
}

/** Axis ticks in TWh: 10_000 → '10K' / '10 тис.' (the axis title names the unit). */
export function formatTwhTick(value: number, lang: Lang): string {
  return nf(lang, 'twh-tick', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** Megawatt-hours per person: 48.42 → '48.4 MWh' / '48,4 МВт·год'; below 1 two decimals ('0.02 MWh'). */
export function formatMwh(value: number, lang: Lang): string {
  const digits = value < 1 ? 2 : 1;
  return nf(lang, `mwh-${digits}`, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value) + (lang === 'uk' ? '\u00a0МВт·год' : '\u00a0MWh');
}

/** Grams of CO2 per kWh: 471.46 → '471 g/kWh' / '471 г/кВт·год'. */
export function formatGramsPerKwh(value: number, lang: Lang): string {
  return nf(lang, 'whole', { maximumFractionDigits: 0 }).format(value) + (lang === 'uk' ? '\u00a0г/кВт·год' : '\u00a0g/kWh');
}

// CHANGED (S3-ai1): AI models. Powers of ten with superscript digits (plain text, no markup).
const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
// Written as a char code: the agent's shell bridge turns a typed escape into the raw character (CLAUDE.md §12).
const NBSP = String.fromCharCode(0xa0);
const superscript = (n: number): string => (n < 0 ? '⁻' : '') + String(Math.abs(n)).replace(/\d/g, (d) => SUPERSCRIPT[Number(d)]!);

/** A power of ten: 26 → '10²⁶'. */
export function formatPowerOfTen(exponent: number): string {
  return `10${superscript(exponent)}`;
}

/** Floating-point operations: 3.8e26 → '3.8 × 10²⁶' / '3,8 × 10²⁶' (two significant digits; 1e27 → '1.0 × 10²⁷'). */
export function formatFlop(value: number, lang: Lang): string {
  let exp = Math.floor(Math.log10(value));
  let mantissa = Math.round((value / 10 ** exp) * 10) / 10;
  if (mantissa >= 10) {
    mantissa /= 10;
    exp += 1;
  }
  return `${nf(lang, 'mantissa', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(mantissa)}${NBSP}×${NBSP}${formatPowerOfTen(exp)}`;
}

/** A month: '2024-07' → 'Jul 2024' / 'лип. 2024 р.' (UTC). */
export function formatMonth(month: string, lang: Lang): string {
  const ms = Date.parse(`${month}-01T00:00:00Z`);
  if (Number.isNaN(ms)) return month;
  return new Intl.DateTimeFormat(localeOf(lang), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(ms);
}

// CHANGED (S3-ai2): ai-models — days at No. 1 and user counts.
/** Whole days with the locale's plural: 501 → '501 days' / '501 день', 222 → '222 дні', 38 → '38 днів'. */
export function formatDays(value: number, lang: Lang): string {
  return nf(lang, 'days', { style: 'unit', unit: 'day', unitDisplay: 'long', maximumFractionDigits: 0 }).format(value);
}

/** People: 1.2e9 → '1.2 billion' / '1,2 млрд'; 450e6 → '450 million' / '450 млн' (up to two significant digits). */
export function formatPeople(value: number, lang: Lang): string {
  return nf(lang, 'people', { notation: 'compact', compactDisplay: lang === 'uk' ? 'short' : 'long', maximumSignificantDigits: 3 }).format(value);
}

// CHANGED (S3-tx): taxes — statutory rates and UAH billions.
/** A rate already in percent, as the law writes it: 18 → '18%', 12.5 → '12.5%', 36.13 → '36.13%' / '36,13 %'. */
export function formatRate(value: number, lang: Lang): string {
  return nf(lang, 'rate', { style: 'percent', maximumFractionDigits: 2 }).format(value / 100);
}

/** Billions of hryvnias: 2520.34 → 'UAH 2,520.3 bn' / '2 520,3 млрд грн'. */
export function formatUahBn(value: number, lang: Lang): string {
  const n = nf(lang, 'uah-bn1', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  return lang === 'uk' ? `${n}\u00a0млрд грн` : `UAH\u00a0${n}\u00a0bn`;
}

/** Percentage points with a sign: 1.79 → '+1.8 pp' / '+1,8 в. п.'. */
export function formatPp(value: number, lang: Lang): string {
  const n = nf(lang, 'pp', { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(value);
  return lang === 'uk' ? `${n}\u00a0в.\u00a0п.` : `${n}\u00a0pp`;
}
