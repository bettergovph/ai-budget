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
hpath = {}  # (agency, path, expense class) → the match; the agency matters: every agency has a "General Management and Supervision"
two = set()
for o in M:
    for r in o['house_rows']:
        parts = r['pap_path'].split(' > ') + [r['region'], r['operating_unit'], r['sub_unit']]
        key = (norm(r['agency']), norm(''.join(p for p in parts if p)), r['uacs_exp_cd'])
        if hpath.get(key, o) is not o:
            two.add(key)
        hpath[key] = o
for key in two:  # one path in two matches: no page rather than a guess
    del hpath[key]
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
            o = hpath.get((norm(b['agency']), norm(''.join(b['labels'])), b['e']))
            if o and len(o['house_rows']) == 1:
                p = first_page(o['enrolled_rows'])
                if p:
                    page, k = (VOL[p[0]], p[1]), 'path'
    if page:
        out[page[0]][i] = page[1]
        why[k] += 1
    else:
        why['none:' + b['kind'] + (':school' if b.get('a') else '')] += 1

# By hand, each checked on its page (scripts/bicam/verify_bicam.py checks every page link):
#  - Senate-only lines the report prints on their agency's row (no House row to match them by): 2026-12-24;
#  - Volume I-A's National Privacy Commission line (the report's own item, 1 page earlier; since 2026-12-28 the Senate's
#    line, relink-2027.json `senate_annex`) and Taysan's second line, which is printed under 12949 (relink-2027.json
#    `printed`): 2026-12-24.
PAGE_FIX = {
    's:1ab8f71af8': ('gaa2027-vol-ib', 33),    # National Labor Relations Commission, Central Office, CO 200,000,000
    's:5ba72acc12': ('gaa2027-vol-ia', 1140),  # Human Settlements Adjudication Commission, Central Office, CO 16,000,000
    's:00dad9e659': ('gaa2027-vol-ia', 816),   # Northern Bukidnon State College, GMS, MOOE 1,000,000
    's:01eefeb13d': ('gaa2027-vol-ia', 15),    # Senate Electoral Tribunal, GMS, CO 19,906,000
    's:077a9487e2': ('gaa2027-vol-ib', 309),   # Council for the Welfare of Children, GMS, CO 6,000,000
    's:2288f5a1a8': ('gaa2027-vol-ib', 546),   # Philippine Competition Commission, GMS, CO 5,000,000
    's:355e476737': ('gaa2027-vol-ib', 260),   # PCIEERD, GMS, CO 5,000,000
    's:39cd0a086c': ('gaa2027-vol-ib', 599),   # Career Executive Service Board, GMS, CO 13,251,000
    's:3b40cb1d2b': ('gaa2027-vol-ib', 276),   # Philippine Textile Research Institute, GMS, CO 20,000,000
    's:7ac10dd591': ('gaa2027-vol-ib', 504),   # MTRCB, GMS, MOOE 2,361,000
    's:f5d743fd1b': ('gaa2027-vol-ib', 504),   # MTRCB, GMS, CO 17,394,000
    's:7f0fce89e2': ('gaa2027-vol-ia', 1124),  # National Nutrition Council, GMS, CO 25,600,000
    's:8c862c1cfa': ('gaa2027-vol-ia', 488),   # National Museum of the Philippines, GMS, CO 40,218,000
    's:99da7651aa': ('gaa2027-vol-ib', 518),   # National Library of the Philippines, GMS, CO 54,039,000
    's:9a59f0d9f0': ('gaa2027-vol-ia', 492),   # Philippine High School for the Arts, GMS, CO 8,295,000
    's:a85c558f83': ('gaa2027-vol-ib', 84),    # Office of Civil Defense, GMS, CO 302,700,000
    's:ced413ff5e': ('gaa2027-vol-ia', 1156),  # National Privacy Commission, GMS, CO 4,000,000 (was g:c2665d9505)
}
PAGE_DROP = {'dpwh:stage:17422'}
# HFEP, 2026-12-28 (docs/bicam-2027.md, "HFEP per component"): the Senate's Ospital ng Maynila line is infrastructure and
# the report prints equipment (its own line, gaa-2027.json), so the Senate line has no page; the side-by-side list now
# pairs each facility's rows by component, so Lung Center of the Philippines' infrastructure line (senate-hfep-718,
# which took in senate-r2-hfep-771) is on page 1201 and its equipment line is senate-r2-hfep-754; Tabuelan, Cebu
# Polyclinic is the Senate's restored line (senate-hfep-599), not the NEP's row; and the Senate rows for Teresita L.
# Jalandoni Provincial Hospital, Lanao del Norte Provincial Hospital - Baroy and Dauis Super Health Center are the
# House lines' raises (scripts/senate-cr/map_hfep.py), whose pages those lines have.
PAGE_DROP |= {'hfep:senate-r2-hfep-632', 'hfep:senate-r2-hfep-771', 'hfep:nep_hfep:p4:r22|medical_equipment',
              'hfep:senate-hfep-665', 'hfep:senate-hfep-677', 'hfep:senate-r2-hfep-608'}
PAGE_FIX.update({
    'hfep:senate-hfep-718': ('gaa2027-vol-ib', 1201),
    'hfep:senate-r2-hfep-754': ('gaa2027-vol-ib', 1196),
    'hfep:senate-hfep-599': ('gaa2027-vol-ib', 1185),
})
# A report line relinked to the Senate's line (relink-2027.json `senate_annex`: DepEd's Annex A-2.a schools, 2026-12-28)
# keeps its page, on the Senate line's id.
for o in json.load(open('scripts/bicam/relink-2027.json'))['lines']:
    if o.get('kind') == 'senate_annex':
        for d in out:
            if o['line'] in out[d]:
                out[d].setdefault(o['item'], out[d].pop(o['line']))
                why['relinked'] += 1
for i, (doc, pg) in PAGE_FIX.items():
    for d in out:
        out[d].pop(i, None)
    out[doc][i] = pg
    why['fix'] += 1
for i in PAGE_DROP:
    for d in out:
        out[d].pop(i, None)

body = {'_': 'The bicameral conference committee report’s (the GAA as enrolled, FY 2027) PDF page for each line and project '
             'matched to it, by GAA document: {item id: PDF page}. Written by scripts/bicam/report-2027/pages.py; '
             'add_pages.py puts them on the built files as `gp`.'}
for doc in sorted(out):
    body[doc] = dict(sorted(out[doc].items()))
with open(args.out, 'w') as f:
    json.dump(body, f, ensure_ascii=False, separators=(',', ':'))
    f.write('\n')
print('pages:', dict(why), {d: len(v) for d, v in out.items()})
