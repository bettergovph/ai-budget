"""Match enrolled GAA line items to the House bill's (3rd reading) line items, by agency name and full path.
Writes work/map/line-match.json: [{status, key, house_ids, h, e_amt, house_rows, enrolled_rows}]"""
import csv, json, re, collections, sys
from rapidfuzz import fuzz
words = lambda s: re.sub(r'[^a-z0-9 ]', ' ', (s or '').lower())
ttl = lambda r: words(' '.join([r['pap_path'].split(' > ')[-1], r['operating_unit'], r['sub_unit']]))
HB = '/home/jason/projects/ai-reports/data/hgab-lines/2027/hb_line_items.csv'
EN = '/data/bicam-report-2027/work/lines/enrolled_line_items.csv'
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
def key(r):
    return (r['dept_no'], norm(r['agency']), norm(r['pap_path']), norm(r['region']), norm(r['operating_unit']),
            norm(r['sub_unit']), norm(r['fund_source']), r['uacs_exp_cd'])
def hid(r):
    return 'i' + r['volume'][-1] + ':' + r['pdf_page'] + ':' + r['line'] + ':' + r['uacs_exp_cd']
H = list(csv.DictReader(open(HB))); E = list(csv.DictReader(open(EN)))
gh = collections.defaultdict(list); ge = collections.defaultdict(list)
for r in H: gh[key(r)].append(r)
for r in E: ge[key(r)].append(r)
out = []
for k in set(gh) | set(ge):
    hs, es = gh.get(k, []), ge.get(k, [])
    h = sum(int(r['amount']) for r in hs); e = sum(int(r['amount']) for r in es)
    st = 'same' if hs and es and h == e else 'changed' if hs and es else 'house_only' if hs else 'enrolled_only'
    out.append({'status': st, 'key': list(k), 'house_ids': [hid(r) for r in hs], 'h': h, 'e': e, 'house_rows': hs, 'enrolled_rows': es})
# relabel: a house_only and an enrolled_only with the same agency, class and amount, one each
ho = collections.defaultdict(list); eo = collections.defaultdict(list)
for o in out:
    if o['status'] == 'house_only': ho[(o['key'][0], o['key'][1], o['key'][7], o['h'])].append(o)
    if o['status'] == 'enrolled_only': eo[(o['key'][0], o['key'][1], o['key'][7], o['e'])].append(o)
drop = set()
for k in ho:
    if k in eo and len(ho[k]) == 1 and len(eo[k]) == 1:
        a, b = ho[k][0], eo[k][0]
        # same amount isn't enough: the titles must agree too (v1 paired Sorsogon State University's academic building with its dormitories)
        if fuzz.token_set_ratio(ttl(a['house_rows'][0]), ttl(b['enrolled_rows'][0])) < 70: continue
        a['status'] = 'relabel'; a['e'] = b['e']; a['enrolled_rows'] = b['enrolled_rows']; a['ekey'] = b['key']
        drop.add(id(b))
out = [o for o in out if id(o) not in drop]
c = collections.Counter(o['status'] for o in out)
print(c)
print('house total', sum(o['h'] for o in out), 'enrolled total', sum(o['e'] for o in out))
json.dump(out, open('/data/bicam-report-2027/work/map/line-match.json', 'w'))
