// facts.ts — CHANGED (S3-tx): this entry's rankings for the country profile (scripts/gen-facts.ts → country-facts.json).
import type { FactTable, ReadData } from '../../catalog/facts';
import { rowsOf } from '../../catalog/factKit';
import { FILES, parseCorporate, parseRevenue, parseWages, rankCorporate, rankRevenue, rankWages } from './data';
import meta from './meta';
import { PAGE_SIZE } from './state';

export function facts(read: ReadData): FactTable[] {
  const revenue = parseRevenue(read(meta.id, FILES.revenue));
  const wages = parseWages(read(meta.id, FILES.wages));
  const corporate = parseCorporate(read(meta.id, FILES.corporate));
  const wageRows = rankWages(wages);
  return [
    {
      id: 'tax-revenue',
      entry: meta.id,
      group: 'economy',
      label: { en: 'Tax revenue, % of GDP', uk: 'Податки, % ВВП' },
      first: { en: '#1 = highest share', uk: '№1 = найбільша частка' },
      format: 'percent',
      year: revenue.year,
      link: {},
      pageSize: PAGE_SIZE,
      rows: rowsOf(rankRevenue(revenue, 'highest')),
    },
    {
      id: 'tax-wedge',
      entry: meta.id,
      group: 'economy',
      label: { en: 'Tax on the average wage (Ukraine: our calculation, OECD method)', uk: 'Податок на середню зарплату (Україна: наш розрахунок за методом OECD)' },
      first: { en: '#1 = highest share of labour costs', uk: '№1 = найбільша частка вартості праці' },
      format: 'percent',
      year: wages.year,
      link: { show: 'wage' },
      pageSize: Math.max(PAGE_SIZE, wageRows.length),
      rows: rowsOf(wageRows),
    },
    {
      id: 'corporate-tax',
      entry: meta.id,
      group: 'economy',
      label: { en: 'Corporate income tax rate', uk: 'Ставка податку на прибуток' },
      first: { en: '#1 = highest rate', uk: '№1 = найвища ставка' },
      format: 'percent',
      year: corporate.year,
      link: { show: 'corporate' },
      pageSize: PAGE_SIZE,
      rows: rowsOf(rankCorporate(corporate, 'highest')),
    },
  ];
}
