"""find_double.py: DPWH lines the bicam report funds twice where no earlier version did (pairs that became double in the
bicam), for review before they go into scripts/bicam/double-2027.json.

The strict tier of scripts/senate-cr/find_double_appropriations.py, on the bicam's DPWH projects
(data/bicam/2027/programs/dpwh/projects.parquet): the same project name once wording is normalized (word order kept;
coordinates, when both print them, within 100 m); the same road with exactly the same chainage in the same program line;
or the same barangay with coordinates within 5 m. A pair counts only when both lines carry budget in the bicam report and
no earlier stage (NEP, House bill, Senate) funded both. Pairs already on the Senate page (both lines in one pair of
data/senate/2027/compare/double-appropriations.json) are left out. Each line's amount and most distinctive word must be
printed on its page of the report (or the page before: the report-only rows' pages can be one too high).

The normalization helpers are copied from the Senate finder (which runs on import, so it can't be imported); keep the two in
step.

Usage: find_double.py --out data/bicam/2027 --senate data/senate/2027 --report-text <pdftotext -layout of gaa-vol-1c.pdf> --write <dir>
       (writes <dir>/bicam-double-candidates.{json,csv})
"""
import argparse
import collections
import csv
import itertools
import json
import math
import os
import re

import pyarrow.parquet as pq

PROV_RX = re.compile(r',\s*(' + '|'.join(re.escape(p) for p in """agusan del norte|agusan del sur|camarines norte|camarines sur|davao de oro|davao del norte|davao del sur|davao occidental|davao oriental|dinagat islands|eastern samar|ilocos norte|ilocos sur|lanao del norte|lanao del sur|misamis occidental|misamis oriental|mountain province|negros occidental|negros oriental|northern samar|nueva ecija|nueva vizcaya|occidental mindoro|oriental mindoro|south cotabato|southern leyte|sultan kudarat|surigao del norte|surigao del sur|zamboanga del norte|zamboanga del sur|zamboanga sibugay|metro manila|la union|tawi-tawi|abra|aklan|albay|antique|apayao|aurora|basilan|bataan|batanes|batangas|benguet|biliran|bohol|bukidnon|bulacan|cagayan|camiguin|capiz|catanduanes|cavite|cebu|cotabato|guimaras|ifugao|iloilo|isabela|kalinga|laguna|leyte|maguindanao|marinduque|masbate|palawan|pampanga|pangasinan|quezon|quirino|rizal|romblon|samar|sarangani|siquijor|sorsogon|sulu|tarlac|zambales""".split('|')) + r')\b', re.I)
SYN = [(r'\bbrgy\b|\bbgy\b|\bbrgys\b|\bbarangays\b', 'barangay'), (r'multi\s*-?\s*purpose', 'multipurpose'), (r'\bbuildings\b', 'building'),
       (r'\bbuildng\b', 'building'), (r'\broads\b', 'road'), (r'\bdrainages\b', 'drainage'), (r'\bsystems\b', 'system'),
       (r'\bconstruction\s*\(?\s*(for\s+)?completion\s*\)?', 'completion'), (r'\bsto\b', 'santo'), (r'\bcit\b', 'city'), (r'\bcontruction\b', 'construction'), (r'barangay\s+hall', 'barangayhall'), (r'barangay\s+health', 'barangayhealth')]
STOP = {'of', 'at', 'in', 'along', 'the', 'and', 'to', 'barangay', 'city', 'municipality', 'province', 'with', 'for', 'on', 'within',
        'including', 'start', 'end', 'lat', 'long', 'coordinates', 'located', 'sitio', 'purok'}
COORD = re.compile(r'(\d{1,3}\.\d{4,})\s*°?\s*[NnEe]?\s*,?\s*(\d{1,3}\.\d{4,})')
DESCRIPTORS = {'evacuation', 'center', 'covered', 'court', 'main', 'sports', 'facility', 'facilities', 'cultural', 'hall', 'gymnasium', 'gym',
               'building', 'barangayhall', 'peoples', 'people', 's', 'completion', 'construction', 'rehabilitation', 'improvement', 'continuation',
               'repair', 'multipurpose', 'concrete', 'road', 'concreting', 'site', 'development'}
COMMON = {'construction', 'completion', 'rehabilitation', 'improvement', 'multipurpose', 'building', 'covered', 'court', 'drainage', 'system',
          'road', 'bridge', 'water', 'supply', 'concreting', 'repair', 'barangayhall', 'public', 'facilities', 'facility', 'school', 'elementary'}
# Two House lines our project list shows as one row, and their bicam rows: on the Senate page already (pairs 30, 42, 43).
SKIP = {'house-reading:8092', 'house-reading:15005', 'house-reading:12949', 'stage:17422', 'gaa:3e0825a21d'}
STAGES = ('nep', 'house', 'senate', 'bicam')


def norm(t):
    t = (t or '').lower().replace('ñ', 'n')
    t = re.sub(r'\(?\s*-?\d{1,3}\.\d{4,}\s*°?\s*[nsew]?\s*,?\s*-?\d{1,3}\.\d{4,}\s*°?\s*[nsew]?\s*\)?', '', t)
    t = re.sub(r'-?\d{1,3}\.\d{4,}\s*°?\s*[nsew]?', '', t)
    t = re.sub(r'[\s,.;()]+$', '', t)
    t = re.sub(PROV_RX.pattern + r'[\s,.;()]*$', '', t, flags=re.I)
    for a, b in SYN:
        t = re.sub(a, b, t)
    t = re.sub(r'(\d)\s*\+\s*(\d)', r'\1+\2', t)
    t = re.sub(r'[^a-z0-9+]+', ' ', t)
    return ' '.join(w for w in t.split() if w not in STOP)


def coords(t):
    out = []
    for a, b in COORD.findall(t or ''):
        a, b = float(a), float(b)
        lat, lon = (a, b) if a < 25 else (b, a)
        if 4 < lat < 22 and 115 < lon < 128:
            out.append((lat, lon))
    return out


def brgy(t):
    m = re.search(r'\b(?:barangay|brgy\.?|bgy\.?)\s+([^,(]+)', (t or '').lower().replace('ñ', 'n'))
    return re.sub(r'[^a-z0-9]', '', m.group(1)) if m else None


def dist(p, q):
    x = math.radians(q[1] - p[1]) * math.cos(math.radians((p[0] + q[0]) / 2))
    return 6371000 * math.hypot(x, math.radians(q[0] - p[0]))


def chain(t):
    t = (t or '').lower()
    m = re.match(r'(.+?)\s*[-–]\s*k\d{4}', t)
    if not m:
        return None
    ks = re.findall(r'k\s*(\d{4})\s*\+\s*\(?\s*(-?\d+(?:\.\d+)?)\s*\)?', t)
    vals = [int(a) * 1000 + float(b) for a, b in ks]
    if len(vals) < 2 or len(vals) % 2:
        return None
    road = re.sub(r'\(s\d+\w*\)', '', m.group(1))
    return norm(road), frozenset((vals[i], vals[i + 1]) for i in range(0, len(vals), 2))


def kind(t):
    t = t.lower()
    for k, rx in [('mpb', r'multi.?purpose|covered court|gym'), ('water', r'water'), ('drainage', r'drainage'), ('flood', r'flood|revetment|dike|seawall|slope'),
                  ('bridge', r'bridge|\bbr\.'), ('road', r'road|\brd\b|street|concreting|\bave\b')]:
        if re.search(rx, t):
            return k
    return 'other'


def page_of(pages, x):
    """The report page that prints the line's amount and its most distinctive word: its own page, else the one before."""
    pg = x['bicam_page']
    if not pg:
        return None
    words = [w for w in re.findall(r'[a-z]{5,}', norm(x['title'])) if w not in COMMON]
    word = max(words, key=len) if words else None
    for p in (pg, pg - 1):
        if 1 <= p <= len(pages):
            txt = pages[p - 1]
            if f"{x['bicam']:,}" in txt and (word is None or word in re.sub(r'[^a-z]', '', txt.lower().replace('ñ', 'n'))):
                return p
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='data/bicam/2027')
    ap.add_argument('--senate', default='data/senate/2027')
    ap.add_argument('--report-text', required=True)
    ap.add_argument('--write', required=True)
    a = ap.parse_args()
    pages = open(a.report_text).read().split('\f')
    senate = json.load(open(f'{a.senate}/compare/double-appropriations.json'))
    in_pair = {}
    for p in senate['pairs']:
        for l in p['lines']:
            in_pair.setdefault(l['id'].replace('senate-r3-', 'senate-r2-'), set()).add(p['n'])

    rows = []
    for r in pq.read_table(f'{a.out}/programs/dpwh/projects.parquet').to_pylist():
        sid = r['senate_id'] or r['id'].split(':', 1)[1]
        base = r['report_title'] or r['hb_title'] or r['title']
        x = dict(id=r['id'], sid=sid, title=base, office=r['office'], region=r['region'], pap=r['pap'] or '', bicam_page=r['bicam_page'],
                 move=r['move'], **{s: r[f'{s}_php'] or 0 for s in STAGES})
        if not x['bicam'] or sid in SKIP:
            continue
        if len(re.findall(r'[a-z]+', base.lower())) < 4 or re.fullmatch(r'[\w .-]*district engineering office', base.strip().lower()):
            continue
        x['key'] = norm(base)
        x['tokkey'] = ' '.join(sorted(set(x['key'].split())))
        x['coords'] = coords(r['title']) + coords(base) + coords(r['report_title'])
        x['chain'] = chain(base)
        x['kind'] = kind(base)
        rows.append(x)
    byid = {x['id']: x for x in rows}

    edges = {}

    def add(p, q, why):
        if p['id'] == q['id']:
            return
        if any(p[s] > 0 and q[s] > 0 for s in ('nep', 'house', 'senate')):
            return  # funded together before the bicam: the Senate finder's ground
        if in_pair.get(p['sid'], set()) & in_pair.get(q['sid'], set()):
            return
        k = tuple(sorted((p['id'], q['id'])))
        edges.setdefault(k, dict(a=k[0], b=k[1], why=why))

    g = collections.defaultdict(list)
    for x in rows:
        g[x['tokkey']].append(x)
    for grp in g.values():
        for p, q in itertools.combinations(grp, 2):
            if p['key'] != q['key'] or not p['key']:
                continue
            far = [round(dist(c, d)) for c in p['coords'] for d in q['coords']]
            if not far or min(far) <= 100:
                add(p, q, 'same name')
    g = collections.defaultdict(list)
    for x in rows:
        if x['chain']:
            g[(x['chain'][0], x['chain'][1], x['pap'])].append(x)
    for grp in g.values():
        for p, q in itertools.combinations(grp, 2):
            add(p, q, 'same road and chainage')
    grid = collections.defaultdict(list)
    for x in rows:
        for c in x['coords']:
            grid[(round(c[0], 3), round(c[1], 3))].append((x, c))
    for (gi, gj), items in grid.items():
        near = [it for di in (-0.001, 0, 0.001) for dj in (-0.001, 0, 0.001) for it in grid.get((round(gi + di, 3), round(gj + dj, 3)), [])]
        for p, cp in items:
            for q, cq in near:
                if p['id'] >= q['id'] or p['kind'] != q['kind'] or dist(cp, cq) > 5:
                    continue
                if set(re.findall(r'\d+', p['key'])) != set(re.findall(r'\d+', q['key'])):
                    continue
                bp, bq = brgy(p['title']), brgy(q['title'])
                if bp and bq and bp != bq:
                    continue
                if (set(p['key'].split()) ^ set(q['key'].split())) - DESCRIPTORS:
                    continue
                add(p, q, f'same place, coordinates {round(dist(cp, cq))} m apart')

    out = []
    for e in edges.values():
        p, q = byid[e['a']], byid[e['b']]
        e['pages'] = [page_of(pages, p), page_of(pages, q)]
        e['verified'] = all(e['pages'])
        out.append(e)
    os.makedirs(a.write, exist_ok=True)
    json.dump(out, open(f'{a.write}/bicam-double-candidates.json', 'w'), indent=1)
    with open(f'{a.write}/bicam-double-candidates.csv', 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f)
        w.writerow(['why', 'page_check', 'a_id', 'a_move', 'a_title', 'a_office', 'a_nep', 'a_house', 'a_senate', 'a_bicam', 'a_page',
                    'b_id', 'b_move', 'b_title', 'b_office', 'b_nep', 'b_house', 'b_senate', 'b_bicam', 'b_page'])
        for e in sorted(out, key=lambda e: e['why']):
            p, q = byid[e['a']], byid[e['b']]
            w.writerow([e['why'], 'ok' if e['verified'] else 'check'] +
                       [p['id'], p['move'], p['title'], p['office'], p['nep'] or '', p['house'] or '', p['senate'] or '', p['bicam'], e['pages'][0] or ''] +
                       [q['id'], q['move'], q['title'], q['office'], q['nep'] or '', q['house'] or '', q['senate'] or '', q['bicam'], e['pages'][1] or ''])
    print(f"find_double: {len(out)} pairs the bicam report funds twice and no earlier version did; "
          f"{collections.Counter((e['why'].split(',')[0], e['verified']) for e in out)}")


if __name__ == '__main__':
    main()
