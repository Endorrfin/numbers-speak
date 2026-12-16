#!/usr/bin/env python3
"""extract-mof.py — CHANGED (S3-tx): Ministry of Finance of Ukraine -> mof-budget.csv (stdlib only, run with -I).

    python3 -I extract-mof.py

Source: data.gov.ua, the Ministry of Finance's set "Інформація про стан виконання та показники виконання Зведеного та
Державного бюджетів України" (d14656a6-3260-406f-b725-785d96c73ffc, CC BY). Each archive holds the consolidated
budget table (ЗБ) with one sheet per cumulative period, the current year beside the previous one. The last sheet of
the five archives below gives full years 2021-2025 and January-October of 2025 and 2026. Lines read (UAH bn): revenue
by kind of tax, non-tax revenue, grants, spending by function, lending, financing, borrowing.
Writes mof-budget.csv: file, year, months, key, value. A value is written as printed in the sheet (two decimals).
Fails when a line is missing or when financing != spending + lending - revenue (+-0.5 bn).
"""
import csv
import hashlib
import io
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
# File-name parts of the five archives (data.gov.ua, checked 2026-12-16); the CKAN API gives their download URLs.
RESOURCES = {
    'dec-2022': 'db-zb-gruden-2022.zip',
    'dec-2023': 'informatsiia-pro-stan-vikonannia-zvedenogo-ta-derzhavnogo-biudzhetiv-za-sichen-gruden-2022-2023-',
    'dec-2024': 'sichen-gruden_informatsiia-pro-stan-vikonannia-ta-pokazniki-vikonannia-zvedenogo-ta-derzhavnogo-',
    'dec-2025': 'sichen-gruden_2025_informatsiia-pro-stan-vikonannia-ta-pokazniki-vikonannia-zvedenogo-ta-derzhav',
    'oct-2026': '-_2026_-.zip',
}
API = 'https://data.gov.ua/api/3/action/package_show?id=d14656a6-3260-406f-b725-785d96c73ffc'
UA = {'User-Agent': 'Mozilla/5.0 (data prep)'}
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
MONTHS = {'січ': 1, 'лют': 2, 'і кв': 3, 'квіт': 4, 'трав': 5, 'і пів': 6, 'лип': 7, 'серп': 8, '9 міс': 9, 'верес': 9, 'жовт': 10, 'лист': 11, 'груд': 12}
LINES = [
    ('revenue', r'^ДОХОДИ'),
    ('tax', r'^Податкові надходження'),
    ('pit', r'^Податок та збір на доходи фізичних осіб'),
    ('cit', r'^Податок на прибуток підприємств'),
    ('rent', r'^Рентна плата'),
    ('excise', r'^Акцизний податок'),
    ('vat', r'^Податок на додану вартість'),
    ('vatDomestic', r'^з вироблених в Україні товарів \(робіт, послуг\) з врахуванням'),
    ('vatImport', r'^з ввезених на територію України товарів'),
    ('duty', r'^Ввізне мито'),
    ('local', r'^Місцеві податки'),
    ('nontax', r'^Неподаткові надходження'),
    ('grants', r'^Офіційні трансферти'),
    ('spending', r'^ВИДАТКИ'),
    ('debt', r'^Обслуговування боргу'),
    ('defence', r'^Оборона'),
    ('order', r'^Громадський порядок'),
    ('health', r'^Охорона здоров'),
    ('education', r'^Освіта'),
    ('social', r'^Соціальний захист'),
    ('lending', r'^КРЕДИТУВАННЯ'),
    ('financing', r'^ФІНАНСУВАННЯ'),
    ('borrowing', r'^Запозичення'),
]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def zip_name(info):
    # Archives without the UTF-8 flag store Cyrillic names in cp866 (zipfile decodes them as cp437).
    return info.filename if info.flag_bits & 0x800 else info.filename.encode('cp437').decode('cp866', 'replace')


def last_sheet(xlsx):
    z = zipfile.ZipFile(io.BytesIO(xlsx))
    shared = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS):
            shared.append(''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])))
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    sheets = wb.find('m:sheets', NS).findall('m:sheet', NS)
    rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    target = {r.get('Id'): r.get('Target') for r in rels}
    sheet = sheets[-1]
    path = target[sheet.get(REL)].lstrip('/')
    path = path if path.startswith('xl/') else 'xl/' + path
    rows = []
    for row in ET.fromstring(z.read(path)).iter('{%s}row' % NS['m']):
        cells = []
        for c in row.findall('m:c', NS):
            v = c.find('m:v', NS)
            t = c.get('t')
            if t == 'inlineStr':
                cells.append(''.join(x.text or '' for x in c.iter('{%s}t' % NS['m'])))
            elif v is None:
                continue
            elif t == 's':
                cells.append(shared[int(v.text)])
            elif t == 'str':
                cells.append(v.text or '')
            else:
                cells.append(float(v.text))
        if cells:
            rows.append(cells)
    return sheet.get('name'), rows


def months_of(name):
    n = re.split(r'[-–]', name.strip().lower())[-1].strip()  # 'січ-груд' → 'груд'
    for k, m in MONTHS.items():
        if n.startswith(k):
            return m
    sys.exit(f'unknown sheet name {name!r}')


def main():
    pkg = __import__('json').loads(get(API))['result']['resources']
    out = []
    for fid, pattern in RESOURCES.items():
        url = next(r['url'] for r in pkg if pattern in r['url'].split('/')[-1])
        body = get(url)
        print(f'{fid}: {len(body):,} bytes, sha256 {hashlib.sha256(body).hexdigest()}  {url}')
        z = zipfile.ZipFile(io.BytesIO(body))
        zb = [i for i in z.infolist() if i.filename.endswith('.xlsx') and 'ЗБ' in zip_name(i).rsplit('/', 1)[-1]]
        if len(zb) != 1:
            sys.exit(f'{fid}: {len(zb)} consolidated-budget workbooks')
        name, rows = last_sheet(z.read(zb[0]))
        months = months_of(name)
        years = []
        for r in rows:
            ys = [int(m.group(1)) for c in r if isinstance(c, str) for m in [re.match(r'^\s*(20\d\d) рік', c)] if m]
            if len(ys) == 2:
                years = ys
                break
        if not years:
            sys.exit(f'{fid}: no year header')
        found = {}
        for r in rows:
            if not isinstance(r[0], str) or len(r) < 3 or not isinstance(r[1], float) or not isinstance(r[2], float):
                continue
            label = r[0].strip()
            for key, pat in LINES:
                if key not in found and re.match(pat, label):
                    found[key] = (r[1], r[2])
                    break
        missing = [k for k, _ in LINES if k not in found]
        if missing:
            sys.exit(f'{fid}: missing {missing}')
        for i, y in enumerate(years):
            v = {k: found[k][i] for k in found}
            gap = v['spending'] + v['lending'] - v['revenue'] - v['financing']
            if abs(gap) > 0.5:
                sys.exit(f'{fid} {y}: spending + lending - revenue - financing = {gap:.2f}')
            for k, _ in LINES:
                out.append((fid, y, months, k, f'{v[k]:.2f}'))
        print(f'  sheet {name!r}: {years} x {months} months, {len(found)} lines')
    with open(os.path.join(HERE, 'mof-budget.csv'), 'w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['file', 'year', 'months', 'key', 'value'])
        w.writerows(out)
    print(f'mof-budget.csv: {len(out)} rows')


if __name__ == '__main__':
    main()
