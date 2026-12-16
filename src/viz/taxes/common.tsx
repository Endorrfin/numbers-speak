// common.tsx — CHANGED (S3-tx): pieces the five angles share — props, loading / error state, the ranking frame of the
// country rankings (order, region filter, Pager, countries in focus, status line, region legend), the headline and
// “Did you know” blocks, the order switch, key lists and credits.
import { useId } from 'react';
import type { ReactNode } from 'react';
import { REGION_COLOR } from '../../charts/palette';
import { CountryFocus } from '../../components/viz/CountryFocus';
import { Pager } from '../../components/viz/Pager';
import { useLang } from '../../i18n/lang';
import { fill, ui } from '../../i18n/ui';
import { formatDate } from '../../lib/format';
import { REGIONS, REGION_LABELS } from '../../lib/regions';
import type { Region } from '../../lib/regions';
import { ORDERS } from './data';
import type { Order } from './data';
import type { Ranked, RankingView } from './ranking';
import { PAGE_SIZE } from './state';
import type { TaxesState } from './state';
import { txt } from './text';

export type AngleProps = { settings: TaxesState; update: (patch: Partial<TaxesState>) => void };

/** Loading and error states shared by the angles (the same markup as the other entries). */
export function DataState({ status, retry }: { status: 'loading' | 'error'; retry?: () => void }) {
  const { t } = useLang();
  if (status === 'loading') return <p className="muted stage-loading">{t(ui.loading)}</p>;
  return (
    <div className="notice notice-warn load-error" role="alert">
      <p>{t(ui.dataLoadError)}</p>
      <button type="button" className="btn btn-ghost" onClick={retry}>
        {t(ui.retry)}
      </button>
    </div>
  );
}

/** One headline sentence over an angle (a Ukrainian sentence that ends in “р.” gets no second stop). */
export function Lead({ text }: { text: string }) {
  return <p className="angle-lead">{text.replace(/\.\.$/, '.')}</p>;
}

/** Two or three facts under the chart, each computed from the data. */
export function Facts({ items }: { items: readonly string[] }) {
  const { t } = useLang();
  const id = useId();
  if (!items.length) return null;
  return (
    <section className="angle-facts" aria-labelledby={id}>
      <h3 id={id}>{t(txt.factsTitle)}</h3>
      <ul>
        {items.map((f) => (
          <li key={f}>{f.replace(/\.\.$/, '.')}</li>
        ))}
      </ul>
    </section>
  );
}

/** Highest / lowest first. */
export function OrderSwitch({ order, onOrder }: { order: Order; onOrder: (o: Order) => void }) {
  const { t } = useLang();
  const base = useId();
  return (
    <div className="field field-auto">
      <span className="field-label" id={`${base}-order`}>
        {t(txt.order)}
      </span>
      <div className="segmented" role="radiogroup" aria-labelledby={`${base}-order`}>
        {ORDERS.map((o) => (
          <label key={o} className={order === o ? 'is-on' : undefined}>
            <input type="radio" name={`${base}-order`} value={o} checked={order === o} onChange={() => onOrder(o)} />
            {t(o === 'highest' ? txt.highest : txt.lowest)}
          </label>
        ))}
      </div>
    </div>
  );
}

type FrameProps<T extends Ranked> = AngleProps & {
  ranked: readonly T[];
  view: RankingView<T>;
  /** Text after the range in the status line. */
  summary: string;
  chart: ReactNode;
  table: ReactNode;
  /** Text after a highlighted country's Finder button (the value). */
  detail: (row: T) => string;
  /** Name of the chart's dashed reference line, for the legend. */
  refKey?: string;
};

/** Controls, Finder, status line, chart or table, region legend — the frame of the two paged rankings (A, D). */
export function RankingFrame<T extends Ranked>({ settings, update, ranked, view, summary, chart, table, detail, refKey }: FrameProps<T>) {
  const { t } = useLang();
  const base = useId();
  return (
    <>
      <div className="controls" role="group" aria-label={t(ui.chartSettings)}>
        <OrderSwitch order={settings.order} onOrder={(o) => update({ order: o, page: 1 })} />
        <div className="field">
          <label htmlFor={`${base}-region`}>{t(ui.region)}</label>
          <select id={`${base}-region`} value={settings.region} onChange={(e) => update({ region: e.target.value as Region | 'all', page: 1 })}>
            <option value="all">{t(ui.allRegions)}</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {t(REGION_LABELS[r])}
              </option>
            ))}
          </select>
        </div>
        {settings.view === 'chart' && <Pager id={`${base}-page`} page={view.page} size={PAGE_SIZE} onPage={(p) => update({ page: p })} />}
      </div>

      <CountryFocus
        codes={view.focus}
        all={ranked}
        filtered={view.filtered}
        region={settings.region}
        size={PAGE_SIZE}
        rankOf={(r) => r.rank}
        detail={detail}
        onFocus={(f) => update({ focus: f })}
        onJump={(to) => update({ ...to, view: 'chart' })}
      />

      <p className="viz-status" aria-live="polite">
        {settings.view === 'chart'
          ? fill(t(ui.showingRange), { from: view.page.from, to: view.page.to, total: view.page.total })
          : fill(t(ui.showingAll), { total: view.filtered.length })}
        {summary && ` · ${summary}`}
      </p>

      {settings.view === 'chart' ? chart : table}

      <RegionLegend
        region={settings.region}
        onRegion={(r) => update({ region: r, page: 1 })}
        extra={
          settings.view === 'chart' && refKey ? (
            <li>
              <span className="legend-item">
                <span className="key-dash" aria-hidden="true" />
                {refKey}
              </span>
            </li>
          ) : null
        }
      />
    </>
  );
}

export function RegionLegend({ region, onRegion, extra }: { region: Region | 'all'; onRegion: (r: Region | 'all') => void; extra?: ReactNode }) {
  const { t } = useLang();
  return (
    <ul className="legend" aria-label={t(ui.legend)}>
      {REGIONS.map((r) => {
        const on = region === r;
        return (
          <li key={r}>
            <button type="button" className="legend-item" aria-pressed={on} onClick={() => onRegion(on ? 'all' : r)}>
              <span className="swatch" style={{ background: REGION_COLOR[r] }} aria-hidden="true" />
              {t(REGION_LABELS[r])}
            </button>
          </li>
        );
      })}
      {extra}
    </ul>
  );
}

/** A static key: colour swatch (or a dashed line) → name. */
export function KeyList({ items, label }: { items: readonly { name: string; color?: string; dash?: boolean }[]; label: string }) {
  return (
    <ul className="key-list" aria-label={label}>
      {items.map((i) => (
        <li key={i.name}>
          {i.dash ? <span className="key-dash" aria-hidden="true" /> : <span className="swatch" style={{ background: i.color }} aria-hidden="true" />}
          {i.name}
        </li>
      ))}
    </ul>
  );
}

export function Credit({ text, date }: { text: string; date: string }) {
  const { lang } = useLang();
  return <p className="chart-note muted">{fill(text, { date: formatDate(date, lang) })}</p>;
}
