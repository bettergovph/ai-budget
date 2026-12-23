"""Flatten the bicam tree (data/bicam/2027/d/*.json) into one row per line and per project."""
import json, glob, sys, os
src = sys.argv[1]; out = sys.argv[2]
rows = []
def walk(n, path, dept, ag):
    labels = path + [n['l']]
    for x in n.get('x', []) or []:
        r = {'dept': dept, 'agency_no': ag['no'], 'agency_id': ag['id'], 'agency': ag['name'], 'labels': labels, 'kinds': None,
             'id': x['id'], 'e': x.get('e'), 'n': x['n'], 'h': x['h'], 's': x['s'], 'o': x.get('o'), 'p': x.get('p'), 'a': x.get('a'),
             'z': x.get('z'), 'm': x.get('m'), 't': x.get('t'), 'r': x.get('r'), 'of': x.get('of'), 'st': x.get('st'), 'kind': 'line',
             'has_pj': bool(x.get('pj'))}
        if x['id'].startswith('dpwh:'): r['kind'] = 'dpwh'
        rows.append(r)
        for p in x.get('pj', []) or []:
            rows.append({'dept': dept, 'agency_no': ag['no'], 'agency_id': ag['id'], 'agency': ag['name'], 'labels': labels, 'parent': x['id'],
                         'id': p['id'], 'e': x.get('e'), 'n': p['n'], 'h': p['h'], 's': p['s'], 't': p.get('t'), 'ht': p.get('ht'), 'r': p.get('r'),
                         'of': p.get('of'), 'st': p.get('st'), 'kind': 'project'})
    for c in n.get('c', []) or []:
        walk(c, labels, dept, ag)
for f in sorted(glob.glob(os.path.join(src, 'd', '*.json'))):
    d = json.load(open(f))
    for a in d['agencies']:
        for t in a['tree']:
            walk(t, [], d['id'], a)
json.dump(rows, open(out, 'w'))
print(len(rows), 'rows')
