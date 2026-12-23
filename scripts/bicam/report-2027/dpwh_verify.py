"""Re-check the DPWH fork's medium/low matches: keep a pair only when the place names and numbers agree."""
import csv, json, re, collections
from rapidfuzz import fuzz
W = '/data/bicam-report-2027/work/'
STOP = set('construction of the and in at along with rehabilitation improvement repair completion multi purpose building buildings facility facilities barangay brgy sitio road roads bridge bridges drainage system structure structures slope protection flood control including concreting widening phase continuation package city province municipality sta km start end mpb covered court hall school national high elementary gymnasium evacuation center office'.split())
def toks(s):
    s = re.sub(r'\(?\b(start|end)\b.*', '', s, flags=re.I)  # drop coordinates
    s = re.sub(r'\d+\.\d{3,}', ' ', s)
    return [t for t in re.findall(r'[a-z0-9]+', s.lower().replace('ñ', 'n')) if t not in STOP and len(t) > 1]
def nums(s):
    s = re.sub(r'\(?\b(start|end)\b.*', '', s, flags=re.I); s = re.sub(r'\d+\.\d{3,}', ' ', s)
    return set(re.findall(r'\b\d+\b', s))
def ok(a, b):
    na = re.sub(r'[^a-z0-9]', '', a.lower()); nb = re.sub(r'[^a-z0-9]', '', b.lower())
    short, long_ = (na, nb) if len(na) <= len(nb) else (nb, na)
    if len(short) > 25 and fuzz.ratio(short, long_[:len(short)]) >= 95: return True, 'prefix'
    if fuzz.ratio(na, nb) >= 90: return True, 'spelling'
    ta, tb = set(toks(a)), set(toks(b))
    if not ta or not tb: return False, 'no tokens'
    cov = len(ta & tb) / min(len(ta), len(tb))
    na_, nb_ = nums(a), nums(b)
    numok = not na_ or not nb_ or bool(na_ & nb_) and (na_ <= nb_ or nb_ <= na_)
    return (cov >= 0.8 and numok), f'cov {cov:.2f} num {numok}'
M = list(csv.DictReader(open(W + 'dpwh/map.csv')))
res = collections.Counter(); rej = []
for r in M:
    if r['confidence'] in ('medium', 'low'):
        t = r['house_title'] or r['title']
        good, why = ok(t, r['enrolled_title'])
        if not good and r['house_title']:
            good, why = ok(r['title'], r['enrolled_title'])
        r['verified'] = 'yes' if good else 'no'; r['verify_note'] = why
        res[(r['confidence'], r['verified'])] += 1
        if not good: rej.append(r)
    else:
        r['verified'] = 'yes' if r['confidence'] == 'high' else ''; r['verify_note'] = ''
print(res)
import random; random.seed(7)
print('--- rejected sample')
for r in random.sample(rej, 10): print(' ', r['verify_note'], '|', (r['house_title'] or r['title'])[:60], '||', r['enrolled_title'][:60])
acc = [r for r in M if r['confidence'] in ('medium', 'low') and r['verified'] == 'yes']
print('--- accepted sample')
for r in random.sample(acc, 10): print(' ', r['verify_note'], '|', (r['house_title'] or r['title'])[:60], '||', r['enrolled_title'][:60])
w = csv.DictWriter(open(W + 'map/dpwh-map-verified.csv', 'w', newline=''), fieldnames=list(M[0].keys()) + ['verified', 'verify_note'], extrasaction='ignore'); w.writeheader(); w.writerows(M)
