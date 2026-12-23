"""Keep an annex match made by fuzzy title only when place names and numbers agree (as for DPWH)."""
import csv, sys, collections, importlib.util, random
spec = importlib.util.spec_from_file_location('dv', '/data/bicam-report-2027/scripts/map/dpwh_verify_ok.py')
dv = importlib.util.module_from_spec(spec); spec.loader.exec_module(dv)
W = '/data/bicam-report-2027/work/'
SURE = ('exact', 'prefix', 'exact-other-region', 'exact(dup)', 'exact+cols')
for z in ('fmr', 'hfep', 'nia'):
    M = list(csv.DictReader(open(W + f'annex/map-{z}.csv')))
    c = collections.Counter(); rej = []
    for r in M:
        meth = r['match_method']
        if not meth or int(r['enrolled_amount'] or 0) == 0 and not meth:
            r['verified'] = ''; continue
        if meth in SURE:
            r['verified'] = 'yes'
        else:
            good, why = dv.ok(r['title'], r['enrolled_title'])
            r['verified'] = 'yes' if good else 'no'; r['verify_note'] = why
            c[(meth, r['verified'])] += 1
            if not good: rej.append(r)
    print(z, dict(c))
    random.seed(2)
    for r in random.sample(rej, min(5, len(rej))): print('   rejected:', r['title'][:55], '||', r['enrolled_title'][:55], r['verify_note'])
    w = csv.DictWriter(open(W + f'map/annex-{z}-verified.csv', 'w', newline=''), fieldnames=list(M[0].keys()) + ['verified', 'verify_note'], extrasaction='ignore')
    w.writeheader(); w.writerows(M)
