#!/usr/bin/env python3
"""extract-tf.py — CHANGED (S3-tx): Tax Foundation's corporate tax rates -> tf-corporate-rates.csv (stdlib, run with -I).

    python3 -I extract-tf.py

Source: github.com/TaxFoundation/worldwide-corporate-tax-rates, intermediate_outputs/rates_final_GMT_PII.csv —
standard top statutory corporate income tax rates of 226 jurisdictions for 2026 (fewer in earlier years), 1980-2026,
plus `2026_min` (the rate once a qualified domestic minimum top-up tax of the global minimum, Pillar Two, applies) and
the Pillar Two flags. The repository has no licence file: the page quotes the figures with attribution and a link
(owner decision, 2026-12-16). Kept: iso2, iso3, name, 1980..2026, 2026_min, 2026_QDMTT (empty = NA in the source).
Fails unless 2026 covers at least 200 jurisdictions.
"""
import csv
import hashlib
import io
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
URL = 'https://raw.githubusercontent.com/TaxFoundation/worldwide-corporate-tax-rates/master/intermediate_outputs/rates_final_GMT_PII.csv'
YEARS = [str(y) for y in range(1980, 2027)]


def main():
    with urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': 'Mozilla/5.0 (data prep)'}), timeout=60) as r:
        body = r.read()
    print(f'{len(body):,} bytes, sha256 {hashlib.sha256(body).hexdigest()}')
    rows = list(csv.DictReader(io.StringIO(body.decode('utf-8'))))
    na = lambda v: '' if v in ('NA', '') else v
    out = []
    for r in rows:
        iso2 = r['iso_2'] or ('XK' if r['iso_3'] == 'XKX' else '')
        if not iso2:
            continue
        out.append([iso2, r['iso_3'], r['country']] + [na(r[y]) for y in YEARS] + [na(r['2026_min']), na(r['2026_QDMTT'])])
    n2026 = sum(1 for o in out if o[3 + YEARS.index('2026')] != '')
    if n2026 < 200:
        sys.exit(f'only {n2026} jurisdictions with a 2026 rate')
    with open(os.path.join(HERE, 'tf-corporate-rates.csv'), 'w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['iso2', 'iso3', 'name'] + YEARS + ['min2026', 'qdmtt2026'])
        w.writerows(sorted(out))
    print(f'tf-corporate-rates.csv: {len(out)} rows, {n2026} with a 2026 rate')


if __name__ == '__main__':
    main()
