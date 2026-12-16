// taxes — CHANGED (S3-tx): how much the state takes, what taxes are made of, the tax on a wage, on company profits, and
// Ukraine's budget. Layers: data.ts (contract, parsers, derivations) → state.ts (URL state) → this shell (angle tabs,
// view switch) → one component per angle. Each angle loads only the files it draws.
import { useCallback, useId, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { VizBodyProps } from '../../catalog/types';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import { BudgetAngle } from './budget';
import { BurdenAngle } from './burden';
import { CorporateAngle } from './corporate';
import { MixAngle } from './mix';
import { WageAngle } from './wage';
import { SHOWS, parseTaxesState, switchShow, toTaxesParams } from './state';
import type { Show, TaxesState } from './state';
import { SHOW_TEXT, txt } from './text';

export default function Taxes({ params, setParams }: VizBodyProps) {
  const { t } = useLang();
  const base = useId();
  const settings = useMemo(() => parseTaxesState(params), [params]);
  const update = useCallback((patch: Partial<TaxesState>) => setParams(toTaxesParams({ ...settings, ...patch })), [settings, setParams]);
  const show = (s: Show): void => setParams(toTaxesParams(switchShow(settings, s)));

  const angles: Record<Show, ReactNode> = {
    burden: <BurdenAngle settings={settings} update={update} />,
    mix: <MixAngle settings={settings} update={update} />,
    wage: <WageAngle settings={settings} update={update} />,
    corporate: <CorporateAngle settings={settings} update={update} />,
    budget: <BudgetAngle settings={settings} update={update} />,
  };

  return (
    <div className="viz-body">
      <div className="controls" role="group" aria-label={t(txt.angles)}>
        <div className="field field-subtabs">
          <span className="field-label" id={`${base}-show`}>
            {t(txt.angle)}
          </span>
          <div className="subtabs" role="radiogroup" aria-labelledby={`${base}-show`}>
            {SHOWS.map((s) => (
              <label key={s} className={settings.show === s ? 'is-on' : undefined}>
                <input type="radio" name={`${base}-show`} value={s} checked={settings.show === s} onChange={() => show(s)} />
                <span className="subtab-key" aria-hidden="true">
                  {SHOW_TEXT[s].key}
                </span>
                {t(SHOW_TEXT[s].tab)}
              </label>
            ))}
          </div>
        </div>
        <div className="field field-auto">
          <span className="field-label" id={`${base}-view`}>
            {t(ui.view)}
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby={`${base}-view`}>
            {(['chart', 'table'] as const).map((v) => (
              <label key={v} className={settings.view === v ? 'is-on' : undefined}>
                <input type="radio" name={`${base}-view`} value={v} checked={settings.view === v} onChange={() => update({ view: v })} />
                {t(v === 'chart' ? ui.viewChart : ui.viewTable)}
              </label>
            ))}
          </div>
        </div>
      </div>
      <p className="show-intro">{t(SHOW_TEXT[settings.show].intro)}</p>
      {angles[settings.show]}
    </div>
  );
}
