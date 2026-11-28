"""DPWH's GAA lines for FY2016-FY2019, in the columns match.py reads from the site's GAA extract (data/18), so the
contract links reach back to the first year of DPWH's contract list.

The years are read the way the multi-purpose buildings map reads them (scripts/hgab-mpb-years/build.py), so the line
IDs and amounts are the map's:
  FY2016-FY2018  the GAA history release's yearly files (data/gaa-history/parquet/gaa-<fy>.parquet), department 18:
                 one line per PAP code, amounts summed over its rows, the office and region of its largest row
  FY2019         DBM's technical GAA as text (data/gaa-history/text/2019/…, scripts/hgab-mpb-years/gaa2019.py): every
                 project, all under the Central Office, so match.py compares them with every contract of the year

Every DPWH line is written, not only capital outlays (FY2016 has no expense class; a line that is not a project finds
no contract). Each line is marked capital outlays ('6') so match.py takes it.

    python history_lines.py HISTORY_DIR OUT_CSV
"""
import csv, sys
from pathlib import Path

import duckdb

HIST, OUT = Path(sys.argv[1]), Path(sys.argv[2])
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'hgab-mpb-years'))
import gaa2019  # noqa: E402

TEXT_2019 = 'text/2019/32c79a9eba5fd2a5144e522c.txt'  # TechGAA2019/DPWH/A.pdf, as in scripts/hgab-mpb-years/build.py

con = duckdb.connect()
files = ', '.join(f"'{HIST}/parquet/gaa-{fy}.parquet'" for fy in (2016, 2017, 2018))
rows = con.sql(f"""SELECT fy, fpap_code, any_value(fpap_dsc), SUM(amount) php, arg_max(operunit_dsc, amount),
                   arg_max(region_code, amount)
                   FROM read_parquet([{files}], union_by_name = true)
                   WHERE department_id = '18' GROUP BY 1, 2 HAVING SUM(amount) > 0 ORDER BY 1, 2""").fetchall()
t19 = gaa2019.parse(str(HIST / TEXT_2019))
total19 = sum(x['php'] for x in t19['lines'])
if t19['department_total'] != total19:
    sys.exit(f"FY2019: the lines add up to ₱{total19:,}, the document's DPWH total is ₱{t19['department_total']}")
by_code = {}
for x in t19['lines']:
    a = by_code.setdefault(x['code'], {'title': x['title'], 'php': 0, 'office': x['office']})
    a['php'] += x['php']
rows += [(2019, code, a['title'], a['php'], a['office'], None) for code, a in by_code.items() if a['php'] > 0]

OUT.parent.mkdir(parents=True, exist_ok=True)
with open(OUT, 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f)
    w.writerow(['year', 'prexc_fpap_id', 'operunit', 'dsc', 'uacs_oper_dsc', 'uacs_reg_id', 'amt', 'uacs_exp_cd'])
    for fy, code, title, php, office, reg in rows:
        # amounts in thousands, as in the GAA extract (match.py multiplies by 1,000 and rounds to the peso)
        w.writerow([fy, code, office or '', title or '', office or '', reg or '', repr(php / 1000), '6'])
by_year = {}
for r in rows:
    n, p = by_year.get(r[0], (0, 0))
    by_year[r[0]] = (n + 1, p + r[3])
for fy in sorted(by_year):
    print(f'FY{fy}: {by_year[fy][0]:,} DPWH lines, ₱{by_year[fy][1]:,}')
print(f'wrote {OUT}')
