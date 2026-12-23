"""Target bicam value per editor line (not the DPWH project tree, not annex projects) from the enrolled GAA.
Writes work/map/line-targets.json and prints what is left over."""
import json, re, collections
W = '/data/bicam-report-2027/work/map/'
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
B = json.load(open(W + 'bicam-rows.json'))
M = json.load(open(W + 'line-match.json'))
ids = collections.Counter(r['id'] for r in B)
lines = [r for r in B if r['kind'] == 'line']
# house id -> match group
g_of = {}
for o in M:
    for i in o['house_ids']:
        g_of.setdefault(i, []).append(o)
def ekey(r):  # enrolled/house csv row -> tree label key
    parts = r['pap_path'].split(' > ') + [r['region'], r['operating_unit'], r['sub_unit']]
    return norm(r['department']) and (r['dept_no'], norm(r['agency']), norm(''.join(p for p in parts if p)), r['uacs_exp_cd'])
DEPT_NO = {}
for o in M:
    r = (o['house_rows'] or o['enrolled_rows'])[0]
    DEPT_NO[norm(r['department'])] = r['dept_no']
eo = collections.defaultdict(list)
for o in M:
    if o['status'] == 'enrolled_only':
        eo[ekey(o['enrolled_rows'][0])].append(o)
targets = {}; why = {}; flags = []
used_eo = set()
def bkey(b):
    return norm(''.join(b['labels'])), b['e']
# dept slug -> dept_no via any line with a house id
slug_no = {}
for b in lines:
    if b['id'] in g_of:
        slug_no[b['dept']] = (g_of[b['id']][0]['house_rows'] or g_of[b['id']][0]['enrolled_rows'])[0]['dept_no']
for b in lines:
    i = b['id']
    if b['has_pj']:
        continue  # value follows projects
    if ids[i] > 1:
        continue  # shared ids handled separately
    if i in g_of:
        gs = g_of[i]
        if len(gs) != 1:
            flags.append(('multi-group', i)); continue
        o = gs[0]
        if len(o['house_rows']) == 1:
            targets[i] = o['e']; why[i] = o['status']
        elif o['status'] == 'same':
            k = o['house_ids'].index(i); targets[i] = int(o['house_rows'][k]['amount']); why[i] = 'same'
        else:
            flags.append(('dup-key-changed', i, o['h'], o['e'])); continue
        continue
    # not a House CSV line: s:, n:, r:, u:, projects lines
    k = (slug_no.get(b['dept']), norm(b['agency']), norm(''.join(b['labels'])), b['e'])
    cand = [o for o in eo.get(k, []) if id(o) not in used_eo]
    if cand:
        o = cand[0]; used_eo.add(id(o)); targets[i] = o['e']; why[i] = 'enrolled_only:' + (b['o'] or '?')
    elif i.startswith(('r:', 'u:')):
        targets[i] = 0; why[i] = 'rest/unitemized → 0'
    elif b['o'] in ('nep', 'senate', 'projects', 'house'):
        targets[i] = 0; why[i] = 'not in enrolled: ' + b['o']
    else:
        flags.append(('unplaced-bicam-line', i, b['o'], b['labels'][-2:]))
left = [o for o in M if o['status'] == 'enrolled_only' and id(o) not in used_eo]
print('targets', len(targets), collections.Counter(why.values()).most_common())
print('flags', collections.Counter(f[0] for f in flags))
print('enrolled_only not placed:', len(left), sum(o['e'] for o in left))
by = collections.Counter(); 
for o in left: by[o['enrolled_rows'][0]['department'][:40]] += o['e']
for d, a in by.most_common(): print(f'  {a/1e3:>16,.0f}K {d}')
json.dump({'targets': targets, 'why': why, 'flags': flags, 'left': left}, open(W + 'line-targets.json', 'w'))
