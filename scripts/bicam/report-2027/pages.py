"""The committee report's PDF page for every line and project we matched to it: writes scripts/bicam/report-pages-2027.json
{"_": ..., "<GAA document>": {item id: PDF page}}, which scripts/bicam/add_pages.py writes onto the built files as `gp`.

From the maps the amounts came from (README.md, steps 3–5), on the patched data's ids:
  - farm-to-market roads, HFEP, NIA (annex-*-verified.csv, `enrolled_page`): Volume I-B;
  - DPWH projects (dpwh-map-verified.csv, `enrolled_page`): Volume I-C;
  - lines (line-match.json: a House line's report row, or a Senate / NEP-only line a report row was placed on):
    Volumes I-A and I-B; a House id that stands for more than one line (add_gaa.py's place ids) by its path, as
    assemble.py does;
  - DepEd's schools list (enrolled_deped_annex.csv, by region, division and school): Volume I-B.
Only verified matches; an item the report doesn't have, or one we couldn't place, gets no page. Items only the report
has already carry theirs (scripts/bicam/gaa-2027.json).

  python3 scripts/bicam/report-2027/pages.py [--out scripts/bicam/report-pages-2027.json]
"""
import argparse
import collections
import csv
import json
import re

W = '/data/bicam-report-2027/work/'
ap = argparse.ArgumentParser()
ap.add_argument('--out', default='scripts/bicam/report-pages-2027.json')
args = ap.parse_args()

norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower().replace('ñ', 'n'))
VOL = {'1a': 'gaa2027-vol-ia', '1b': 'gaa2027-vol-ib'}
R = json.load(open(W + 'map/bicam-rows-patched.json'))
M = json.load(open(W + 'map/line-match.json'))
T = json.load(open(W + 'map/line-targets.json'))
NIA_OVERRIDE = set(json.load(open(W + 'map/nia-moves.json'))['override'])
out: dict[str, dict[str, int]] = collections.defaultdict(dict)
why = collections.Counter()


def first_page(rows):
    pages = sorted({(r['volume'], int(r['pdf_page'])) for r in rows if r.get('pdf_page')}, key=lambda p: (p[0], p[1]))
    return pages[0] if pages else None


# Lines: a House id → its report row's page (only where the id is in one match), and the rows placed on other ids.
by_house = collections.defaultdict(list)
for o in M:
    for i in o['house_ids']:
        by_house[i].append(o)
hpath = {}
for o in M:
    for r in o['house_rows']:
        parts = r['pap_path'].split(' > ') + [r['region'], r['operating_unit'], r['sub_unit']]
        hpath[(norm(''.join(p for p in parts if p)), r['uacs_exp_cd'])] = o
placed = {}
for o in T['left'] + T['left2']:
    if o.get('placed_on') and o['enrolled_rows']:
        placed[o['placed_on']] = first_page(o['enrolled_rows'])

# DepEd's schools list: (region, division, school) → page.
school_page = {}
for r in csv.DictReader(open(W + 'lines/enrolled_deped_annex.csv')):
    if r['level'] == 'school' and r['pdf_page']:
        school_page.setdefault((norm(r['region']), norm(r['division']), norm(r['school'])), int(r['pdf_page']))

ANNEX = {}
for z in ('fmr', 'hfep', 'nia'):
    for r in csv.DictReader(open(W + f'map/annex-{z}-verified.csv')):
        ANNEX[r['bicam_id']] = r
VM = {r['item']: r for r in csv.DictReader(open(W + 'map/dpwh-map-verified.csv'))}

for b in R:
    i = b['id']
    page = None
    if b['kind'] == 'project':
        a = ANNEX.get(i)
        if a and a['verified'] == 'yes' and i not in NIA_OVERRIDE and a['enrolled_page']:
            page, k = ('gaa2027-vol-ib', int(a['enrolled_page'])), 'annex'
    elif b['kind'] == 'dpwh':
        r = VM.get(i)
        if r and r['verified'] == 'yes' and r['enrolled_page']:
            page, k = ('gaa2027-vol-ic', int(r['enrolled_page'])), 'dpwh'
    elif b.get('a'):
        region, division, school = b['labels'][-3:]
        p = school_page.get((norm(region), norm(division), norm(school)))
        if p:
            page, k = ('gaa2027-vol-ib', p), 'school'
    else:
        os_ = by_house.get(i)
        if os_ and len(os_) == 1:
            p = first_page(os_[0]['enrolled_rows'])
            if p:
                page, k = (VOL[p[0]], p[1]), 'line'
        elif i in placed and placed[i]:
            p = placed[i]
            page, k = (VOL[p[0]], p[1]), 'placed'
        elif not os_:
            o = hpath.get((norm(''.join(b['labels'])), b['e']))
            if o and len(o['house_rows']) == 1:
                p = first_page(o['enrolled_rows'])
                if p:
                    page, k = (VOL[p[0]], p[1]), 'path'
    if page:
        out[page[0]][i] = page[1]
        why[k] += 1
    else:
        why['none:' + b['kind'] + (':school' if b.get('a') else '')] += 1

body = {'_': 'The bicameral conference committee report’s (the GAA as enrolled, FY 2027) PDF page for each line and project '
             'matched to it, by GAA document: {item id: PDF page}. Written by scripts/bicam/report-2027/pages.py; '
             'add_pages.py puts them on the built files as `gp`.'}
for doc in sorted(out):
    body[doc] = dict(sorted(out[doc].items()))
with open(args.out, 'w') as f:
    json.dump(body, f, ensure_ascii=False, separators=(',', ':'))
    f.write('\n')
print('pages:', dict(why), {d: len(v) for d, v in out.items()})
