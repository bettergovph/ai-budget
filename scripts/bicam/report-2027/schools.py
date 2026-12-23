"""DepEd school-list lines (the editor's `a` lines, ids shared per page) → enrolled school list amounts."""
import csv, json, re, collections
W = '/data/bicam-report-2027/work/map/'
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
B = json.load(open(W + 'bicam-rows.json'))
H = list(csv.DictReader(open('/home/jason/projects/ai-reports/data/hgab-lines/2027/deped_niu_schools.csv')))
E = list(csv.DictReader(open('/data/bicam-report-2027/work/lines/enrolled_deped_annex.csv')))
ALIAS = {'kiloganintegrtaedschool': 'kiloganintegratedschool', 'fatimaextension)': None,
         'fatimanationalhighschoollegardadosnationalhighschoolfatimaextension': 'fatimanationalhighschoollegardadosnationalhighschool'}
def k(r):
    s = norm(r['school']); s = ALIAS.get(s, s) if s in ALIAS else s
    return (norm(r['region']), norm(r['division']), s)
for i, r in enumerate(E):
    if r['school'] == 'Fatima Extension)':
        prev = E[i - 1]; assert 'Legarda Dos' in prev['school'], prev
        for c in ('jhs_ps', 'jhs_mooe', 'jhs_total', 'shs_mooe'): prev[c] = r[c]
E = [r for r in E if r['school'] != 'Fatima Extension)']
he = {k(r): r for r in H if r['level'] == 'school'}; ee = {k(r): r for r in E if r['level'] == 'school'}
S = [b for b in B if b.get('a')]
print('school lines', len(S), 'h', sum(b['h'] for b in S))
out = []; miss = []
for b in S:
    lab = b['labels']
    i = next(j for j, l in enumerate(lab) if l.startswith('Operation of Schools'))
    lvl = 'jhs' if 'Junior' in lab[i] else 'shs'
    reg, div, sch = lab[i + 1], lab[i + 2], lab[i + 3]
    col = {('jhs', '1'): 'jhs_ps', ('jhs', '2'): 'jhs_mooe', ('shs', '2'): 'shs_mooe'}[(lvl, b['e'])]
    ns = norm(sch); key = (norm(reg), norm(div), ALIAS.get(ns, ns) if ns in ALIAS else ns)
    hr = he.get(key); er = ee.get(key)
    if hr is None: miss.append(('house?', b['id'], reg, div, sch)); continue
    if int(hr[col]) != b['h']: miss.append(('h differs', b['id'], sch, col, hr[col], b['h']))
    tgt = int(er[col]) if er else 0
    out.append({'id': b['id'], 'labels': lab, 'e': b['e'], 'col': col, 'h': b['h'], 'target': tgt, 'school': sch, 'division': div, 'region': reg, 'in_enrolled': bool(er)})
print('mapped', len(out), 'problems', len(miss), miss[:5])
ch = [o for o in out if o['target'] != o['h']]
print('changed', len(ch), sum(o['target'] - o['h'] for o in ch))
for o in ch: print('  ', o['school'][:45], o['col'], o['h'], '->', o['target'])
# enrolled values with no editor line: new schools, or a column the House printed as 0/-
have = {k({'region': o['region'], 'division': o['division'], 'school': o['school']}) + (o['col'],) for o in out}
new = []
for key, er in ee.items():
    for col in ('jhs_ps', 'jhs_mooe', 'shs_mooe'):
        if int(er[col] or 0) and key + (col,) not in have:
            new.append({'region': er['region'], 'division': er['division'], 'school': er['school'], 'col': col, 'amount': int(er[col]), 'pdf_page': er['pdf_page'], 'new_school': key not in he})
print('new school-list lines', len(new), sum(n['amount'] for n in new))
for n in new: print('  ', n)
json.dump({'map': out, 'new': new}, open(W + 'schools.json', 'w'))
