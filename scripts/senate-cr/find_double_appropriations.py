"""find_double_appropriations.py: DPWH lines that look like one project funded twice, in the NEP, the House bill or the Senate's third reading.

Tier A (strong): same name once wording is normalized; or the same road with exactly the same chainage in the same
program; or coordinates within 5 m with the same barangay name. Tier B (possible): near-identical names, coordinates
within 30 m, or one name contained in the other. A pair counts only when both lines carry budget at the same stage.
Every line is then checked against its printed page: its amount and its most distinctive word must be printed there (the
amount as many times as the lines on that page that claim it). The NEP's text layer garbles some words and amounts, so a
failed check means "look at the page", not "wrong".

Strict-tier pairs were reviewed by hand and copied into double_appropriations_pairs.json (source "bettergov"); the looser
tier is written for review only. Rows that are two House lines in one (house-reading:8092, :15005, :12949) are skipped:
they are on the CNB list.

Usage: find_double_appropriations.py <repo root> <out dir>   (writes <out>/double-candidates.{json,csv}; caches page text in <out>)
"""
import csv
import os
import subprocess
import sys
import json, re, collections, itertools, math
import pyarrow.parquet as pq
from rapidfuzz import fuzz, process

W, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
PDF = {'nep': f'{W}/data/hgab/2027/pdf/nep2027-vol-iib.pdf', 'house': f'{W}/data/hgab/2027/pdf/hb10858-3r-vol-ic.pdf',
       'senate': f'{W}/data/senate/2027/pdf/senate-r3-annex-a5.pdf'}
for k, f in PDF.items():
    if not os.path.exists(f'{OUT}/{k}.txt'):
        subprocess.run(['pdftotext', '-layout', f, f'{OUT}/{k}.txt'], check=True)
R = {r['id']: r for r in pq.read_table(f'{W}/data/senate/2027/r3/dpwh/projects.parquet').to_pylist()}
H = {x['id']: json.loads(x['record_json']) for x in pq.read_table(f'{W}/data/hgab/2027/dpwh/projects.parquet', columns=['id', 'record_json']).to_pylist()}
PAGES = {k: open(f'{OUT}/{k}.txt').read().split('\f') for k in PDF}

PROV_RX = re.compile(r',\s*(' + '|'.join(re.escape(p) for p in """agusan del norte|agusan del sur|camarines norte|camarines sur|davao de oro|davao del norte|davao del sur|davao occidental|davao oriental|dinagat islands|eastern samar|ilocos norte|ilocos sur|lanao del norte|lanao del sur|misamis occidental|misamis oriental|mountain province|negros occidental|negros oriental|northern samar|nueva ecija|nueva vizcaya|occidental mindoro|oriental mindoro|south cotabato|southern leyte|sultan kudarat|surigao del norte|surigao del sur|zamboanga del norte|zamboanga del sur|zamboanga sibugay|metro manila|la union|tawi-tawi|abra|aklan|albay|antique|apayao|aurora|basilan|bataan|batanes|batangas|benguet|biliran|bohol|bukidnon|bulacan|cagayan|camiguin|capiz|catanduanes|cavite|cebu|cotabato|guimaras|ifugao|iloilo|isabela|kalinga|laguna|leyte|maguindanao|marinduque|masbate|palawan|pampanga|pangasinan|quezon|quirino|rizal|romblon|samar|sarangani|siquijor|sorsogon|sulu|tarlac|zambales""".split('|')) + r')\b', re.I)

SYN = [(r'\bbrgy\b|\bbgy\b|\bbrgys\b|\bbarangays\b', 'barangay'), (r'multi\s*-?\s*purpose', 'multipurpose'), (r'\bbuildings\b', 'building'),
       (r'\bbuildng\b', 'building'), (r'\broads\b', 'road'), (r'\bdrainages\b', 'drainage'), (r'\bsystems\b', 'system'),
       (r'\bconstruction\s*\(?\s*(for\s+)?completion\s*\)?', 'completion'), (r'\bsto\b', 'santo'), (r'\bcit\b', 'city'), (r'\bcontruction\b', 'construction'), (r'barangay\s+hall', 'barangayhall'), (r'barangay\s+health', 'barangayhealth')]
STOP = {'of', 'at', 'in', 'along', 'the', 'and', 'to', 'barangay', 'city', 'municipality', 'province', 'with', 'for', 'on', 'within',
        'including', 'start', 'end', 'lat', 'long', 'coordinates', 'located', 'sitio', 'purok'}
COORD = re.compile(r'(\d{1,3}\.\d{4,})\s*°?\s*[NnEe]?\s*,?\s*(\d{1,3}\.\d{4,})')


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


DESCRIPTORS = {'evacuation', 'center', 'covered', 'court', 'main', 'sports', 'facility', 'facilities', 'cultural', 'hall', 'gymnasium', 'gym',
               'building', 'barangayhall', 'peoples', 'people', 's', 'completion', 'construction', 'rehabilitation', 'improvement', 'continuation',
               'repair', 'multipurpose', 'concrete', 'road', 'concreting', 'site', 'development'}


def brgy(t):
    m = re.search(r'\b(?:barangay|brgy\.?|bgy\.?)\s+([^,(]+)', (t or '').lower().replace('ñ', 'n'))
    return re.sub(r'[^a-z0-9]', '', m.group(1)) if m else None


def dist(p, q):
    x = math.radians(q[1] - p[1]) * math.cos(math.radians((p[0] + q[0]) / 2))
    return 6371000 * math.hypot(x, math.radians(q[0] - p[0]))


def chain(t):
    """The road and its exact chainage set: 'aklan west rd kalibo nabas', frozenset of (from, to)."""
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


def nep_title(r):
    h = H.get(r['house_id'] or r['id'])
    if h and isinstance(h.get('nep'), dict):
        return h['nep']['title']
    return r['title'] if r['status'] == 'nep_only' else None


rows = []
for r in R.values():
    base = r['hb_title'] or nep_title(r) or r['title']
    x = dict(id=r['id'], title=base, nep_title=nep_title(r), senate_title=r['title'] if r['renamed'] else None, office=r['office'], region=r['region'],
             pap=r['pap'] or '', nep=r['nep_php'] or 0, house=r['house_php'] or 0, senate=r['senate_php'] or 0, status=r['status'], listed=r['listed'],
             nep_page=r['nep_page'], house_page=r['house_page'], senate_page=r['senate_page'])
    if not (x['nep'] or x['house'] or x['senate']):
        continue
    if len(re.findall(r'[a-z]+', base.lower())) < 4 or re.fullmatch(r'[\w .-]*district engineering office', base.strip().lower()):
        continue  # lump lines named after a region or office
    if x['id'] in ('house-reading:8092', 'house-reading:15005', 'house-reading:12949'):
        continue  # two House lines in one row: on the CNB list already
    x['key'] = norm(base)
    x['tokkey'] = ' '.join(sorted(set(x['key'].split())))
    x['coords'] = coords(r['title']) + coords(base)
    x['chain'] = chain(base)
    x['kind'] = kind(base)
    rows.append(x)
byid = {x['id']: x for x in rows}

edges = {}


def add(a, b, why, tier):
    if a['id'] == b['id']:
        return
    st = [s for s in ('nep', 'house', 'senate') if a[s] > 0 and b[s] > 0]
    if not st:
        return
    k = tuple(sorted((a['id'], b['id'])))
    if k not in edges or edges[k]['tier'] > tier:
        edges[k] = dict(a=k[0], b=k[1], why=why, tier=tier, stages=st)


# A1: same name once wording is normalized (word order ignored)
g = collections.defaultdict(list)
for x in rows:
    g[x['tokkey']].append(x)
for grp in g.values():
    for a, b in itertools.combinations(grp, 2):
        if a['key'] != b['key']:
            continue  # same words in another order: different sections, different places
        if not a['key'] or a['title'].lower().count('district engineering office') or b['title'].lower().count('district engineering office'):
            continue
        far = [round(dist(p, q)) for p in a['coords'] for q in b['coords']]
        if far and min(far) > 100:
            add(a, b, f'same name, coordinates {min(far)} m apart', 2)
        else:
            add(a, b, 'same name', 1)
# A2: same road, exactly the same chainage, same program line
g = collections.defaultdict(list)
for x in rows:
    if x['chain']:
        g[(x['chain'][0], x['chain'][1], x['pap'])].append(x)
for grp in g.values():
    for a, b in itertools.combinations(grp, 2):
        add(a, b, 'same road and chainage', 1)
# A3/B: coordinates
grid = collections.defaultdict(list)
for x in rows:
    for c in x['coords']:
        grid[(round(c[0], 3), round(c[1], 3))].append((x, c))
for (gi, gj), items in grid.items():
    near = [it for di in (-0.001, 0, 0.001) for dj in (-0.001, 0, 0.001) for it in grid.get((round(gi + di, 3), round(gj + dj, 3)), [])]
    for a, ca in items:
        for b, cb in near:
            if a['id'] >= b['id'] or a['kind'] != b['kind']:
                continue
            d = dist(ca, cb)
            if d > 30:
                continue
            if set(re.findall(r'\d+', a['key'])) != set(re.findall(r'\d+', b['key'])):
                continue
            ba, bb = brgy(a['title']), brgy(b['title'])
            if ba and bb and ba != bb:
                continue
            diff = set(a['key'].split()) ^ set(b['key'].split())
            if diff - DESCRIPTORS:
                continue  # a place word differs: shared coordinates, different places
            add(a, b, f'same place, coordinates {round(d)} m apart', 1 if d <= 5 else 2)
# B: near-identical names, or one name contained in the other, same region and kind, numbers equal
g = collections.defaultdict(list)
for x in rows:
    g[(x['region'], x['kind'])].append(x)
for grp in g.values():
    keys = [x['key'] for x in grp]
    for i, a in enumerate(grp):
        for _, sc, j in process.extract(a['key'], keys, scorer=fuzz.token_set_ratio, limit=8, score_cutoff=95):
            if j <= i:
                continue
            b = grp[j]
            if set(re.findall(r'\d+', a['key'])) != set(re.findall(r'\d+', b['key'])):
                continue
            ts = fuzz.token_sort_ratio(a['key'], b['key'])
            add(a, b, 'near-identical name' if ts >= 93 else 'one name contains the other', 2)

# Check every line against its printed page: its amount and its most distinctive word.
COMMON = {'construction', 'completion', 'rehabilitation', 'improvement', 'multipurpose', 'building', 'covered', 'court', 'drainage', 'system',
          'road', 'bridge', 'water', 'supply', 'concreting', 'repair', 'barangayhall', 'public', 'facilities', 'facility', 'school', 'elementary'}
AMT = lambda v: f'{int(v):,}'


def on_page(stage, x):
    if stage == 'senate' and not x['listed']:
        return True  # kept at the House amount: the House page is the proof
    pg = x[f'{stage}_page']
    if not pg:
        return False
    txt = PAGES[stage][pg - 1]
    words = [w for w in re.findall(r'[a-z]{5,}', norm(x['title'])) if w not in COMMON]
    word = max(words, key=len) if words else None
    return AMT(x[stage]) in txt and (word is None or word in re.sub(r'[^a-z]', '', txt.lower().replace('ñ', 'n')))


out = []
for e in edges.values():
    a, b = byid[e['a']], byid[e['b']]
    e['verified'] = all(on_page(s, x) for s in e['stages'] for x in (a, b))
    # same page, same amount: printed at least twice
    for s in e['stages']:
        if a[f'{s}_page'] and a[f'{s}_page'] == b[f'{s}_page'] and a[s] == b[s] and (s != 'senate' or (a['listed'] and b['listed'])):
            if PAGES[s][a[f'{s}_page'] - 1].count(AMT(a[s])) < 2:
                e['verified'] = False
    out.append(e)
print(len(out), collections.Counter((e['tier'], e['why'].split(',')[0], e['verified']) for e in out))
json.dump(out, open(f'{OUT}/double-candidates.json', 'w'))
with open(f'{OUT}/double-candidates.csv', 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f)
    w.writerow(['tier', 'why', 'stages', 'page_check', 'a_id', 'a_title', 'a_office', 'a_nep', 'a_house', 'a_senate', 'a_house_page',
                'b_id', 'b_title', 'b_office', 'b_nep', 'b_house', 'b_senate', 'b_house_page'])
    for e in sorted(out, key=lambda e: (e['tier'], e['why'])):
        a, b = byid[e['a']], byid[e['b']]
        w.writerow([e['tier'], e['why'], '+'.join(e['stages']), 'ok' if e['verified'] else 'check'] +
                   [a['id'], a['title'], a['office'], a['nep'] or '', a['house'] or '', a['senate'] or '', a['house_page'] or ''] +
                   [b['id'], b['title'], b['office'], b['nep'] or '', b['house'] or '', b['senate'] or '', b['house_page'] or ''])
