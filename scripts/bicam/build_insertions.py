"""build_insertions.py: every project and item the NEP didn't have, by where it first appeared (/bicam/2027/insertions).

Writes data/bicam/2027/insertions.json and .csv. An insertion is a project in the four project lists (DPWH, farm-to-market
roads, NIA, HFEP), or a line in the department budgets, with no NEP amount that a later version funds. Its origin is the
first version that has it:

  - house:  the House bill (third reading) has it;
  - senate: the House bill doesn't, the Senate's version (third reading) does;
  - bicam:  neither chamber has it, the bicameral conference committee report does ("Bicam report only" on the program
            pages: `added`).

and what became of it in the report: `kept` (the report funds it; for a House insertion, the Senate had it too),
`restored` (a House insertion the Senate removed and the report funds again) or `dropped` (not in the report).

Jason, 2026-12-27: "Create a dedicated bicam insertions page not just for DPWH but all the other annexes as well", then
"Can we also include insertions not just in the bicam but also was made in the house and senate? We need to know where it
originated. So basically a filter for house, senate, bicam against the NEP".

Not counted: unprogrammed appropriations (our NEP data doesn't itemize them, and the NEP's unprogrammed total is the House
bill's), the Senate's changes we can't place on a line ("Rest of the Senate's change"), and the bicam's unitemized
changes (`u:`). Also counted apart, for the page's "not counted here" note, the two labels readers confuse with
insertions: NEP projects restored by the bicam (`put_back_nep`) and the program pages' "New" amounts (`new_amount`).

The build stops if a figure disagrees with the program pages (summary.json) or the report summary (report.json: the
bicam's new items, the House and Senate insertions in the project lists).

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
    ('dpwh', 'DPWH projects'),
    ('fmr', 'Farm-to-market roads'),
    ('nia', 'Irrigation (NIA)'),
    ('hfep', 'Health facilities (HFEP)'),
]
PROGRAM_DEPT = {
    'dpwh': 'department-of-public-works-and-highways', 'fmr': 'department-of-agriculture',
    'nia': 'budgetary-support-to-government-corporations', 'hfep': 'department-of-health',
}
UA = 'unprogrammed-appropriations'
SENATE_ANNEX_A = 'senate-r3-annex-a'  # the document a department line's Senate page (`sp`) is in
ORIGINS = ('house', 'senate', 'bicam')
VERSIONS = ('nep', 'house', 'senate', 'bicam')
COLS = ['id', 'tab', 'from', 'status', 'title', 'region', 'office', 'line', 'dept', 'agency', 'house', 'senate', 'bicam',
        'doc', 'page', 'exp']
I = {c: i for i, c in enumerate(COLS)}


def region_name(r):
    """One name per region: the lists print "REGION IVA - CALABARZON", "MIMAROPA Region", "Cordillera Administrative Region"."""
    if not r:
        return 'No region given'
    u = r.upper()
    if 'MIMAROPA' in u or re.search(r'\bIV-?B\b', u):
        return 'MIMAROPA'
    if 'CALABARZON' in u or re.search(r'\bIV-?A\b', u):
        return 'Region IV-A'
    if 'CORDILLERA' in u or u in ('CAR',) or '(CAR)' in u or re.search(r'-\s*CAR\b', u):
        return 'CAR'
    if 'BANGSAMORO' in u or 'BARMM' in u:
        return 'BARMM'
    if 'NEGROS ISLAND' in u or '(NIR)' in u or re.search(r'-\s*NIR\b', u):
        return 'NIR'
    if 'NATIONAL CAPITAL' in u or u == 'NCR' or '(NCR)' in u or re.search(r'-\s*NCR\b', u):
        return 'NCR'
    m = re.match(r'REGION(?:AL (?:OFFICE|FIELD UNIT))?\s*-?\s*([IVX]+)\b', u)
    return f'Region {m.group(1)}' if m else r


def status_of(origin, s, b):
    if b <= 0:
        return 'dropped'
    return 'restored' if origin == 'house' and s <= 0 else 'kept'


rows = []
list_of = {}  # each list's projects the report funds, and their total: what a tab's share is of
# Each list's whole budget and its projects with an amount, in every version: the overview's baseline, the NEP (Jason,
# 2026-12-28: "can we add the NEP values as it's our baseline of comparison on how things moved"). The other lines' is the
# rest of the programmed budget.
whole = {}
nep_none = {}  # each list's bicam amount on projects the NEP has no amount for: what the report funds of its insertions
not_counted = {'put_back_nep': {}, 'new_amount': {}, 'senate_nep': {}}
checks = []
report = json.load(open(os.path.join(OUT, 'report.json')))
want_house = report['insertions']['house']
want_senate = report['insertions']['senate']
# report.json (build_report.py reads the change report's items) predates one correction of 2026-12-24 the program pages have:
# Taysan's ₱10M (`house-reading:12949`, docs/bicam-2027.md "Corrections") is still the NEP line `stage:17422` put back there,
# so its House insertions' bicam amount is ₱10M less. The check allows exactly that.
REPORT_JSON_LAG = {'dpwh:house-reading:12949': 10_000_000}
for key, title in LISTS:
    t = pq.read_table(os.path.join(OUT, 'programs', key, 'projects.parquet')).to_pylist()
    summary = json.load(open(os.path.join(OUT, 'programs', key, 'summary.json')))
    list_of[key] = {'n': sum(1 for r in t if (r['bicam_php'] or 0) > 0), 'bicam': summary['bicam_php']}
    whole[key] = {**{v: summary[f'{v}_php'] for v in VERSIONS}, 'count': {v: sum(1 for r in t if (r[f'{v}_php'] or 0) > 0) for v in VERSIONS},
                  # projects whose amount in the report isn't the NEP's: added, removed, raised or cut (Jason, 2026-12-28)
                  'changed': sum(1 for r in t if (r['nep_php'] or 0) != (r['bicam_php'] or 0))}
    assert all(sum(r[f'{v}_php'] or 0 for r in t) == whole[key][v] for v in VERSIONS), f'{key}: its projects against summary.json'
    nep_none[key] = sum(r['bicam_php'] or 0 for r in t if not (r['nep_php'] or 0) > 0)
    _rp = report['programs'][key]
    assert all(_rp[v] == whole[key][v] for v in VERSIONS) and _rp.get('count') == whole[key]['count'], \
        f'{key}: the whole list {whole[key]} against report.json {_rp.get("count")}'
    senate_nep = {'n': 0, 'senate': 0, 'bicam': 0}  # the Senate's restorations of NEP projects: in report.json's Senate count
    for r in sorted(t, key=lambda r: -max(r['bicam_php'] or 0, r['senate_php'] or 0, r['house_php'] or 0)):
        n, h, s, b = (r[c] or 0 for c in ('nep_php', 'house_php', 'senate_php', 'bicam_php'))
        if n:
            if not h and s:
                senate_nep['n'] += 1
                senate_nep['senate'] += s
                senate_nep['bicam'] += b
            continue
        origin = 'house' if h > 0 else 'senate' if s > 0 else 'bicam' if b > 0 else None
        if origin is None:
            continue
        assert (origin == 'bicam') == (r['move'] == 'added'), (r['id'], r['move'])
        st = status_of(origin, s, b)
        doc, page = (r['bicam_doc'], r['bicam_page']) if b > 0 else (r[f'{origin}_doc'], r[f'{origin}_page'])
        assert doc and page, f'{r["id"]}: no page in the {"report" if b > 0 else origin}'
        rows.append([r['id'], key, origin, st, r['title'], region_name(r['region']), r['office'] if key != 'fmr' else None,
                     r['pap'] if key in ('dpwh', 'nia') else None, PROGRAM_DEPT[key], None, h, s, b, doc, page, None])

    mine = [x for x in rows if x[I['tab']] == key]
    pick = lambda o, st=None: [x for x in mine if x[I['from']] == o and (st is None or x[I['status']] in st)]
    sums = lambda rs: {'n': len(rs), **{c: sum(x[I[c]] for x in rs) for c in ('house', 'senate', 'bicam')}}
    # The bicam's: the program page's "Bicam report only".
    got, want = sums(pick('bicam')), summary['parts']['new']
    assert (got['n'], got['bicam']) == (want['n'], want['bicam']), f'{key}: bicam {got} against summary.json parts.new {want}'
    # The House's: report.json's House insertions (no NEP amount, a House amount), all and the ones the report drops.
    got, want = sums(pick('house')), want_house['all'][key]
    got['bicam'] -= sum(REPORT_JSON_LAG.get(x[0], 0) for x in pick('house'))
    assert all(got[c] == want[c] for c in got), f'{key}: House {got} against report.json {want}'
    got_out, want_out = sums(pick('house', ('dropped',))), want_house['removed'][key]
    assert all(got_out[c] == want_out[c] for c in got_out), f'{key}: House dropped {got_out} against report.json {want_out}'
    # The Senate's: report.json counts every project the House bill lacks and the Senate has, the NEP's ones too.
    got, want = sums(pick('senate')), want_senate['all'][key]
    assert got['n'] + senate_nep['n'] == want['n'] and got['senate'] + senate_nep['senate'] == want['senate'] \
        and got['bicam'] + senate_nep['bicam'] == want['bicam'], f'{key}: Senate {got} + NEP {senate_nep} against report.json {want}'
    h_, s_, b_ = len(pick('house')), len(pick('senate')), len(pick('bicam'))
    checks.append(f'{title}: {h_:,} from the House bill, {s_:,} from the Senate ({senate_nep["n"]} more the NEP had), '
                  f'{b_:,} only in the bicam report; the same as the program page and the report summary')

    not_counted['senate_nep'][key] = {'n': senate_nep['n'], 'senate': senate_nep['senate'], 'bicam': senate_nep['bicam']}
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

# ---- every other line: in a department's tree with no NEP amount and an amount in a later version ----
GENERIC = {'REGULAR PROGRAMS', 'A. REGULAR PROGRAMS', 'Operations', 'General Administration and Support', 'Support to Operations',
           'Locally-Funded Project(s)', 'Locally - Funded Project(s)', 'PROJECT(S)', 'B. PROJECT(S)', 'PROJECTS',
           'Foreign-Assisted Project(s)', 'PURPOSE(S)', 'General Management and Supervision'}
# Any case: the Senate's inserted headings are Annex A's capitals ("REGION III - CENTRAL LUZON", "REGIONAL OFFICE - III"; 2026-12-28).
PLACE = re.compile(r'^(National Capital Region|Cordillera Administrative Region|Region\b|Bangsamoro|Negros Island Region|Nationwide|'
                   r'Central Office$|Regional Office|Division of\b)|\((NCR|CAR|BARMM|NIR)\)', re.I)
REGION = re.compile(r'^(National Capital Region|Cordillera Administrative Region|Region\b|Bangsamoro|Negros Island Region)', re.I)
# A Senate line the House bill has no heading for sits in a node of its own, after the House line its instruction names; the
# node's label is the Senate's heading path run together ("PSS on the National Livestock Program National Capital Region
# (NCR) Central Office"), so its name, office and region come from the label, not from where the node sits.
REGION_NAMES = (r'Ilocos|Cagayan Valley|Central Luzon|CALABARZON|MIMAROPA|Bicol|Western Visayas|Central Visayas|Eastern Visayas|'
                r'Zamboanga Peninsula|Northern Mindanao|Davao|SOCCSKSARGEN|Caraga')
LABEL_REGION = re.compile(r'National Capital Region(?:\s*\(NCR\))?|Cordillera Administrative Region(?:\s*\(CAR\))?|'
                          r'Bangsamoro Autonomous Region in Muslim Mindanao(?:\s*\(BARMM\))?|Negros Island Region(?:\s*\(NIR\))?|'
                          rf'\bRegion\s*(?:IV-?A|IV-?B|[IVX]+)\b(?:\s*-\s*(?:{REGION_NAMES})\b)?', re.I)
LABEL_OFFICE = re.compile(r'\b(?:Regional (?:Field Unit|Office)\s*-\s*(?:IV-?A|IV-?B|[IVX]+|CAR|NCR|BARMM|NIR)\b|Central Office)', re.I)
LABEL_GENERIC = re.compile(r'\b(?:[AB]\.\s*)?PROJECTS?\s*(?:\(\s*S\s*\))?(?=\s|$)|\bLocally\s*-?\s*Funded\s+Projects?(?:\s*\(s\))?', re.I)
EXPENSE = {'1': 'PS', '2': 'MOOE', '3': 'FinEx', '6': 'CO'}  # CLASS_LABEL in src/lib/bicam.ts
SMALL = re.compile(r'(?<!^)\b(Of|And|The|To|For|In|On|At|Sa|Ng|Mga)\b')
title_case = lambda s: SMALL.sub(lambda m: m.group(0).lower(), s.title()) if s.isupper() else s
num = lambda v: int(v) if v not in (None, '', '0') else 0
other = []
# An expense class a version adds to a printed line the NEP already funds (Davao Regional Medical Center's Capital Outlays,
# ₱50M in the bicam, beside the NEP's PS and MOOE): not an insertion, as the line is the NEP's (Jason, 2026-12-28: "We can now
# consider it as a non-insertions because there is a line item for its parent there"; for every version, not only the
# bicam's). Counted apart, with their rows (`not_counted.new_class`).
apart = []
left_out = defaultdict(lambda: {'n': 0, 'house': 0, 'senate': 0, 'bicam': 0})  # what isn't counted, by why
names = {}
for fn in sorted(os.listdir(os.path.join(OUT, 'd'))):
    d = json.load(open(os.path.join(OUT, 'd', fn)))
    names[d['id']] = d['name']
    if d['id'] == PROGRAM_DEPT['dpwh']:
        continue  # DPWH's are its project list's (the DPWH tab); its tree has no other line without an NEP amount
    for ag in d['agencies']:
        agency = title_case(ag['name'])
        unit = lambda s: PLACE.search(s) or s.lower().startswith(ag['name'].lower())

        def walk(nodes, path):
            for nd in nodes:
                p = path + [nd.get('l') or '']
                nep_line = any(num(y.get('n')) > 0 for y in nd.get('x') or [])
                for x in nd.get('x') or []:
                    n, h, s, b = (num(x.get(c)) for c in 'nhsb')
                    if n or not (h > 0 or s > 0 or b > 0):
                        continue
                    origin = 'house' if h > 0 else 'senate' if s > 0 else 'bicam'
                    why = 'ua' if d['id'] == UA else 'rest' if x['id'].startswith('r:') else 'unitemized' if x['id'].startswith('u:') else None
                    if why:
                        for c, v in (('house', h), ('senate', s), ('bicam', b)):
                            left_out[f'{why}:{origin}'][c] += v
                        left_out[f'{why}:{origin}']['n'] += 1
                        continue
                    assert x.get('o') == {'house': 'house', 'senate': 'senate', 'bicam': 'gaa'}[origin], (d['id'], x)
                    office = line = None
                    if nd.get('k') == 'senate':
                        label = nd['l']
                        rm = LABEL_REGION.search(label)
                        om = LABEL_OFFICE.search(label)
                        rest = LABEL_GENERIC.sub(' ', LABEL_OFFICE.sub(' ', LABEL_REGION.sub(' ', label)))
                        rest = re.sub(r'\s+', ' ', rest).strip(' -,')
                        office = om.group(0) if om and om.group(0).lower() != 'central office' else None
                        if office:  # "REGIONAL OFFICE- IVA" → "Regional Office - IVA"
                            office = re.sub(r'\s*-\s*', ' - ', re.sub(r'(?i)^regional (office|field unit)', lambda m: 'Regional ' + m.group(1).title(), office))
                        region = 'Central Office' if om and om.group(0).lower() == 'central office' else \
                            region_name(rm.group(0)) if rm else region_name(office) if office else 'No region given'
                        if rest:
                            name = rest
                        else:  # a place only: the line is the heading above it (the Senate inserted it among its places)
                            named = [q for q in p[:-1] if q and not unit(q) and q not in GENERIC]
                            name, line = (named[-1], named[-2] if len(named) > 1 else None) if named else (label, None)
                    else:
                        # The line's own heading is the deepest that is neither a place (region, office, school division, a
                        # university's campus) nor a generic one; the heading above it is its program or activity.
                        named = [q for q in p if q and not unit(q) and q not in GENERIC] or [q for q in p if q and not unit(q)]
                        offices = [q for q in p if q and unit(q) and not REGION.match(q) and q != 'Central Office']
                        region = 'Central Office' if 'Central Office' in p else region_name(next((q for q in p if REGION.match(q)), None))
                        name, line, office = named[-1], named[-2] if len(named) > 1 else None, offices[-1] if offices else None
                    st = status_of(origin, s, b)
                    if b > 0 and x.get('gp'):
                        doc, page = x['gp']
                    elif origin == 'bicam':
                        raise SystemExit(f'{x["id"]}: no page in the report')
                    elif origin == 'house':
                        assert x.get('p'), f'{x["id"]}: no House page'
                        doc, page = x['p'][0], x['p'][1]
                    else:
                        assert x.get('sp'), f'{x["id"]}: no Senate page'
                        doc, page = SENATE_ANNEX_A, x['sp']
                    (apart if nep_line else other).append([x['id'], 'other', origin, st, name, region, office, line, d['id'],
                                                           agency, h, s, b, doc, page, EXPENSE.get(str(x.get('e')), None)])
                walk(nd.get('c') or [], p)
        walk(ag['tree'], [])
# Annex departments' trees hold their lists' projects as `pj`, not `x`; their other lines count here.
other.sort(key=lambda r: -max(r[I['bicam']], r[I['senate']], r[I['house']]))
apart.sort(key=lambda r: -max(r[I['bicam']], r[I['senate']], r[I['house']]))

# The bicam's own: the report summary's new items, in all and (the other lines) by department.
ni = report['new_items']
# report.json (2026-12-23) still counts as new the report lines our Senate parse had missed (relink-2027.json
# `senate_annex`, 2026-12-27): here they are the Senate's lines, so the check takes them out of its counts.
_here = os.path.dirname(os.path.abspath(__file__))
_gaa = {x['id']: x for x in json.load(open(os.path.join(_here, 'gaa-2027.json')))['lines']}
# HFEP's (2026-12-28) aren't: build_report.py takes HFEP's facilities from the program page.
_annex = [r for r in json.load(open(os.path.join(_here, 'relink-2027.json')))['lines']
          if r.get('kind') == 'senate_annex' and not r['line'].startswith('hfep:')]
# It also counts the bicam's new expense classes on NEP lines (`apart`), which aren't insertions here.
_apart_bicam = [r for r in apart if r[I['from']] == 'bicam']
ni_n = ni['n'] - len(_annex) - len(_apart_bicam)
ni_amount = ni['amount'] - sum(r['b'] for r in _annex) - sum(r[I['bicam']] for r in _apart_bicam)
bicam_rows = [r for r in rows + other if r[I['from']] == 'bicam']
assert len(bicam_rows) == ni_n and sum(r[I['bicam']] for r in bicam_rows) == ni_amount, 'bicam against report.json new_items'
want_other = defaultdict(lambda: [0, 0])
for g in ni['groups']:
    if g['type'] == 'line':
        want_other[g['department'].lower()][0] += g['n']
        want_other[g['department'].lower()][1] += g['amount']
for r in _annex:
    dname = names[_gaa[r['line']]['dept']].lower()
    want_other[dname][0] -= 1
    want_other[dname][1] -= r['b']
for r in _apart_bicam:
    want_other[names[r[I['dept']]].lower()][0] -= 1
    want_other[names[r[I['dept']]].lower()][1] -= r[I['bicam']]
for k in [k for k, v in want_other.items() if v == [0, 0]]:
    del want_other[k]  # a department whose only new lines in report.json were these
got_other = defaultdict(lambda: [0, 0])
for r in other:
    if r[I['from']] == 'bicam':
        got_other[names[r[I['dept']]].lower()][0] += 1
        got_other[names[r[I['dept']]].lower()][1] += r[I['bicam']]
assert dict(got_other) == dict(want_other), (dict(got_other), dict(want_other))
oc = {o: sum(1 for r in other if r[I['from']] == o) for o in ORIGINS}
checks.append(f'Other lines: {oc["house"]:,} from the House bill, {oc["senate"]:,} from the Senate, {oc["bicam"]} only in the bicam report '
              f'(by department the same as the report summary)')
checks.append(f'Only in the bicam report, all lists: {ni_n:,} items, ₱{ni_amount:,} (report.json new_items, less the '
              f'{len(_annex)} Senate annex lines and {len(_apart_bicam)} new expense class(es) on NEP lines it counted)')
ac = {o: sum(1 for r in apart if r[I['from']] == o) for o in ORIGINS}
checks.append(f'New expense classes on NEP lines, not counted: {ac["house"]:,} from the House bill, {ac["senate"]:,} from the Senate, '
              f'{ac["bicam"]} from the bicam report; ₱{sum(r[I["bicam"]] for r in apart):,} in the report')
dept_name = lambda i: title_case(names[i])
rows += other

# ---- totals, by origin and what became of it ----
def tally(rs):
    out = {}
    for o in ORIGINS:
        mine = [r for r in rs if r[I['from']] == o]
        out[o] = {
            'n': len(mine), 'at': sum(r[I[o]] for r in mine),  # the amount in the version that inserted it
            **{st: {'n': len(g), 'bicam': sum(r[I['bicam']] for r in g), 'at': sum(r[I[o]] for r in g)}
               for st in ('kept', 'restored', 'dropped') for g in [[r for r in mine if r[I['status']] == st]]},
        }
    return out

TABS = LISTS + [('other', 'Other budget lines')]
STR_COLS = ('region', 'office', 'line', 'dept', 'agency', 'doc')
strs = sorted({r[I[c]] for r in rows + apart for c in STR_COLS if r[I[c]] is not None})
_ix = {v: i for i, v in enumerate(strs)}
strs_ix = lambda v: None if v is None else _ix[v]
lists_rows = [r for r in rows if r[I['tab']] != 'other']
sum_tabs = lambda part: {'n': sum(v['n'] for v in part.values()), 'bicam': sum(v['bicam'] for v in part.values())}
# The overview reads a list in the report as its insertions plus the NEP's own projects: every peso of it on a project the NEP
# has no amount for is an insertion counted here.
for k, _ in LISTS:
    _funded = sum(r[I['bicam']] for r in rows if r[I['tab']] == k and r[I['bicam']] > 0)
    assert _funded == nep_none[k], f'{k}: insertions in the report ₱{_funded:,} against ₱{nep_none[k]:,} on projects without an NEP amount'
_prog = report['totals']['programmed']
whole_lists = {**{v: sum(whole[k][v] for k, _ in LISTS) for v in VERSIONS},
               'count': {v: sum(whole[k]['count'][v] for k, _ in LISTS) for v in VERSIONS}, 'changed': sum(whole[k]['changed'] for k, _ in LISTS)}
# The other lines: the rest of the programmed budget, counted by printed line (report.json `counts`: build_report.py counts
# them and checks that they, with what the project-carrying lines have beyond their projects and the bookkeeping rows, make up
# the programmed budget less the four lists to the peso).
_pc = report['counts']['programmed']
assert _pc['projects'] == whole_lists['count'], f'the four lists\' projects {whole_lists["count"]} against report.json {_pc["projects"]}'
_count, _changed = _pc['lines'], _pc['lines_changed']
whole['other'] = {**{v: _prog[v] - whole_lists[v] for v in VERSIONS}, 'count': _count, 'changed': _changed}
whole_all = {**{v: _prog[v] for v in VERSIONS}, 'count': {v: whole_lists['count'][v] + _count[v] for v in VERSIONS},
             'changed': whole_lists['changed'] + _changed}
checks.append(f'Other lines: {_count["nep"]:,} printed lines with an amount in the NEP, {_count["bicam"]:,} in the report, {_changed:,} '
              f'changed (report.json counts)')
checks.append('The whole lists, NEP to the bicam report: ' + '; '.join(
    f'{t} ₱{whole[k]["nep"]:,} ({whole[k]["count"]["nep"]:,} projects) to ₱{whole[k]["bicam"]:,} ({whole[k]["count"]["bicam"]:,})' for k, t in LISTS)
    + f'; the programmed budget ₱{_prog["nep"]:,} in the NEP and ₱{_prog["bicam"]:,} in the report (report.json), the other lines the rest')
for k in ('ua', 'rest', 'unitemized'):
    for o in ORIGINS:
        left_out.setdefault(f'{k}:{o}', {'n': 0, 'house': 0, 'senate': 0, 'bicam': 0})
data = {
    '_': 'Projects and lines the NEP didn\'t have, by the version that first has them (the House bill, the Senate\'s version or the '
         'bicameral conference committee report) and what became of them in the report. Built by scripts/bicam/build_insertions.py '
         'for /bicam/2027/insertions.',
    'built_at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'fy': 2027,
    'all': tally(rows),
    'lists': tally(lists_rows),
    'tabs': [{'key': k, 'title': t, 'of': list_of.get(k), 'whole': whole[k], 'origins': tally([r for r in rows if r[I['tab']] == k])}
             for k, t in TABS],
    # The four lists' and the whole programmed budget's, in every version (`count`: projects, and for the other lines printed
    # lines, with an amount; `changed`: those whose amount in the report isn't the NEP's).
    'whole': {'lists': whole_lists, 'all': whole_all},
    'dept_names': {i: dept_name(i) for i in sorted({r[I['dept']] for r in rows + apart})},
    'not_counted': {
        'put_back_nep': {**sum_tabs(not_counted['put_back_nep']), 'tabs': not_counted['put_back_nep']},
        'new_amount': {**sum_tabs({k: {'n': v['n'], 'bicam': v['bicam']} for k, v in not_counted['new_amount'].items()}),
                       'tabs': not_counted['new_amount']},
        # projects the NEP had, the House bill didn't and the Senate put back (in report.json's Senate insertions)
        'senate_nep': {**sum_tabs(not_counted['senate_nep']), 'senate': sum(v['senate'] for v in not_counted['senate_nep'].values()),
                       'tabs': not_counted['senate_nep']},
        # unprogrammed appropriations (no NEP itemization to check against), the Senate's unplaced changes, the bicam's unitemized ones
        'left_out': dict(sorted(left_out.items())),
        # an expense class a version adds to a line the NEP funds: by origin (as `all`), and the rows (as `rows`)
        'new_class': {'origins': tally(apart),
                      'rows': [[strs_ix(v) if COLS[i] in STR_COLS else v for i, v in enumerate(r)] for r in apart]},
    },
    'cols': COLS,
    # The repeated text fields (STR_COLS) are indexes into `strs`, which halves the file.
    'str_cols': list(STR_COLS),
    'strs': strs,
    'rows': [[strs_ix(v) if COLS[i] in STR_COLS else v for i, v in enumerate(r)] for r in rows],
    'checks': checks,
}
with open(os.path.join(OUT, 'insertions.json'), 'w') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
ORIGIN_NAME = {'house': 'House bill', 'senate': 'Senate', 'bicam': 'Bicam report'}
STATUS_NAME = {'kept': 'In the bicam report', 'restored': 'Removed by the Senate, restored in the bicam report', 'dropped': 'Not in the bicam report'}
with open(os.path.join(OUT, 'insertions.csv'), 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['list', 'first_in', 'in_bicam_report', 'item', 'region', 'office_or_division', 'program_line', 'department', 'agency',
                'expense_class', 'nep_php', 'house_php', 'senate_php', 'bicam_php', 'page_document', 'pdf_page', 'id'])
    tab_title = dict(TABS)
    for r in rows:
        w.writerow([tab_title[r[I['tab']]], ORIGIN_NAME[r[I['from']]], STATUS_NAME[r[I['status']]], r[I['title']], r[I['region']],
                    r[I['office']] or '', r[I['line']] or '', dept_name(r[I['dept']]), r[I['agency']] or '', r[I['exp']] or '', 0,
                    r[I['house']], r[I['senate']], r[I['bicam']], r[I['doc']], r[I['page']], r[I['id']]])
size = os.path.getsize(os.path.join(OUT, 'insertions.json'))
print(f'insertions: {len(rows):,} rows, {size / 1e6:.2f} MB')
for o in ORIGINS:
    a = data['all'][o]
    print(f'  {o:7} {a["n"]:>6,} at ₱{a["at"] / 1e9:8.2f}B; in the report {a["kept"]["n"] + a["restored"]["n"]:>6,} ₱{(a["kept"]["bicam"] + a["restored"]["bicam"]) / 1e9:8.2f}B; dropped {a["dropped"]["n"]:,}')
for t in data['tabs']:
    print('  ', t['key'], {o: (v['n'], round(v['at'] / 1e9, 3)) for o, v in t['origins'].items()})
print('  new expense classes on NEP lines', {o: (v['n'], round(v['at'] / 1e9, 3)) for o, v in data['not_counted']['new_class']['origins'].items()})
print('  left out', {k: (v['n'], round(max(v['house'], v['senate'], v['bicam']) / 1e9, 2)) for k, v in data['not_counted']['left_out'].items() if v['n']})
for c in checks:
    print('  ok', c)
