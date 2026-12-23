"""NIA projects under their own sub-program's line, so each line = its House amount + its projects' changes = the report's.
Writes work/map/nia-moves.json: moves [{id, from, to}], new project parents, and the per-line check."""
import csv, json, re, collections
from rapidfuzz import fuzz, process
W = '/data/bicam-report-2027/work/'
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
S = json.load(open(W + 'annex/summary.json'))['nia']['subprogram_lines']
LINE = {k: v['line'] for k, v in S.items()}
EL = {v['line']: v['enrolled_list'] for v in S.values()}
B = json.load(open(W + 'map/bicam-rows.json'))
P = [b for b in B if b['kind'] == 'project' and b['id'].startswith('nia:')]
LH = {b['id']: b['h'] for b in B if b['kind'] == 'line'}
MP = {r['bicam_id']: r for r in csv.DictReader(open(W + 'map/annex-nia-verified.csv'))}
EN = list(csv.DictReader(open(W + 'annex/enrolled-nia.csv')))
HN = list(csv.DictReader(open(W + 'annex/house-nia.csv')))
NEW = list(csv.DictReader(open(W + 'annex/new-nia.csv')))
def sub_of(rows, title, amount, page=None):
    c = [r for r in rows if norm(r['title']) == norm(title) and (amount is None or int(r['amount']) == amount)]
    if page: c = [r for r in c if r['pdf_page'] == str(page)] or c
    if len(c) >= 1 and len({r['subprogram'] for r in c}) == 1: return c[0]['subprogram'], 'exact'
    pool = [r for r in rows if amount is None or int(r['amount']) == amount] or rows
    best = process.extractOne(norm(title), [norm(r['title']) for r in pool], scorer=fuzz.ratio)
    if best and best[1] >= 85: return pool[best[2]]['subprogram'], f'fuzzy {best[1]:.0f}'
    return None, 'none'
moves, conflicts, unknown = [], [], []
override, split_new = {}, []
place = {}
for p in P:
    m = MP.get(p['id']); t = int(m['enrolled_amount'] or 0) if m else 0
    hs = es = None
    if m and m['verified'] == 'no' and t > 0:
        es, _ = sub_of(EN, m['enrolled_title'], t, m.get('enrolled_page'))
        override[p['id']] = 0
        split_new.append({'title': m['enrolled_title'], 'amount': t, 'line': LINE[es], 'region': p.get('r'), 'office': p.get('of'),
                          'pdf_page': int(m['enrolled_page']) if m.get('enrolled_page') else None, 'split_from': p['id'], 'why': 'match rejected'})
        t = 0; es = None
    if p['h'] > 0: hs, _ = sub_of(HN, p.get('ht') or p['t'], p['h'])
    if hs is None and p['h'] > 0: hs, _ = sub_of(HN, p['t'], p['h'])
    if t > 0: es, _ = sub_of(EN, m['enrolled_title'], t, m.get('enrolled_page'))
    if p['h'] > 0 and hs is None: unknown.append(('house', p['id'], p['t'][:60], p['h']))
    if t > 0 and es is None: unknown.append(('enrolled', p['id'], m['enrolled_title'][:60], t))
    if hs and es and hs != es: conflicts.append((p['id'], p['t'][:50], p['h'], t, hs, es))
    to = LINE.get(hs) if p['h'] > 0 and hs else LINE.get(es) if t > 0 and es else p['parent']
    if hs and es and hs != es:
        # moved between sub-programs: the House project goes to 0 under its House line; the report's is a new project
        override[p['id']] = 0
        split_new.append({'title': m['enrolled_title'], 'amount': t, 'line': LINE[es], 'region': p.get('r'), 'office': p.get('of'),
                          'pdf_page': int(m['enrolled_page']) if m.get('enrolled_page') else None, 'split_from': p['id']})
        t = 0
    place[p['id']] = (to, p['h'], t)
    if to != p['parent']: moves.append({'id': p['id'], 'from': p['parent'], 'to': to})
newp = []
for r in NEW:
    newp.append({'title': r['title'], 'amount': int(r['amount']), 'line': LINE[r['subprogram']], 'region': r['region'], 'office': r['office'], 'pdf_page': int(r['pdf_page'])})
val = collections.Counter(); 
for to, h, t in place.values(): val[to] += t - h
newp += split_new
for n in newp: val[n['line']] += n['amount']
print('moves', len(moves), collections.Counter((m['from'], m['to']) for m in moves))
print('conflicts (house sub-program ≠ report\'s)', len(conflicts)); [print('  ', c) for c in conflicts[:10]]
print('unknown', len(unknown)); [print('  ', u) for u in unknown[:10]]
ok = True
for ln in sorted(set(LINE.values()) | {'ib:569:34:2'}):
    got = LH[ln] + val[ln]; want = EL.get(ln, LH[ln])
    print(f'  {ln}: House {LH[ln]:>15,} → editor {got:>15,}  report {want:>15,}  {"OK" if got == want else "DIFF " + format(got - want, ",")}')
    ok &= got == want
json.dump({'moves': moves, 'new': newp, 'override': override, 'ok': ok}, open(W + 'map/nia-moves.json', 'w'))
