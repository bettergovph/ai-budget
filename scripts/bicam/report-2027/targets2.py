"""Second pass: enrolled-only lines left over → the editor's Senate/NEP-only lines (labels there are often run
together), by agency + class + title similarity, amount equality as a strong hint. Updates line-targets.json."""
import json, re, collections
from rapidfuzz import fuzz
W = '/data/bicam-report-2027/work/map/'
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
words = lambda s: re.sub(r'[^a-z0-9 ]', ' ', (s or '').lower())
GENERIC = {'airport', 'project', 'projects', 'construction', 'of', 'the', 'and', 'building', 'road', 'roads', 'program', 'development',
           'improvement', 'rehabilitation', 'new', 'phase', 'facility', 'facilities', 'center', 'office', 'school', 'hall', 'for', 'in',
           'a', 'to', 'with', 'ii', 'i', 'iii', 'central', 'regional', 'national', 'capital', 'region', 'ncr'}
B = json.load(open(W + 'bicam-rows.json')); T = json.load(open(W + 'line-targets.json'))
M = json.load(open(W + 'line-match.json'))
slug_no = {}
by_id = {}
for b in B: by_id.setdefault(b['id'], b)
for o in M:
    for i in o['house_ids']:
        if i in by_id: slug_no[by_id[i]['dept']] = (o['house_rows'] or o['enrolled_rows'])[0]['dept_no']
U = [b for b in B if b['kind'] == 'line' and T['why'].get(b['id'], '').startswith('not in enrolled')]
cand = collections.defaultdict(list)
for b in U: cand[(slug_no.get(b['dept']), norm(b['agency']), b['e'])].append(b)
pairs = []
for li, o in enumerate(T['left']):
    r = o['enrolled_rows'][0]
    txt = words(' '.join([r['pap_path'].split(' > ')[-1], r['region'], r['operating_unit'], r['sub_unit']]))
    for b in cand.get((r['dept_no'], norm(r['agency']), r['uacs_exp_cd']), []):
        bt = words(' '.join(b['labels'][2:]))
        sc = fuzz.token_set_ratio(txt, bt)
        eq = b['s'] == o['e']
        # the title check, always on a title: the last label that isn't a place or office (v1 skipped the check when
        # the last label was an office, which paired "Active Transport Program" with "Service Contracting Program ...")
        LOC = r'(?i)^(regional office|central office|national capital|region |cordillera|bangsamoro|negros island|regional field unit)'
        last = b['labels'][-1]
        if re.match(LOC, last.strip()):
            last = next((x for x in reversed(b['labels'][2:]) if not re.match(LOC, x.strip())), last)
        title = r['pap_path'].split(' > ')[-1]
        # and a word that tells them apart in common, with the title or the office (v1 put Mati Airport and Daet
        # Airport on Senate lines the Senate's print had labelled "Borongan Airport": only "airport" was shared)
        dw = lambda s: set(words(s).split()) - GENERIC
        if dw(last) and not (dw(title) & dw(last)) and not (dw(r['operating_unit'] + ' ' + r['sub_unit']) & dw(last)):
            continue
        if max(fuzz.token_sort_ratio(words(title), words(last)), fuzz.token_sort_ratio(words(r["operating_unit"] + " " + r["sub_unit"]), words(last)), fuzz.partial_ratio(words(title), words(last)) - 10) < 70:
            continue
        if (eq and sc >= 75) or sc >= 90:
            pairs.append((eq, sc, li, b['id']))
pairs.sort(key=lambda p: (not p[0], -p[1]))
used_l, used_b, acc = set(), set(), []
for eq, sc, li, bid in pairs:
    if li in used_l or bid in used_b: continue
    used_l.add(li); used_b.add(bid); acc.append((eq, sc, li, bid))
for eq, sc, li, bid in acc:
    o = T['left'][li]
    T['targets'][bid] = o['e']; T['why'][bid] = f"enrolled_only~{by_id[bid]['o']} (score {sc:.0f}{', same amount' if eq else ''})"
    o['placed_on'] = bid
left = [o for i, o in enumerate(T['left']) if i not in used_l]
print('accepted', len(acc), 'same amount', sum(1 for a in acc if a[0]))
for eq, sc, li, bid in sorted(acc, key=lambda a: a[1])[:12]:
    o = T['left'][li]; r = o['enrolled_rows'][0]
    print(f"  {sc:.0f} {'=' if eq else '≠'} {o['e']/1e3:,.0f}K vs {by_id[bid]['s']/1e3:,.0f}K | {r['pap_path'].split(' > ')[-1][:50]} | {r['operating_unit'][:25]} || {' > '.join(by_id[bid]['labels'][-2:])[:80]}")
T['left2'] = left
print('still left', len(left), sum(o['e'] for o in left))
by = collections.Counter()
for o in left: by[o['enrolled_rows'][0]['department'][:40]] += o['e']
for d, a in by.most_common(): print(f'  {a/1e3:>16,.0f}K {d}')
json.dump(T, open(W + 'line-targets.json', 'w'))
