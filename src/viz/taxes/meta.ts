import { defineViz } from '../../catalog/types';

// CHANGED (S3-tx): new entry (CATALOG #35, owner request 2026-12-16). Five angles on four sources: OECD Global Revenue
// Statistics and Taxing Wages (CC BY 4.0), Tax Foundation's corporate rates (quoted with attribution — the owner's
// decision), and the Ministry of Finance's consolidated budget of Ukraine (data.gov.ua, CC BY). Ukraine's tax on a wage
// is computed by this site from the Tax Code with OECD's method and marked “*”. See data-raw/taxes/README.md.
export default defineViz({
  id: 'taxes',
  title: { en: 'Taxes: how much the state takes, 2024–2026', uk: 'Податки: скільки забирає держава, 2024–2026' },
  subtitle: {
    en: 'Four measures of the tax burden, each with its own leader — and fifteen jurisdictions with no corporate tax at all; Ukraine’s budget, 2021–2026',
    uk: 'Чотири міри податкового тягаря, у кожної свій лідер, — і п’ятнадцять юрисдикцій зовсім без податку на прибуток; бюджет України, 2021–2026',
  },
  description: {
    en: 'Which country taxes the most depends on what is measured, so the page shows four measures. A — taxes and social contributions as a share of GDP in 142 countries (2024): the usual measure of the tax burden; B — what those taxes are made of: income and profits, social contributions, property, goods and services; C — of every 100 an employer spends on a worker on the average wage, how much goes to income tax and contributions (38 OECD countries, 2025, and Ukraine); D — the statutory tax rate on company profits in 226 jurisdictions (2026), the fifteen with none, and the 15 % global minimum that is closing that gap; E — where Ukraine’s consolidated budget gets its taxes and how much of its spending they cover, 2021–2026.\n\nA, B and C come from the OECD (Global Revenue Statistics and Taxing Wages, CC BY 4.0). Ukraine is not in Taxing Wages: its figure in C is this site’s own calculation with OECD’s method from the Tax Code and the law on the unified social contribution, marked with an asterisk and explained on the page. D uses the Tax Foundation’s compilation of corporate tax rates, quoted with attribution. E is the Ministry of Finance’s monthly report on the consolidated budget, published on data.gov.ua; the amounts are nominal hryvnias.',
    uk: 'Яка країна оподатковує найбільше, залежить від того, що міряти, тож сторінка показує чотири міри. A — податки й соціальні внески у частці ВВП у 142 країнах (2024): звична міра податкового навантаження; B — з чого складаються ці податки: доходи й прибуток, соціальні внески, майно, товари й послуги; C — скільки з кожних 100, які роботодавець витрачає на працівника із середньою зарплатою, іде на податок на доходи і внески (38 країн OECD, 2025, і Україна); D — ставка податку на прибуток підприємств у 226 юрисдикціях (2026), п’ятнадцять без нього і глобальний мінімум 15 %, що закриває цю шпарину; E — звідки зведений бюджет України бере податки і яку частину видатків вони покривають, 2021–2026.\n\nA, B і C — дані OECD (Global Revenue Statistics і Taxing Wages, CC BY 4.0). України немає в Taxing Wages: її значення в C — власний розрахунок сайту за методом OECD з Податкового кодексу і закону про єдиний соціальний внесок, позначений зірочкою і пояснений на сторінці. D — зведення ставок податку на прибуток від Tax Foundation, цитоване з посиланням. E — щомісячний звіт Мінфіну про виконання зведеного бюджету на data.gov.ua; суми — номінальні гривні.',
  },
  rubrics: ['economy', 'world', 'ukraine'],
  chart: 'ranked-bar',
  geo: 'world',
  period: { from: 2012, to: 2026 },
  tags: [
    'taxes',
    'tax burden',
    'vat',
    'corporate tax',
    'tax wedge',
    'global minimum tax',
    'budget',
    'countries',
    'ranking',
    'податки',
    'пдв',
    'пдфо',
    'податок на прибуток',
    'бюджет',
  ],
  sources: [
    {
      title: 'OECD — Global Revenue Statistics Database (CC BY 4.0): tax revenue of general government, % of GDP, by OECD tax group, 2012–2024',
      url: 'https://www.oecd.org/en/data/datasets/global-revenue-statistics-database.html',
      retrieved: '2026-12-16',
    },
    {
      title: 'OECD — Taxing Wages 2026 (CC BY 4.0): tax wedge of a single worker on the average wage, 2025, by component',
      url: 'https://www.oecd.org/en/publications/taxing-wages-2026_3a5169ef-en.html',
      retrieved: '2026-12-16',
    },
    {
      title: 'Tax Foundation — Corporate Tax Rates around the World, 2026 (data on GitHub: statutory rates 1980–2026, 15 % minimum, Pillar Two)',
      url: 'https://taxfoundation.org/data/all/global/corporate-tax-rates-by-country-2026/',
      retrieved: '2026-12-16',
    },
    {
      title: 'Міністерство фінансів України — Інформація про стан виконання та показники виконання Зведеного та Державного бюджетів (data.gov.ua, CC BY)',
      url: 'https://data.gov.ua/dataset/d14656a6-3260-406f-b725-785d96c73ffc',
      retrieved: '2026-12-16',
    },
    {
      title: 'Податковий кодекс України — п. 167.1 (ПДФО 18 %), п. 136.1 (податок на прибуток 18 %), п. 16-1 підрозд. 10 розд. XX (військовий збір 5 %)',
      url: 'https://zakon.rada.gov.ua/laws/show/2755-17',
      retrieved: '2026-12-16',
    },
    {
      title: 'Закон № 2464-VI «Про збір та облік єдиного внеску на загальнообов’язкове державне соціальне страхування», ст. 8 (22 %)',
      url: 'https://zakon.rada.gov.ua/laws/show/2464-17',
      retrieved: '2026-12-16',
    },
    {
      title: 'Закон № 4015-IX (10.10.2024): податок на прибуток банків 50 % за 2024 рік, фінансових установ 25 % з 2025 року',
      url: 'https://zakon.rada.gov.ua/laws/show/4015-20',
      retrieved: '2026-12-16',
    },
  ],
  origin: { kind: 'original' },
  data: ['revenue.json', 'wages.json', 'corporate.json', 'budget.json'],
  related: ['gdp-by-country', 'gdp-ppp-per-capita', 'donations'],
  status: 'published',
  added: '2026-12-16',
  updated: '2026-12-16',
  d3Modules: ['d3-selection', 'd3-scale', 'd3-axis', 'd3-shape', 'd3-transition', 'd3-interpolate', 'd3-array'],
});
