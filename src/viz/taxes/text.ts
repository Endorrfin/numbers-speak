// text.ts — CHANGED (S3-tx): the taxes page's shared words (angle tabs, intros, kinds of tax, credits). Each angle keeps
// its own strings next to its markup; only what two or more angles use lives here. Counts and ranks only — no verdicts.
import type { Localized } from '../../catalog/types';
import type { BudgetTax, CoverPart, TaxGroup, WedgePart } from './data';
import type { Show } from './state';

export const txt = {
  angle: { en: 'Angle', uk: 'Погляд' },
  angles: { en: 'Angles on the data', uk: 'Погляди на дані' },
  order: { en: 'Order', uk: 'Порядок' },
  highest: { en: 'Highest first', uk: 'Найвищі спершу' },
  lowest: { en: 'Lowest first', uk: 'Найнижчі спершу' },
  factsTitle: { en: 'Did you know', uk: 'Цікаво' },
  tipRank: { en: 'Rank: {rank} of {total}', uk: 'Місце: {rank} з {total}' },
  tipRegion: { en: 'Region: {region}', uk: 'Регіон: {region}' },
  oecdAverage: { en: 'OECD average', uk: 'Середнє OECD' },
  creditOecd: {
    en: 'Data: OECD, {dataset} (CC BY 4.0), downloaded {date}.',
    uk: 'Дані: OECD, {dataset} (CC BY 4.0), завантажено {date}.',
  },
  creditTf: {
    en: 'Data: Tax Foundation, Corporate Tax Rates around the World, 2026 (quoted with attribution), downloaded {date}.',
    uk: 'Дані: Tax Foundation, Corporate Tax Rates around the World, 2026 (цитовано з посиланням), завантажено {date}.',
  },
  creditMof: {
    en: 'Data: Ministry of Finance of Ukraine, consolidated budget execution, data.gov.ua (CC BY), downloaded {date}.',
    uk: 'Дані: Міністерство фінансів України, виконання зведеного бюджету, data.gov.ua (CC BY), завантажено {date}.',
  },
  revenueDataset: { en: 'Global Revenue Statistics', uk: 'Global Revenue Statistics' },
  wagesDataset: { en: 'Taxing Wages 2026', uk: 'Taxing Wages 2026' },
} as const satisfies Record<string, Localized>;

export const GROUP_TEXT: Record<TaxGroup, { name: Localized; short: Localized }> = {
  income: { name: { en: 'Income & profits', uk: 'На доходи й прибуток' }, short: { en: 'Income', uk: 'Доходи' } },
  social: { name: { en: 'Social contributions', uk: 'Соціальні внески' }, short: { en: 'Social', uk: 'Соцвнески' } },
  property: { name: { en: 'Property', uk: 'На майно' }, short: { en: 'Property', uk: 'Майно' } },
  goods: { name: { en: 'Goods & services (VAT, excise, customs)', uk: 'На товари й послуги (ПДВ, акцизи, мита)' }, short: { en: 'Goods', uk: 'Товари' } },
  other: { name: { en: 'Other (payroll taxes and the rest)', uk: 'Інші (на фонд оплати праці та решта)' }, short: { en: 'Other', uk: 'Інші' } },
};

export const PART_TEXT: Record<WedgePart, Localized> = {
  incomeTax: { en: 'Income tax', uk: 'Податок на доходи' },
  employee: { en: 'Employee’s social contributions', uk: 'Соцвнески працівника' },
  employer: { en: 'Employer’s social contributions', uk: 'Соцвнески роботодавця' },
};

export const BUDGET_TAX_TEXT: Record<BudgetTax, Localized> = {
  vatImport: { en: 'VAT on imports', uk: 'ПДВ з імпорту' },
  vatDomestic: { en: 'VAT on domestic sales, net of refunds', uk: 'ПДВ з вироблених в Україні, мінус відшкодування' },
  pit: { en: 'Personal income tax & military levy', uk: 'ПДФО і військовий збір' },
  cit: { en: 'Corporate profit tax', uk: 'Податок на прибуток' },
  excise: { en: 'Excise', uk: 'Акцизи' },
  rent: { en: 'Rent for natural resources', uk: 'Рентна плата' },
  duty: { en: 'Import duty', uk: 'Ввізне мито' },
  local: { en: 'Local taxes (property, single tax…)', uk: 'Місцеві податки (майно, єдиний…)' },
  otherTax: { en: 'Other taxes', uk: 'Інші податки' },
};

export const COVER_TEXT: Record<CoverPart, Localized> = {
  tax: { en: 'Taxes', uk: 'Податки' },
  nontax: { en: 'Non-tax revenue', uk: 'Неподаткові надходження' },
  grants: { en: 'Grants from partners', uk: 'Гранти партнерів' },
  deficit: { en: 'Deficit (borrowed)', uk: 'Дефіцит (позики)' },
};

export const SHOW_TEXT: Record<Show, { key: string; tab: Localized; intro: Localized }> = {
  burden: {
    key: 'A',
    tab: { en: 'How much the state takes', uk: 'Скільки забирає держава' },
    intro: {
      en: 'Taxes and social contributions collected by all levels of government, as a share of GDP — the usual measure of a country’s tax burden (OECD, 2024).',
      uk: 'Податки й соціальні внески, які зібрали всі рівні влади, у частці ВВП — звична міра податкового навантаження країни (OECD, 2024).',
    },
  },
  mix: {
    key: 'B',
    tab: { en: 'What taxes are made of', uk: 'З чого складаються податки' },
    intro: {
      en: 'The same total split into income and profit taxes, social contributions, property taxes and taxes on goods and services (VAT, excise, customs), 2024.',
      uk: 'Та сама сума за видами: податки на доходи й прибуток, соціальні внески, податки на майно і на товари й послуги (ПДВ, акцизи, мита), 2024.',
    },
  },
  wage: {
    key: 'C',
    tab: { en: 'Tax on a wage', uk: 'Податок на зарплату' },
    intro: {
      en: 'Of every 100 a company spends on a worker earning the average wage (single, no children), how much goes to income tax and social contributions — OECD Taxing Wages, 2025; Ukraine computed with the same method.',
      uk: 'Скільки з кожних 100, які компанія витрачає на працівника із середньою зарплатою (неодружений, без дітей), іде на податок на доходи і соціальні внески — OECD Taxing Wages, 2025; Україна — розрахунок за тим самим методом.',
    },
  },
  corporate: {
    key: 'D',
    tab: { en: 'Tax on company profits', uk: 'Податок на прибуток' },
    intro: {
      en: 'The standard statutory corporate income tax rate of 226 jurisdictions in 2026, the ones with none, and the 15 % global minimum that is closing the gap.',
      uk: 'Стандартна ставка податку на прибуток підприємств у 226 юрисдикціях у 2026 році, ті, де його немає, і глобальний мінімум 15 %, що закриває цю шпарину.',
    },
  },
  budget: {
    key: 'E',
    tab: { en: 'Ukraine’s budget', uk: 'Бюджет України' },
    intro: {
      en: 'Where Ukraine’s consolidated budget gets its taxes, and how much of its spending taxes cover, 2021–2025 and January–October 2026 (Ministry of Finance).',
      uk: 'Звідки зведений бюджет України бере податки і яку частину видатків вони покривають, 2021–2025 і січень–жовтень 2026 (Мінфін).',
    },
  },
};
