data-raw / taxes

CHANGED (S3-tx, 2026-12-16). Entry #35 `taxes` — five angles on four sources. `npm run prep -- taxes` →
`public/data/taxes/*.json` (revenue · wages · corporate · budget). Plan and decisions: `docs/TAXES-PLAN.md`.

| File | What |
|---|---|
| `oecd-revenue.csv` | OECD **Global Revenue Statistics** (SDMX `OECD.CTP.TPS,DSD_REV_COMP_GLOBAL@DF_RSGLOBAL`), general government (S13), % of GDP, 2012–2024, every country + `OECD_REP`: total `_T` and groups `T_1000` income & profits, `T_2000` social contributions, `T_3000` payroll, `T_4000` property, `T_5000` goods & services, `T_6000` other. By `extract-oecd.py`. |
| `oecd-tax-wedge.csv` | OECD **Taxing Wages** — single worker, no children, 100 % of the average wage (`S_C0`, `AW100`), % of labour costs: 2025 parts from `DF_TW_DECOMP` (`AV_CIT` + `AV_LIT` income tax, `EESSC`, `ERSSC_PT`, `AV_TW`; the extract fails unless the parts add up), 2024 total from `DF_TW_COMP`. By `extract-oecd.py`. |
| `tf-corporate-rates.csv` | Tax Foundation, `worldwide-corporate-tax-rates` (GitHub), `intermediate_outputs/rates_final_GMT_PII.csv`: standard top statutory corporate rate 1980–2026 per ISO jurisdiction (226 in 2026), `2026_min` (with the qualified domestic minimum top-up tax, Pillar Two) and the QDMTT flag. By `extract-tf.py`. |
| `mof-budget.csv` | Ministry of Finance of Ukraine on data.gov.ua (set `d14656a6-3260-406f-b725-785d96c73ffc`): the consolidated-budget workbook (ЗБ) of five archives — December 2022, 2023, 2024, 2025 and October 2026; the last sheet of each (cumulative from January), both years printed side by side, 23 lines in UAH bn. By `extract-mof.py` (standard library xlsx reader; fails when a line is missing or when spending + lending − revenue ≠ financing). |
| `ukraine-wage.csv` | The three rates that give Ukraine's tax on a wage, typed with their legal source (checked in the laws' texts on zakon.rada.gov.ua, 2026-12-16): personal income tax 18 % (Tax Code 167.1), military levy 5 % (Tax Code, para 16-1 of subsection 10 of section XX, Laws 4015-IX / 4113-IX, since 1 Dec 2024), unified social contribution 22 % paid by the employer (Law 2464-VI, art. 8). |
| `extract-*.py` | Usage in each file's docstring; standard library only, run with `python3 -I`. |
| `prep.ts` | CSV → JSON with ISO2 codes, M49 regions and the cross-checks below. |

## Sources (downloaded 2026-12-16; sha256 of the bytes received)

```
60a8580580b4c162336cb3d379074d19b12b8d9b97ce1724b4f3318fe05488d3  OECD RSGLOBAL, 2012–2024 (SDMX csv, 1.5 MB)
dae360aa3c5c4dbc582acc256e32d1b8f5b5c7ad9d67b31fc83d7d96a5d11bac  OECD TW_DECOMP, 2025
53f249628ab2e51d96bbb971b9e7743850868bd18b10ba8cafb72cf1151cf41d  OECD TW_COMP, 2024
88a9991ad97f15e27fab5a140182e89cba023c8b8ee949d3e888efd1cffff73e  Tax Foundation rates_final_GMT_PII.csv
44174d84782821e454121e1a540079f62de68e88a34e6c7093c27636a43fc662  MoF db-zb-gruden-2022.zip (2021–2022)
3d80065a767a1b3f82c6c994cc2e54c1d9a507a3ca23fe081e87321576f28407  MoF … sichen-gruden-2022-2023 (2022–2023)
7a1146414b409efc25b8e2a864b3d82c4a417ad9722d7e8c91d0c54e3e799981  MoF sichen-gruden_… (2023–2024)
54aadcc3adb11d8a69df7990836a131c79ff5851d13b87ea93367b0a2cdbfb45  MoF sichen-gruden_2025_… (2024–2025)
10354aa63eca19d9d7290b72225f973b208a30eb15be806eab5fc716b942b328  MoF -_2026_-.zip (January–October 2025–2026)
```

Committed extracts: `oecd-revenue.csv` e1564513…, `oecd-tax-wedge.csv` cce0471f…,
`tf-corporate-rates.csv` 7b96e57c…, `mof-budget.csv` ad803705…; `ukraine-wage.csv` typed.

- **OECD** — CC BY 4.0 (OECD's data since July 2024): https://www.oecd.org/en/data/datasets/global-revenue-statistics-database.html,
  https://www.oecd.org/en/publications/taxing-wages-2026_3a5169ef-en.html. API: `https://sdmx.oecd.org/public/rest/data/…`
  with `Accept: application/vnd.sdmx.data+csv` (keys in `extract-oecd.py`; a key with `CTRY_SPECIFIC_REVENUE=_Z` returns
  nothing — it is `_T`).
- **Tax Foundation** — the GitHub repository has **no licence file**; the page quotes the rates with attribution and a link
  (owner decision, 2026-12-16), like a quotation. If the Tax Foundation objects, angle D and the card switch to OECD Corporate
  Tax Statistics (`DSD_TAX_CIT@DF_CIT`, CC BY 4.0, ≈ 145 jurisdictions).
- **Ministry of Finance** — data.gov.ua, CC BY. `mof.gov.ua` and `treasury.gov.ua` answer 403 to automated clients; the
  CKAN API of data.gov.ua (`/api/3/action/package_show?id=…`) gives the download URLs. **index.minfin.com.ua is a private
  portal named “Мінфін”, not the ministry** — not used.

## Decisions and checks

1. **Four measures, not one ranking** (plan §0): tax-to-GDP, its structure, the tax on a wage, the corporate rate.
2. **Revenue**: general government (S13) — not the World Bank's `GC.TAX.TOTL.GD.ZS`, which is central government only
   (Germany 10.9 % vs OECD 38 %). Ranking year 2024; a country may stand with 2023 or 2022 (“*”) — none needs it now;
   Venezuela has no total for 2022–2024 and is left out (prep prints it). `other` = total − income − social − property − goods
   (payroll 3000, other 6000, unallocated); a negative rest above −0.1 pp (rounding) is clamped to 0, shares are taken of
   the groups' sum (New Zealand: +0.03 pp).
3. **Wages**: OECD's 38 + Ukraine computed with OECD's method (owner decision): gross 100, ESV 22 on top → cost 122;
   income tax (18 + 5) / 122 = 18.85 %, employer 22 / 122 = 18.03 %, total 36.88 % (“*”). No allowance applies at the
   average wage (the tax social benefit stops far below it), and the average wage is far below the ESV ceiling (15 minimum
   wages in the ESV law; the budget laws for 2025 and 2026 set their own ceiling — either way far above the average).
   prep fails if the OECD starts publishing Ukraine (use its figure then). Year-on-year counts: 24 up, 11 down, 3 within
   0.01 pp — OECD's own statement for 2025.
4. **Corporate**: 2026; world average = unweighted mean of every jurisdiction with a rate that year (80 in 1980 → 226 in
   2026 — the set grows, said on the page). `min` = the rate with the QDMTT top-up (15 %); prep and parser fail on a
   top-up to anything else. Ukraine 18 % (Tax Code 136.1); banks 50 % for 2024 and financial institutions (except
   insurers) 25 % from 2025 (Law 4015-IX) are special rates, noted on the page, not ranked.
5. **Budget**: the newest printing of each period wins (e.g. 2024 from the December 2025 archive); two printings that
   differ by more than 1 % on revenue, taxes, spending or defence stop prep. Nominal UAH. ESV goes to the Pension Fund and
   is not in the consolidated budget. Deficit = spending − revenue (= financing − lending).

## Facts on the page (2026-12-16)

- Tax-to-GDP 2024: Denmark 44.0 % · France 43.4 · Austria 43.3 … Somalia 3.1; Ukraine 35.9 %, 18th of 142; OECD 33.9 %.
  All 10 highest are European; 9 of the 10 lowest are in Africa or Asia, and 8 of those 10 have a corporate rate above the
  world average. Ukraine: 37.1 % (2012) → 30.9 % (2016) → 35.9 % (2024).
- Goods & services: Ukraine 14.3 % of GDP (40 % of its taxes), OECD 10.3 % (30 %); property 0.7 vs 1.7.
- Wage tax 2025: Belgium 52.5 % … Colombia 0; OECD 35.1 %; Ukraine 36.9 %*, 20th of 39.
- Corporate 2026: Comoros 50 %, Puerto Rico 37.5, France 36.13; 15 jurisdictions at 0 (6 top up to 15 %); 14 topping up in
  all; world average 22.3 % (38.6 % in 1980); Ukraine 18 %, 169th of 226.
- Budget: taxes covered 78.8 % of spending in 2021, 42.0 % in 2025; defence UAH 3,069.9 bn > taxes 2,520.3 bn (2025);
  January–October 2026: grants UAH 1,481.3 bn vs 358.2 a year earlier.
