"""New lines for what the enrolled GAA (bicam report) itemizes and the editor has no line for.
Writes work/map/gaa-2027.json (the repo config for scripts/bicam/add_gaa.py: agencies + lines, no amounts) and
work/map/new-targets.json (id -> enrolled amount, for the log)."""
import csv, json, re, hashlib, collections, os
W = '/data/bicam-report-2027/work/'
DATA = '/data/bicam-report-2027/backup/r2-bicam-2027-before/d/'  # the data before the report (the repo copy is patched now)
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower().replace('ñ', 'n'))
h10 = lambda *p: hashlib.sha1('\x1f'.join(str(x) for x in p).encode()).hexdigest()[:10]
B = json.load(open(W + 'map/bicam-rows.json')); by_id = {}
for b in B: by_id.setdefault(b['id'], b)
T = json.load(open(W + 'map/line-targets.json')); M = json.load(open(W + 'map/line-match.json'))
slug_no = {}
for o in M:
    for i in o['house_ids']:
        if i in by_id: slug_no[(o['house_rows'] or o['enrolled_rows'])[0]['dept_no']] = by_id[i]['dept']
depts = {}
def dept(slug):
    if slug not in depts: depts[slug] = json.load(open(DATA + slug + '.json'))
    return depts[slug]
agencies, lines, targets = [], [], {}
def agency_id(slug, name, no):
    d = dept(slug)
    hit = [a for a in d['agencies'] if norm(a['name']) == norm(name)]
    if hit: return hit[0]['id']
    aid = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
    if not any(a['id'] == aid for a in agencies):
        agencies.append({'dept': slug, 'id': aid, 'no': no, 'name': name})
    return aid
VOLDOC = {'1a': 'gaa2027-vol-ia', '1b': 'gaa2027-vol-ib'}
def add(entry, amount):
    assert entry['id'] not in targets and entry['id'] not in by_id, entry['id']
    lines.append(entry); targets[entry['id']] = amount
# A. lines elsewhere (DPWH's programs are projects, below)
KIND = lambda i, n: 'section' if i == 0 else 'activity' if i == n - 1 else 'program'
for o in T['left2']:
    r = o['enrolled_rows'][0]
    if r['department'].startswith('DEPARTMENT OF PUBLIC WORKS'): continue
    slug = slug_no[r['dept_no']]
    aid = agency_id(slug, r['agency'], r['agency_no'])
    pap = r['pap_path'].split(' > ')
    path = [[KIND(i, len(pap)), p] for i, p in enumerate(pap)]
    for k, v in (('region', r['region']), ('office', r['operating_unit']), ('unit', r['sub_unit'])):
        if v: path.append([k, v])
    e = r['uacs_exp_cd']
    add({'dept': slug, 'agency': aid, 'path': path, 'id': 'g:' + h10(slug, aid, *[p[1] for p in path], e), 'e': e,
         'gp': [VOLDOC[r['volume']], int(r['pdf_page']) + 1]}, o['e'])
# B. DepEd school list
S = json.load(open(W + 'map/schools.json'))
sch = [b for b in B if b.get('a')]
for n in S['new']:
    lvl, e = {'jhs_ps': ('Junior', '1'), 'jhs_mooe': ('Junior', '2'), 'shs_mooe': ('Senior', '2')}[n['col']]
    sib = [b for b in sch if any(l.startswith('Operation of Schools') and lvl in l for l in b['labels'])
           and norm(b['labels'][-2]) == norm(n['division']) and norm(b['labels'][-3]) == norm(n['region'])]
    assert sib, n
    pre = sib[0]['labels'][:-1]
    path = [['?', l] for l in pre] + [['unit', n['school']]]
    add({'dept': 'department-of-education', 'agency': sib[0]['agency_id'], 'path': path,
         'id': 'g:' + h10('department-of-education', 'school', n['region'], n['division'], n['school'], n['col']), 'e': e,
         'gp': ['gaa2027-vol-ib', int(n['pdf_page']) + 1], 'a': 1}, n['amount'])
# C. DPWH projects
PROG = {'CSSP': 'Convergence and Special Support Program', 'FLOOD': 'Flood Management Program', 'AP': 'Asset Preservation Program',
        'NDP': 'Network Development Program', 'BRIDGE': 'Bridge Program', 'LFP': 'Local Program', 'NBP': 'National Building Program'}
REG = {'national capital region': 'NCR', 'cordillera administrative region': 'CAR', 'negros island region': 'NIR', 'region iv-b': 'MIMAROPA'}
treg = lambda s: REG.get((s or '').lower(), s)
VM = list(csv.DictReader(open(W + 'map/dpwh-map-verified.csv')))
place = {}
for r in VM:
    if r['verified'] == 'yes':
        b = by_id[r['item']]
        place.setdefault((r['program'], norm(r['activity']), r['region'], norm(r['office'])), b)
dp = 'department-of-public-works-and-highways'
seen = collections.Counter()
def dpwh_add(labels, agency, title, region, office, amount, page, why):
    key = (tuple(labels), title, amount, page); seen[key] += 1
    pid = 'dpwh:gaa:' + h10(*labels, title, amount, page, seen[key])
    add({'dept': dp, 'agency': agency, 'path': [['?', l] for l in labels], 'id': pid, 't': title, 'r': region, 'of': office,
         'gp': ['gaa2027-vol-ic', int(page) + 1 if page else None], 'why': why}, amount)
rej = [r for r in VM if r['verified'] == 'no']
for r in rej:
    b = by_id[r['item']]
    dpwh_add(b['labels'], b['agency_id'], r['enrolled_title'], b['r'], b['of'], int(r['enrolled']), r['enrolled_page'], 'match rejected: ' + r['item'])
U = list(csv.DictReader(open(W + 'dpwh/unmatched-enrolled.csv')))
fall = 0
for r in U:
    reg = r['subregion'] if r['office'] == 'Central Office' and r['subregion'] else r['region']
    reg = treg(reg)
    b = place.get((r['program'], norm(r['activity']), reg, norm(r['office'])))
    if b is None:
        # same program + activity anywhere: take its labels to the activity, then region / office
        cand = [v for k, v in place.items() if k[0] == r['program'] and k[1] == norm(r['activity'])]
        if not cand:
            cand = [v for k, v in place.items() if k[0] == r['program']]
            labels = cand[0]['labels'][:2] + [r['activity'], reg, r['office']]
        else:
            labels = cand[0]['labels'][:3] + [reg, r['office']]
        fall += 1
    else:
        labels = b['labels']
    dpwh_add(labels, (b or cand[0])['agency_id'], r['title'], reg, r['office'], int(r['amount']), r['page'], 'unmatched' + (' · ' + r['note'] if r['note'] else ''))
# D. annex projects: farm-to-market roads, HFEP (into their line's project list), NIA (its sub-program's line)
projects = []; moves = []
ZDEPT = {'fmr': 'department-of-agriculture', 'hfep': 'department-of-health', 'nia': 'budgetary-support-to-government-corporations'}
pseen = collections.Counter()
def proj_add(z, line, title, amount, region, office, page, why):
    key = (z, line, title, amount, page); pseen[key] += 1
    pid = f'{z}:gaa:' + h10(line, title, amount, page, pseen[key])
    assert pid not in targets and pid not in by_id
    projects.append({'dept': ZDEPT[z], 'line': line, 'id': pid, 't': title, 'r': region or None, 'of': office or None,
                     'gp': ['gaa2027-vol-ib', int(page) + 1 if page not in (None, '') else None], 'why': why})
    targets[pid] = amount
for z in ('fmr', 'hfep'):
    for r in csv.DictReader(open(W + f'annex/new-{z}.csv')):
        proj_add(z, r['parent'], r['title'], int(r['amount']), r.get('region'), r.get('office'), r['pdf_page'], 'new in the report')
    for r in csv.DictReader(open(W + f'map/annex-{z}-verified.csv')):
        if r['verified'] == 'no':
            proj_add(z, r['parent'], r['enrolled_title'], int(r['enrolled_amount']), r.get('region'), None, r.get('enrolled_page'), 'match rejected: ' + r['bicam_id'])
NM = json.load(open(W + 'map/nia-moves.json'))
for n in NM['new']:
    proj_add('nia', n['line'], n['title'], n['amount'], n.get('region'), n.get('office'), n.get('pdf_page'), n.get('why') or ('split from ' + n['split_from'] if n.get('split_from') else 'new in the report'))
for m in NM['moves']:
    moves.append({'dept': ZDEPT['nia'], 'id': m['id'], 'from': m['from'], 'to': m['to']})
cfg = {'_': 'Lines and projects the bicameral conference committee report (the GAA as enrolled, FY 2027) itemizes that '
            'neither the House bill nor the Senate version has as a line here (2026-12-23). Added to the built department files by '
            'add_gaa.py with no NEP/House/Senate amount; their amounts are log entries like every other bicam amount. '
            '`path`: headings from the agency tree down (matched by label, created when missing); `gp`: [GAA document, PDF page].',
       'agencies': agencies, 'lines': lines, 'projects': projects, 'moves': moves}
json.dump(cfg, open(W + 'map/gaa-2027.json', 'w'), ensure_ascii=False, indent=0)
json.dump(targets, open(W + 'map/new-targets.json', 'w'))
c = collections.Counter(l['dept'] for l in lines)
print('agencies', agencies); print('lines', len(lines), c.most_common()); print('dpwh fallback placements', fall)
print('projects', len(projects), collections.Counter(p['id'].split(':')[0] for p in projects), 'moves', len(moves))
print('amount', sum(targets.values()))
