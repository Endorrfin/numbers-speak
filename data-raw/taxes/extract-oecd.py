#!/usr/bin/env python3
"""extract-oecd.py — CHANGED (S3-tx): OECD SDMX API -> oecd-revenue.csv + oecd-tax-wedge.csv (stdlib only, run with -I).

    python3 -I extract-oecd.py

1. Global Revenue Statistics (OECD.CTP.TPS, DSD_REV_COMP_GLOBAL@DF_RSGLOBAL, CC BY 4.0): tax revenue of general
   government (S13) in % of GDP, every country and the OECD average (OECD_REP), 2012-2024 — the total (_T) and the six
   OECD groups 1000 income & profits, 2000 social security contributions, 3000 payroll, 4000 property, 5000 goods &
   services, 6000 other. Writes oecd-revenue.csv: iso3, year, code, value.
2. Taxing Wages (DSD_TAX_WAGES_DECOMP@DF_TW_DECOMP, CC BY 4.0): a single worker without children on 100 % of the
   average wage (S_C0, AW100), % of labour costs, 2024-2025 — income tax (central AV_CIT + local AV_LIT), employee
   (EESSC) and employer (ERSSC_PT) social security contributions and the total tax wedge (AV_TW) for 2025; the 2024
   total from DF_TW_COMP. Writes oecd-tax-wedge.csv: iso3, year, measure, value. Fails unless the 2025 parts add up to
   AV_TW (+-0.05).
Aggregates other than OECD_REP (regional averages, A9, F, SO, FEDOECD, UNIOECD) are dropped.
"""
import csv
import hashlib
import io
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = 'https://sdmx.oecd.org/public/rest/data/OECD.CTP.TPS,'
REVENUE = BASE + 'DSD_REV_COMP_GLOBAL@DF_RSGLOBAL,/.TAX_REV.S13._T+T_1000+T_2000+T_3000+T_4000+T_5000+T_6000._T.PT_B1GQ.A?startPeriod=2012&endPeriod=2024'
WEDGE = BASE + 'DSD_TAX_WAGES_DECOMP@DF_TW_DECOMP,/.AV_CIT+AV_LIT+EESSC+ERSSC_PT+AV_TW.PT_COS_LB.S_C0.AW100._Z.A?startPeriod=2025&endPeriod=2025'
# The decomposition holds the latest year only; the previous year's total comes from the comparison table.
PREV = BASE + 'DSD_TAX_WAGES_COMP@DF_TW_COMP,/.AV_TW.PT_COS_LB.S_C0.AW100._Z.A?startPeriod=2024&endPeriod=2024'
DROP = {'A9', 'F', 'SO', 'FEDOECD', 'UNIOECD'}


def fetch(url):
    req = urllib.request.Request(url, headers={'Accept': 'application/vnd.sdmx.data+csv', 'User-Agent': 'Mozilla/5.0 (data prep)'})
    with urllib.request.urlopen(req, timeout=180) as r:
        body = r.read()
    print(f'{len(body):,} bytes, sha256 {hashlib.sha256(body).hexdigest()}')
    return list(csv.DictReader(io.StringIO(body.decode('utf-8'))))


def keep(area):
    return area == 'OECD_REP' or (len(area) == 3 and area.isalpha() and area.isupper() and area not in DROP)


def main():
    rows = sorted(
        (r['REF_AREA'], int(r['TIME_PERIOD']), r['STANDARD_REVENUE'], r['OBS_VALUE'])
        for r in fetch(REVENUE)
        if keep(r['REF_AREA']) and r['OBS_VALUE'] != ''
    )
    with open(os.path.join(HERE, 'oecd-revenue.csv'), 'w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['iso3', 'year', 'code', 'value'])
        w.writerows(rows)
    print(f'oecd-revenue.csv: {len(rows)} rows, {len({r[0] for r in rows})} areas')

    wedge = {}
    for r in fetch(WEDGE):
        if keep(r['REF_AREA']) and r['OBS_VALUE'] != '':
            wedge.setdefault((r['REF_AREA'], int(r['TIME_PERIOD'])), {})[r['MEASURE']] = float(r['OBS_VALUE'])
    for r in fetch(PREV):
        if keep(r['REF_AREA']) and r['OBS_VALUE'] != '':
            wedge.setdefault((r['REF_AREA'], int(r['TIME_PERIOD'])), {})['AV_TW'] = float(r['OBS_VALUE'])
    out = []
    for (area, year), m in sorted(wedge.items()):
        if year == 2024:
            out.append((area, year, 'AV_TW', round(m['AV_TW'], 6)))
            continue
        parts = m.get('AV_CIT', 0) + m.get('AV_LIT', 0) + m.get('EESSC', 0) + m.get('ERSSC_PT', 0)
        if 'AV_TW' not in m or abs(parts - m['AV_TW']) > 0.05:
            sys.exit(f'{area} {year}: parts {parts} != AV_TW {m.get("AV_TW")}')
        for k in ('AV_CIT', 'AV_LIT', 'EESSC', 'ERSSC_PT', 'AV_TW'):
            out.append((area, year, k, round(m.get(k, 0.0), 6)))
    with open(os.path.join(HERE, 'oecd-tax-wedge.csv'), 'w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['iso3', 'year', 'measure', 'value'])
        w.writerows(out)
    print(f'oecd-tax-wedge.csv: {len(out)} rows, {len({o[0] for o in out})} areas')


if __name__ == '__main__':
    main()
