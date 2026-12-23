"""Every editor item's target (enrolled GAA amount), on the patched data's ids. Writes work/map/final-targets.json
{id: {t: target, why, dept, kind, h, s, n, label}} and prints department totals against the General Summary."""
import json, re, csv, hashlib, collections, sys, os
W = '/data/bicam-report-2027/work/'
PATCHED = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bicam-gaa-test'
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower().replace('ñ', 'n'))
place_id = lambda old, ag, labels: f"{old}:{hashlib.sha1(chr(31).join([ag, *labels]).encode()).hexdigest()[:6]}"
R = json.load(open(W + 'map/bicam-rows-patched.json'))
T = json.load(open(W + 'map/line-targets.json'))
NEW = json.load(open(W + 'map/new-targets.json'))
S = json.load(open(W + 'map/schools.json'))
M = json.load(open(W + 'map/line-match.json'))
VM = {r['item']: r for r in csv.DictReader(open(W + 'map/dpwh-map-verified.csv'))}
ANNEX = {}
for z in ('fmr', 'hfep', 'nia'):
    for r in csv.DictReader(open(W + f'map/annex-{z}-verified.csv')): ANNEX[r['bicam_id']] = r
NIA_OVERRIDE = json.load(open(W + 'map/nia-moves.json'))['override']
school_t = {}
orig = json.load(open(W + 'map/bicam-rows.json'))
ag_of = {}
for b in orig:
    if b.get('a'): ag_of[(b['id'], tuple(b['labels']))] = b['agency_id']
for o in S['map']:
    school_t[place_id(o['id'], ag_of[(o['id'], tuple(o['labels']))], o['labels'])] = o['target']
# the 12 other shared-id lines: their House rows by path
hpath = {}
for o in M:
    for r in o['house_rows']:
        parts = r['pap_path'].split(' > ') + [r['region'], r['operating_unit'], r['sub_unit']]
        hpath[(norm(''.join(p for p in parts if p)), r['uacs_exp_cd'])] = o
out = {}; miss = collections.Counter(); ex = collections.defaultdict(list)
DPWH = 'department-of-public-works-and-highways'
for b in R:
    i = b['id']; t = None; why = None
    if b['kind'] == 'project':
        a = ANNEX.get(i)
        if i in NEW:
            t, why = NEW[i], 'new from GAA'
        elif a is not None:
            ok = a['verified'] == 'yes' and i not in NIA_OVERRIDE
            t = int(a['enrolled_amount'] or 0) if ok else 0
            why = 'annex:' + (a['match_method'] if ok else ('match rejected' if a['match_method'] else 'not in GAA'))
        else:
            t = None
    elif b['kind'] == 'dpwh':
        if i in NEW: t, why = NEW[i], 'new from GAA'
        else:
            r = VM[i]; t = int(r['enrolled']) if r['verified'] == 'yes' else 0
            why = 'dpwh:' + (r['method'] or 'not in GAA') if r['verified'] == 'yes' else ('dpwh: not in GAA' if not r['method'] else 'dpwh: match rejected')
    elif b['has_pj']:
        continue
    elif i in NEW:
        t, why = NEW[i], 'new from GAA'
    elif b.get('a'):
        t, why = school_t.get(i), 'school list'
    elif i in T['targets']:
        t, why = T['targets'][i], T['why'][i]
        if b['dept'] == DPWH and (b['labels'][0] in ('PROJECTS', 'In the NEP only') or (len(b['labels']) > 1 and b['labels'][1] == 'Operations')):
            t, why = 0, 'DPWH program line: the project tree carries it'
    else:
        o = hpath.get((norm(''.join(b['labels'])), b['e']))
        if o and len(o['house_rows']) == 1:
            t, why = o['e'], 'shared id: ' + o['status']
    if t is None:
        miss[(b['dept'], b['kind'])] += 1; ex[(b['dept'], b['kind'])].append(i); continue
    out[i] = {'t': t, 'why': why, 'dept': b['dept'], 'kind': b['kind'], 'h': b['h'], 's': b['s'], 'n': b['n'],
              'label': (b.get('t') or ' › '.join(b['labels'][-3:])), 'agency': b['agency'], 'agency_id': b['agency_id'], 'parent': b.get('parent')}
print('targets', len(out), 'missing', sum(miss.values()), {k: (v, ex[k][:2]) for k, v in miss.items()})
json.dump(out, open(W + 'map/final-targets.json', 'w'))
# lines whose value follows projects: target = start + sum(project deltas)
ov = json.load(open(os.path.join(PATCHED, 'overview.json')))
G = json.load(open(W + 'summary/general-summary.json'))
tot = collections.Counter(); hb = collections.Counter()
for b in R:
    if b['kind'] == 'project' or b['id'] not in out and not b['has_pj']: pass
    if b['kind'] == 'project':
        if b['id'] in out: tot[b['dept']] += out[b['id']]['t'] - b['h']
        continue
    if b['has_pj']: tot[b['dept']] += b['h']; continue
    if b['id'] in out: tot[b['dept']] += out[b['id']]['t']
gsd = {}
for g in G:
    gsd.setdefault(g['hb'] * 1000, []).append(g)
bad = 0; grand = 0
for d in ov['depts']:
    cands = gsd.get(d['house'], [])
    g = next((c for c in cands if norm(d['name'])[:12] in norm(c['label'])), cands[0] if cands else None)
    want = g['bicam'] * 1000 if g else None
    grand += tot[d['id']]
    flag = '' if want == tot[d['id']] else '  <-- ' + (f'diff {(tot[d["id"]] - want) / 1e3:,.0f}K' if want is not None else 'no GS row')
    if flag: bad += 1
    print(f"{d['name'][:45]:45} target {tot[d['id']] / 1e3:>15,.0f}K  GS {want / 1e3 if want is not None else 0:>15,.0f}K{flag}")
print('grand', grand, 'want 4606066495000', grand - 4606066495000, 'depts off', bad)
