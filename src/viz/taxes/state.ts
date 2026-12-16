// state.ts — CHANGED (S3-tx): the taxes page's URL state (pure; unit-tested). One query string for five angles:
//   ?show=burden|mix|wage|corporate|budget  (burden = default)
//   burden:    ?order=lowest · ?region= · ?page= · ?focus= (lib/focus.ts; absent = Ukraine)
//   mix:       ?unit=share · ?focus=
//   wage:      ?focus=
//   corporate: ?order=lowest · ?region= · ?page= · ?focus=
//   every angle: ?view=table
// Unknown values fall back to defaults and defaults are omitted, so every view has one canonical link; parameters of
// other angles are dropped from the link.
import type { VizParams } from '../../catalog/types';
import { focusParam, parseFocus } from '../../lib/focus';
import { parsePage } from '../../lib/paginate';
import { isRegion } from '../../lib/regions';
import type { Region } from '../../lib/regions';
import { ORDERS } from './data';
import type { Order } from './data';

export const SHOWS = ['burden', 'mix', 'wage', 'corporate', 'budget'] as const;
export type Show = (typeof SHOWS)[number];
export const UNITS = ['gdp', 'share'] as const;
export type Unit = (typeof UNITS)[number];
export type View = 'chart' | 'table';

export const PAGE_SIZE = 15;

export type TaxesState = {
  show: Show;
  order: Order;
  unit: Unit;
  region: Region | 'all';
  page: number;
  view: View;
  /** null = default (Ukraine), [] = none (lib/focus.ts). */
  focus: string[] | null;
};

const of = <T extends string>(list: readonly T[], v: string | undefined): T => ((list as readonly string[]).includes(v ?? '') ? (v as T) : list[0]!);

export function parseTaxesState(params: VizParams): TaxesState {
  return {
    show: of(SHOWS, params.show),
    order: of(ORDERS, params.order),
    unit: of(UNITS, params.unit),
    region: isRegion(params.region) ? params.region : 'all',
    page: parsePage(params.page),
    view: params.view === 'table' ? 'table' : 'chart',
    focus: parseFocus(params.focus),
  };
}

type Param = 'order' | 'unit' | 'region' | 'page' | 'focus';
const USES: Record<Show, readonly Param[]> = {
  burden: ['order', 'region', 'page', 'focus'],
  mix: ['unit', 'focus'],
  wage: ['focus'],
  corporate: ['order', 'region', 'page', 'focus'],
  budget: [],
};

export function toTaxesParams(state: TaxesState): VizParams {
  const out: Record<string, string> = {};
  const uses = USES[state.show];
  if (state.show !== 'burden') out.show = state.show;
  if (uses.includes('order') && state.order !== ORDERS[0]) out.order = state.order;
  if (uses.includes('unit') && state.unit !== UNITS[0]) out.unit = state.unit;
  if (uses.includes('region') && state.region !== 'all') out.region = state.region;
  if (uses.includes('page') && state.page > 1) out.page = String(state.page);
  if (uses.includes('focus')) {
    const focus = focusParam(state.focus);
    if (focus) out.focus = focus;
  }
  if (state.view !== 'chart') out.view = state.view;
  return out;
}

/** Switching angles keeps the view and the highlight, and starts the new angle at its defaults. */
export const switchShow = (state: TaxesState, show: Show): TaxesState => ({ ...state, show, order: ORDERS[0], unit: UNITS[0], page: 1, region: 'all' });
