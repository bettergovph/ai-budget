"""Between targets.py and targets2.py: House lines the report renamed. A House line with no exact match (house_only)
and a leftover enrolled-only line in the same agency, place, fund and expense class are the same line when their
titles agree (any word order), or when one title contains the other and the report's amount is the House's or the
Senate's. Updates line-targets.json (targets, why, left)."""
import json, re, collections
from rapidfuzz import fuzz
W = '/data/bicam-report-2027/work/map/'
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
words = lambda s: re.sub(r'[^a-z0-9 ]', ' ', (s or '').lower())
B = json.load(open(W + 'bicam-rows.json')); T = json.load(open(W + 'line-targets.json'))
M = json.load(open(W + 'line-match.json'))
by_id = {}
for b in B: by_id.setdefault(b['id'], b)
hrow = {}
for o in M:
    if o['status'] == 'house_only' and len(o['house_rows']) == 1: hrow[o['house_ids'][0]] = o['house_rows'][0]
loc = lambda r: (r['dept_no'], norm(r['agency']), r['uacs_exp_cd'], norm(r['region']), norm(r['fund_source']))
# the title: the path's last step plus office and sub-unit (the House print puts NIA's new projects in the office column)
ttl = lambda r: words(' '.join([r['pap_path'].split(' > ')[-1], r['operating_unit'], r['sub_unit']]))
left = collections.defaultdict(list)
for li, o in enumerate(T['left']): left[loc(o['enrolled_rows'][0])].append(li)
pairs = []
for i, w in T['why'].items():
    if w != 'house_only' or i not in hrow: continue
    r = hrow[i]; b = by_id[i]; th = ttl(r)
    for li in left.get(loc(r), []):
        o = T['left'][li]; te = ttl(o['enrolled_rows'][0])
        ss = fuzz.token_sort_ratio(th, te); st = fuzz.token_set_ratio(th, te)
        if ss >= 85 or (st >= 90 and o['e'] in (b['h'], b['s'])):
            pairs.append((ss, st, i, li))
pairs.sort(key=lambda p: (-p[0], -p[1]))
used_i, used_l, acc = set(), set(), []
for ss, st, i, li in pairs:
    if i in used_i or li in used_l: continue
    used_i.add(i); used_l.add(li); acc.append((ss, st, i, li))
for ss, st, i, li in acc:
    o = T['left'][li]; r = o['enrolled_rows'][0]
    T['targets'][i] = o['e']; T['why'][i] = f'renamed in the report (score {ss:.0f}/{st:.0f})'
    print(f"  {i:14} {by_id[i]['h'] / 1e3:>12,.0f}K → {o['e'] / 1e3:>12,.0f}K | {ttl(hrow[i])[:70]} → {ttl(r)[:70]}")
T['left'] = [o for li, o in enumerate(T['left']) if li not in used_l]
print('renamed House lines', len(acc), '; house_only left', sum(1 for w in T['why'].values() if w == 'house_only'), '; enrolled-only left', len(T['left']))
json.dump(T, open(W + 'line-targets.json', 'w'))
