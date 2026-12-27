"""build_insertions.py: the projects and items only the bicam report has (/bicam/2027/insertions).

Writes data/bicam/2027/insertions.json and .csv: every project in the four project lists (DPWH, farm-to-market roads,
NIA, HFEP) and every other item in the department budgets that the bicameral conference committee report funds but that
neither the NEP, the House bill nor the Senate's version has (`added` in the program pages; an item with no NEP, House or
Senate amount in the department trees). Jason, 2026-12-27: "Create a dedicated bicam insertions page not just for DPWH
but all the other annexes as well".

Also counts, for the page's "not counted here" note, the two labels readers confuse with insertions: projects in the NEP
only that the bicam restored (`put_back_nep`), and projects both chambers had that the bicam gave its own amount
(`new_amount`, "New" in the program pages' short labels: 102 DPWH projects, not insertions).

The build stops if a list's total disagrees with its summary.json (`parts.new`) or the items disagree with report.json's
`new_items`.

  build_insertions.py --out data/bicam/2027
"""
import argparse
import csv
import json
import os
import re
from collections import defaultdict
from datetime import datetime, timezone

import pyarrow.parquet as pq

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='data/bicam/2027')
args = ap.parse_args()
OUT = args.out

LISTS = [  # the four project lists, as the page's tabs order them (largest first)
    ('dpwh', 'DPWH projects', 'Volume I-C'),
    ('fmr', 'Farm-to-market roads', 'Volume I-B'),
    ('nia', 'Irrigation (NIA)', 'Volume I-B'),
    ('hfep', 'Health facilities (HFEP)', 'Volume I-B'),
]
PROGRAM_DEPT = {
    'dpwh': 'department-of-public-works-and-highways', 'fmr': 'department-of-agriculture',
    'nia': 'budgetary-support-to-government-corporations', 'hfep': 'department-of-health',
}
COLS = ['id', 'tab', 'title', 'region', 'office', 'line', 'dept', 'agency', 'bicam', 'doc', 'page', 'exp']


def region_name(r):
    """One name per region: the lists print "REGION IVA - CALABARZON", "MIMAROPA Region", "Cordillera Administrative Region"."""
    if not r:
        return 'No region given'
    u = r.upper()
    if 'MIMAROPA' in u or re.search(r'\bIV-?B\b', u):
        return 'MIMAROPA'
    if 'CALABARZON' in u or re.search(r'\bIV-?A\b', u):
        return 'Region IV-A'
    if 'CORDILLERA' in u or u in ('CAR',) or '(CAR)' in u:
        return 'CAR'
    if 'BANGSAMORO' in u or 'BARMM' in u:
        return 'BARMM'
    if 'NEGROS ISLAND' in u or '(NIR)' in u:
        return 'NIR'
    if 'NATIONAL CAPITAL' in u or u == 'NCR' or '(NCR)' in u:
        return 'NCR'
    m = re.match(r'REGION\s+([IVX]+)\b', u)
    return f'Region {m.group(1)}' if m else r


rows = []
list_of = {}  # each list's projects the report funds, and their total: what a tab's share is of
not_counted = {'put_back_nep': {}, 'new_amount': {}}
checks = []
for key, title, vol in LISTS:
    t = pq.read_table(os.path.join(OUT, 'programs', key, 'projects.parquet')).to_pylist()
    summary = json.load(open(os.path.join(OUT, 'programs', key, 'summary.json')))
    added = [r for r in t if r['move'] == 'added']
    list_of[key] = {'n': sum(1 for r in t if (r['bicam_php'] or 0) > 0), 'bicam': summary['bicam_php']}
    n, amt = len(added), sum(r['bicam_php'] or 0 for r in added)
    want = summary['parts']['new']
    assert (n, amt) == (want['n'], want['bicam']), f'{key}: {n} projects, {amt} against summary.json parts.new {want}'
    checks.append(f'{title}: {n:,} projects, ₱{amt:,}, the same as its program page (summary.json)')
    for r in sorted(added, key=lambda r: -(r['bicam_php'] or 0)):
        assert (r['nep_php'] or 0) == (r['house_php'] or 0) == (r['senate_php'] or 0) == 0, r['id']
        assert r['bicam_doc'] and r['bicam_page'], f'{r["id"]}: no page in the report'
        line = r['pap'] if key in ('dpwh', 'nia') else None
        rows.append([r['id'], key, r['title'], region_name(r['region']), r['office'] if key != 'fmr' else None, line,
                     PROGRAM_DEPT[key], None, r['bicam_php'], r['bicam_doc'], r['bicam_page'], None])
    nb = [r for r in t if r['move'] == 'put_back_nep']
    not_counted['put_back_nep'][key] = {'n': len(nb), 'bicam': sum(r['bicam_php'] or 0 for r in nb)}
    na = [r for r in t if r['move'] == 'new_amount']
    hi = lambda r: max(r['house_php'] or 0, r['senate_php'] or 0)
    lo = lambda r: min(r['house_php'] or 0, r['senate_php'] or 0)
    not_counted['new_amount'][key] = {
        'n': len(na),
        'above': sum(1 for r in na if (r['bicam_php'] or 0) > hi(r)),
        'below': sum(1 for r in na if (r['bicam_php'] or 0) < lo(r)),
        'senate': sum(r['senate_php'] or 0 for r in na), 'bicam': sum(r['bicam_php'] or 0 for r in na),
    }

# ---- every other item: in a department's tree with no NEP, House or Senate amount and a bicam amount ----
GENERIC = {'REGULAR PROGRAMS', 'A. REGULAR PROGRAMS', 'Operations', 'General Administration and Support', 'Support to Operations',
           'Locally-Funded Project(s)', 'Locally - Funded Project(s)', 'PROJECT(S)', 'B. PROJECT(S)', 'PROJECTS',
           'Foreign-Assisted Project(s)', 'PURPOSE(S)', 'General Management and Supervision'}
PLACE = re.compile(r'^(National Capital Region|Cordillera Administrative Region|Region\b|Bangsamoro|Negros Island Region|Nationwide|'
                   r'Central Office$|Regional Office|Division of\b)|\((NCR|CAR|BARMM|NIR)\)')
REGION = re.compile(r'^(National Capital Region|Cordillera Administrative Region|Region\b|Bangsamoro|Negros Island Region)')
EXPENSE = {'1': 'PS', '2': 'MOOE', '3': 'FinEx', '6': 'CO'}  # CLASS_LABEL in src/lib/bicam.ts
SMALL = re.compile(r'(?<!^)\b(Of|And|The|To|For|In|On|At|Sa|Ng|Mga)\b')
title_case = lambda s: SMALL.sub(lambda m: m.group(0).lower(), s.title()) if s.isupper() else s
num = lambda v: int(v) if v not in (None, '', '0') else 0
other = []
for fn in sorted(os.listdir(os.path.join(OUT, 'd'))):
    d = json.load(open(os.path.join(OUT, 'd', fn)))
    if d['id'] == PROGRAM_DEPT['dpwh']:
        continue  # DPWH's are its project list's (the DPWH tab)
    for ag in d['agencies']:
        agency = title_case(ag['name'])
        def walk(nodes, path):
            for nd in nodes:
                p = path + [nd.get('l') or '']
                for x in nd.get('x') or []:
                    if x['id'].startswith(('u:', 'r:')):
                        continue  # encoding placeholders, not the report's items
                    if num(x.get('n')) or num(x.get('h')) or num(x.get('s')) or not num(x.get('b')):
                        continue
                    # The item's own heading is the deepest that is neither a place (region, office, school division, a
                    # university's campus) nor a generic one; the heading above it is its program or activity.
                    unit = lambda s: PLACE.search(s) or s.lower().startswith(ag['name'].lower())
                    named = [s for s in p if s and not unit(s) and s not in GENERIC]
                    if not named:
                        named = [s for s in p if s and not unit(s)]
                    offices = [s for s in p if s and unit(s) and not REGION.match(s) and s != 'Central Office']
                    region = 'Central Office' if 'Central Office' in p else region_name(next((s for s in p if REGION.match(s)), None))
                    gp = x.get('gp')
                    assert gp, f'{x["id"]}: no page in the report'
                    other.append([x['id'], 'other', named[-1], region, offices[-1] if offices else None,
                                  named[-2] if len(named) > 1 else None, d['id'], agency, num(x['b']), gp[0], gp[1],
                                  EXPENSE.get(str(x.get('e')), None)])
                walk(nd.get('c') or [], p)
        walk(ag['tree'], [])
# Annex departments' trees hold their lists' projects as `pj`, not `x`; their other items count here.
other.sort(key=lambda r: -r[8])
report = json.load(open(os.path.join(OUT, 'report.json')))
ni = report['new_items']
lists_n = len(rows)
assert lists_n + len(other) == ni['n'], f'{lists_n} + {len(other)} items against report.json new_items {ni["n"]}'
assert sum(r[8] for r in rows) + sum(r[8] for r in other) == ni['amount'], 'amount against report.json new_items'
want_other = defaultdict(lambda: [0, 0])
for g in ni['groups']:
    if g['type'] == 'line':
        want_other[g['department'].lower()][0] += g['n']
        want_other[g['department'].lower()][1] += g['amount']
got_other = defaultdict(lambda: [0, 0])
names = {json.load(open(os.path.join(OUT, 'd', f)))['id']: json.load(open(os.path.join(OUT, 'd', f)))['name'] for f in os.listdir(os.path.join(OUT, 'd'))}
for r in other:
    got_other[names[r[6]].lower()][0] += 1
    got_other[names[r[6]].lower()][1] += r[8]
assert dict(got_other) == dict(want_other), (dict(got_other), dict(want_other))
checks.append(f'Other items: {len(other)}, ₱{sum(r[8] for r in other):,}, by department the same as the report summary (report.json new_items)')
checks.append(f'All: {ni["n"]:,} items, ₱{ni["amount"]:,}')
dept_name = lambda i: title_case(names[i])
rows += other

# ---- summaries ----
def tally(rs):
    return {'n': len(rs), 'bicam': sum(r[8] for r in rs)}
TABS = [(k, t) for k, t, _ in LISTS] + [('other', 'Other budget items')]
tabs = []
for k, t in TABS:
    rs = [r for r in rows if r[1] == k]
    regions = defaultdict(list)
    for r in rs:
        regions[r[3]].append(r)
    offices = defaultdict(list)
    for r in rs:
        offices[r[4] or r[3] if k != 'other' else dept_name(r[6])].append(r)
    lines = defaultdict(list)
    for r in rs:
        if r[5]:
            lines[r[5]].append(r)
    tabs.append({
        'key': k, 'title': t, **tally(rs), 'of': list_of.get(k),
        'regions': sorted(({'name': n_, **tally(v)} for n_, v in regions.items()), key=lambda x: -x['bicam']),
        # DEOs for DPWH, provinces for HFEP, regions for FMR and NIA, departments for the other items
        'groups': sorted(({'name': n_, **tally(v)} for n_, v in offices.items()), key=lambda x: -x['bicam']),
        'lines': sorted(({'name': n_, **tally(v)} for n_, v in lines.items()), key=lambda x: -x['bicam']),
    })
by_region = defaultdict(lambda: defaultdict(list))
for r in rows:
    by_region[r[3]][r[1]].append(r)
regions = sorted(({'name': n_, **tally([r for v in tv.values() for r in v]), 'tabs': {k: tally(v) for k, v in tv.items()}}
                  for n_, tv in by_region.items()), key=lambda x: -x['bicam'])
lists_rows = [r for r in rows if r[1] != 'other']
sum_tabs = lambda part: {'n': sum(v['n'] for v in part.values()), 'bicam': sum(v['bicam'] for v in part.values())}

data = {
    '_': 'Projects and items only the bicameral conference committee report has: in neither the NEP, the House bill nor the Senate\'s version. '
         'Built by scripts/bicam/build_insertions.py for /bicam/2027/insertions.',
    'built_at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'fy': 2027,
    'total': tally(rows),
    'lists': tally(lists_rows),
    'tabs': tabs,
    'regions': regions,
    'dept_names': {i: dept_name(i) for i in sorted({r[6] for r in rows})},
    'not_counted': {
        'put_back_nep': {**sum_tabs(not_counted['put_back_nep']), 'tabs': not_counted['put_back_nep']},
        'new_amount': {**sum_tabs({k: {'n': v['n'], 'bicam': v['bicam']} for k, v in not_counted['new_amount'].items()}),
                       'tabs': not_counted['new_amount']},
    },
    'cols': COLS,
    'rows': rows,
    'checks': checks,
}
with open(os.path.join(OUT, 'insertions.json'), 'w') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
with open(os.path.join(OUT, 'insertions.csv'), 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['list', 'item', 'region', 'office_or_division', 'program_line', 'department', 'agency', 'expense_class', 'bicam_php',
                'bicam_document', 'bicam_pdf_page', 'id'])
    tab_title = dict(TABS)
    for r in rows:
        w.writerow([tab_title[r[1]], r[2], r[3], r[4] or '', r[5] or '', dept_name(r[6]), r[7] or '', r[11] or '', r[8], r[9], r[10], r[0]])
print('insertions:', data['total'], 'lists:', data['lists'], {t['key']: (t['n'], t['bicam']) for t in tabs})
for c in checks:
    print('  ok', c)
