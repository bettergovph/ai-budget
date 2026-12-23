"""Hand fix-ups for the enrolled GAA line parse (layout quirks the parser misreads).
Usage: python fixups.py enrolled_line_items.csv  (rewrites in place)"""
import csv, sys
p = sys.argv[1]
rows = list(csv.DictReader(open(p)))
cols = list(rows[0].keys())
out = []
TOUR = {'RETAIL OPERATIONS DEVELOPMENT PROGRAM': ('H.1', 'DUTY FREE PHILIPPINES CORPORATION', 'REGULAR PROGRAMS', 'REGULAR PROGRAMS > Operations > RETAIL OPERATIONS DEVELOPMENT PROGRAM'),
        'MARKETING AND PROMOTIONS PROGRAM': ('H.3', 'TOURISM PROMOTIONS BOARD', 'REGULAR PROGRAMS', 'REGULAR PROGRAMS > Operations > MARKETING AND PROMOTIONS PROGRAM'),
        'Rehabilitation of Pink Mosque': ('H.2', 'TOURISM INFRASTRUCTURE AND ENTERPRISE ZONE AUTHORITY', 'PROJECT(S)', None)}
n = 0
for r in rows:
    if r['dept_no'] == 'XXXVI' and r['agency_no'] == 'A' and r['agency'] in ('REGULAR PROGRAMS', 'PROJECTS'):
        for k, (ano, ag, sec, path) in TOUR.items():
            if k in r['pap_path']:
                r['agency_no'], r['agency'], r['section'] = ano, ag, sec
                if path: r['pap_path'] = path
                else: r['pap_path'] = r['pap_path'].replace('PROJECTS >', 'PROJECT(S) >', 1)
                n += 1
    if r['agency'] == 'SOUTHERN LUZON STATE UNIVERSITY' and r['pap_path'].endswith('> ') and 'Nipa Research' in r['operating_unit']:
        med = dict(r, line=str(int(r['line']) - 2), pap_path='PROJECT(S) > Locally-Funded Project(s) > Increase in Carrying Capacity of College of Medicine',
                   operating_unit='', amount='10000000', warn='fixup')
        r['pap_path'] = 'PROJECT(S) > Locally-Funded Project(s) > Construction of Academic Building as Nipa Research Center, Infanta Campus'
        r['operating_unit'] = ''; r['warn'] = 'fixup'
        out.append(med); n += 1
    out.append(r)
w = csv.DictWriter(open(p, 'w', newline=''), fieldnames=cols); w.writeheader(); w.writerows(out)
print('fixups applied:', n, 'rows:', len(out), 'total:', sum(int(x['amount']) for x in out))
