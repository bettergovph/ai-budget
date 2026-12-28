"""The headings the committee report prints each DPWH project under (Volume I-C): writes
scripts/bicam/report-headings-2027.json, which scripts/bicam/regroup_dpwh.py reads to group the DPWH page's projects
the way the report does.

Volume I-C's projects, each with the headings above it, come from work/dpwh/enrolled-projects.csv (scripts/dpwh/
rows.py → tree.py → parse3.py → flat.py: the PDF's words by position, every heading checked against the projects under
it). Each line the report prints a project as (dpwh_sections.printed_parts: its page, amount and wording; a project the
report prints as several lines, relink-2027.json: each line) is matched to the row on the same page with the same
amount, the closest wording first, each row once. Every row must be matched, and every line.

A path is [program, the heading above the activity, activity, region, office, Central Office's region]:
  - program: the report's (dpwh_sections.NAMES: five programs, then Locally-Funded and Foreign-Assisted Projects);
  - activity: the heading right above the region (Volume I-C's last heading before the places: "BIP - Multi-Purpose
    Buildings/ Facilities to support Social Services"), in full (the rows keep its first line), and the first line of
    the one above it (a sub-program: "Basic Infrastructure Program (BIP)"), which regroup_dpwh.py needs to check
    Volume I-B's totals (it prints some activities as one: Water Supply, Septage and Sewerage, and Rainwater Collector
    Systems);
  - foreign-assisted projects: Volume I-C prints them under National Capital Region › Central Office, then by program.

Run after scripts/bicam/run.sh's add_pages.py step, when the report's lines or the relinks change:
  python3 scripts/bicam/report-2027/headings.py [--data data/bicam/2027] [--out scripts/bicam/report-headings-2027.json]
"""
import argparse
import collections
import csv
import difflib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import dpwh_sections  # noqa: E402

W = '/data/bicam-report-2027/work/'
ap = argparse.ArgumentParser()
ap.add_argument('--data', default='data/bicam/2027')
ap.add_argument('--rows', default=W + 'dpwh/enrolled-projects.csv')
ap.add_argument('--out', default=os.path.join(os.path.dirname(HERE), 'report-headings-2027.json'))
args = ap.parse_args()

PROGRAM = {'CONVERGENCE AND SPECIAL SUPPORT PROGRAM': 'Convergence and Special Support Program',
           'LOCALLY-FUNDED PROJECTS': 'Locally-Funded Projects', 'FOREIGN-ASSISTED PROJECTS': 'Foreign-Assisted Projects'}
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower().replace('ñ', 'n'))
# Where Volume I-C prints an office under another region than Volume I-B and the office's own: under Volume I-B's
# (regroup_dpwh.py checks every region against it). p. 241: the Olutanga Circumferential Road, ₱35,000,000, Zamboanga
# Sibugay 1st DEO, under "Region XI"; Volume I-B prints it under "Region IX - Zamboanga Peninsula".
REGION_FIX = {(241, 'Zamboanga Sibugay 1st District Engineering Office', 'Region XI'): 'Region IX'}


def heading_name(label: str, full: str) -> str:
    """A heading in full: its first line (the row's label) and the lines it wraps onto ("… Major/ Strategic" + "Public
    Buildings/ Facilities"), not the description some print under it ("… Diversion Roads This involves …")."""
    full = re.split(r'\s+(?=(?:This|These)\s)', full, maxsplit=1)[0].strip()
    return full if full.startswith(label.rstrip(' -')) else label


def path_of(r: dict) -> tuple:
    acts = r['acts'].split(' › ')
    full = r['acts_full'].split(' › ')
    if len(full) == len(acts):
        acts = acts[:-1] + [heading_name(acts[-1], full[-1])]
    if acts[0] in PROGRAM:
        program = PROGRAM[acts[0]]
    elif acts[0].startswith('ORGANIZATIONAL OUTCOME'):
        program = acts[1]
    else:
        raise SystemExit(f'headings: a row under no program: {r["path"][:120]}')
    if program not in dpwh_sections.NAMES:
        raise SystemExit(f'headings: not one of the report\'s programs: {program}')
    if program == dpwh_sections.FAP:
        # NCR › Central Office › outcome › program › activity: the program as the activity, the places above it
        inner = [a for a in acts[1:] if not a.startswith('ORGANIZATIONAL OUTCOME')]
        return (program, None, inner[0].title() if inner[0].isupper() else inner[0], 'National Capital Region', 'Central Office', None)
    below = acts[2:] if acts[0].startswith('ORGANIZATIONAL OUTCOME') else acts[1:]
    activity = below[-1] if below else None
    sub = below[-2] if len(below) > 1 else None
    region = REGION_FIX.get((r['page'], r['office'], r['region']), r['region'])
    return (program, sub, activity, region or None, r['office'] or None, r['subregion'] or None)


rows = list(csv.DictReader(open(args.rows)))
by = collections.defaultdict(list)
for k, r in enumerate(rows):
    r['k'], r['amount'], r['page'] = k, int(r['amount']), int(r['page'])
    by[(r['page'], r['amount'])].append(r)

dept = json.load(open(os.path.join(args.data, 'd', 'department-of-public-works-and-highways.json')))
projects = []


def walk(nodes):
    for n in nodes:
        for x in n.get('x') or []:
            if 't' in x and x['id'].startswith('dpwh:'):
                projects.append(x)
            projects.extend(p for p in x.get('pj') or [] if p['id'].startswith('dpwh:'))
        walk(n.get('c') or [])


for a in dept['agencies']:
    walk(a['tree'])
relink = dpwh_sections.load_relink()
parts, cands = [], []
for x in projects:
    if not (x.get('b') or 0) > 0:
        continue
    for j, (page, php, title) in enumerate(dpwh_sections.printed_parts(x, relink)):
        key = (x['id'], j)
        parts.append((key, page, php))
        for r in by.get((page, php), []):
            cands.append((difflib.SequenceMatcher(None, norm(title)[:200], norm(r['title'])[:200]).ratio(), key, r['k']))
cands.sort(key=lambda c: -c[0])
got, used = {}, set()
for score, key, k in cands:
    if key not in got and k not in used:
        got[key] = k
        used.add(k)
missing = [p for p in parts if p[0] not in got]
if missing:
    raise SystemExit(f'headings: {len(missing)} printed lines with no Volume I-C row, e.g. {missing[:5]}')
left = [r for r in rows if r['k'] not in used]
if left:
    raise SystemExit(f'headings: {len(left)} Volume I-C rows matched to no project, e.g. {[(r["page"], r["amount"], r["title"][:60]) for r in left[:5]]}')

fixed = [k for k in REGION_FIX if not any((r['page'], r['office'], r['region']) == k for r in rows)]
if fixed:
    raise SystemExit(f'headings: REGION_FIX rows not in Volume I-C any more: {fixed}')
paths, index, items = [], {}, {}
for (pid, j), page, php in parts:
    p = path_of(rows[got[(pid, j)]])
    if p not in index:
        index[p] = len(paths)
        paths.append(list(p))
    items.setdefault(pid, []).append([index[p], php])
# rows in the report's order, so the paths are too (regroup_dpwh.py prints the headings in this order)
order = {}
for r in rows:
    order.setdefault(path_of(r), (r['page'], float(r['y'])))
ranked = sorted(range(len(paths)), key=lambda i: order[tuple(paths[i])])
renum = {old: new for new, old in enumerate(ranked)}
paths = [paths[i] for i in ranked]
out_items = {}
for pid, ps in sorted(items.items()):
    ps = [[renum[i], v] for i, v in ps]
    out_items[pid] = ps[0][0] if len(ps) == 1 else ps
json.dump({
    '_': 'The headings the bicameral conference committee report (the GAA as enrolled, FY 2027) prints each DPWH project '
         'under, Volume I-C: `paths` [program, the heading above the activity, activity, region, office, Central '
         'Office\'s region], in the report\'s order; `items` {project id: path, or [[path, amount], ...] for a project '
         'the report prints as several lines}. Written by scripts/bicam/report-2027/headings.py; read by '
         'scripts/bicam/regroup_dpwh.py.',
    'doc': dpwh_sections.DOC, 'paths': paths, 'items': out_items,
}, open(args.out, 'w'), ensure_ascii=False, separators=(',', ':'))
split = sum(1 for v in out_items.values() if isinstance(v, list))
print(f'headings: {len(rows):,} Volume I-C rows → {len(out_items):,} projects ({split} printed as several lines) under '
      f'{len(paths):,} headings; {os.path.getsize(args.out):,} bytes')
