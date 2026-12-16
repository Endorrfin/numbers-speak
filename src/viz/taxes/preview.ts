// preview.ts — CHANGED (S3-tx): the gallery card preview, built from this entry's own data at build time
// (scripts/gen-previews.ts). Key figure (owner's pick, 2026-12-16): how many jurisdictions have no corporate tax.
// Marks: the two highest rates and the two lowest by rank (never by a code).
import type { CardPreview, PreviewSource } from '../../catalog/preview';
import { argNum, extremeRows, num, regionTone } from '../../catalog/previewKit';
import { FILES, parseCorporate, rankCorporate, zeroRate } from './data';
import type { CorporateDataset } from './data';

export const previewSource: PreviewSource<CorporateDataset> = { file: FILES.corporate, parse: (json) => parseCorporate(json) };

export function preview(dataset: CorporateDataset): CardPreview {
  const ranked = rankCorporate(dataset, 'highest');
  return {
    key: {
      value: num(zeroRate(dataset).length, 'int'),
      label: { en: 'of {n} jurisdictions have no corporate tax, {year}', uk: 'з {n} юрисдикцій без податку на прибуток, {year}' },
      args: { n: argNum(ranked.length, 'int'), year: argNum(dataset.year, 'year') },
    },
    marks: extremeRows(
      ranked.map((r) => ({ code: r.code, value: r.rate / 100, tone: regionTone(r.region) })),
      2,
      'pct1',
      [0, ranked[0]!.rate / 100],
    ),
  };
}
