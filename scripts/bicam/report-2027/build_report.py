"""bicam/2027/report.json: the executive report on the bicameral conference committee report (src/pages/BicamReport.tsx).

  python3 scripts/bicam/report-2027/build_report.py [--data data/bicam/2027] [--out data/bicam/2027/report.json]

Reads the reconciled report (/data/bicam-report-2027/: final targets, the change report's item CSV, the General
Summary, the log's backup and plans) and the patched bicam data (overview, rows). Nothing about encoders: no names, no
drafts (only approved values were ever public). Every amount is integer pesos.
"""
import argparse, collections, csv, datetime, json, os, re

ap = argparse.ArgumentParser()
ap.add_argument('--data', default='data/bicam/2027')
ap.add_argument('--out', default='data/bicam/2027/report.json')
ap.add_argument('--list-out', default=None, help='the Insertions and put backs page\'s project list (default: report-insertions.json beside --out)')
ap.add_argument('--work', default='/data/bicam-report-2027/')
ap.add_argument('--after-api', default='backup/bicam-api-overview-after-20261223.json', help='the public API after the update, under --work')
args = ap.parse_args()
W = args.work
csv.field_size_limit(1 << 24)

ov = json.load(open(os.path.join(args.data, 'overview.json')))
G = json.load(open(W + 'work/summary/general-summary.json'))
API0 = json.load(open(W + 'backup/bicam-api-overview-20261223T050435Z.json'))['data']
API1 = json.load(open(W + args.after_api))['data']
ROWS = json.load(open(W + 'work/map/bicam-rows-patched.json'))
ITEMS = list(csv.DictReader(open(W + 'report/bicam-report-changes-all-items.csv')))
plans = [json.load(open(W + f'work/{d}/plan.json')) for d in ('d1', 'd1-fix', 'd1-fix2')]
row = {r['id']: r for r in ROWS}
I = lambda v: int(v) if v not in (None, '') else 0

# ---- departments: NEP, House, Senate (overview), bicam (General Summary), the public page before ----
gs = collections.defaultdict(list)
for g in G: gs[g['hb'] * 1000].append(g)
norm = lambda s: re.sub(r'[^a-z]', '', s.lower())
before = {d['id']: d['bicam_php'] for d in API0['departments']}
depts = []
for d in ov['depts']:
    c = gs.get(d['house'], [])
    g = next((x for x in c if norm(d['name'])[:12] in norm(x['label'])), c[0] if c else None)
    depts.append({'id': d['id'], 'roman': d.get('roman'), 'name': d['name'], 'nep': d['nep'], 'house': d['house'],
                  'senate': d['senate'], 'bicam': g['bicam'] * 1000, 'before': before.get(d['id'])})
UNPROG = 'unprogrammed-appropriations'
def tot(key, only=None):
    return sum(d[key] for d in depts if only is None or (d['id'] == UNPROG) == (only == 'u'))
totals = {k: {v: tot(v, o) for v in ('nep', 'house', 'senate', 'bicam', 'before')} for k, o in (('total', None), ('programmed', 'p'), ('unprogrammed', 'u'))}

# ---- items: the leaves (lines whose amount isn't their projects', and projects); lines whose amount is their projects' get it ----
TYPE = {'line': 'line', 'DPWH project': 'dpwh', 'FMR project': 'fmr', 'HFEP facility': 'hfep', 'NIA project': 'nia'}
def is_artifact(x):
    """Encoding placeholders and DPWH program lines the project tree carries: not the conference's lines."""
    return x['id'].startswith(('u:', 'r:')) or x['how_matched'].startswith('DPWH program line')
# A line's name, from its full path: the most specific heading (not the generic "REGULAR PROGRAMS › Operations"), with its
# fund source and expense class (DOTr's MOOE and CO lines of one project are two items); the program above it and the
# place (region › office) apart. The change report's label is only the path's last three parts ("NCR › Central Office ›
# Loan Proceeds", no project).
GENERIC = {'REGULAR PROGRAMS', 'A. REGULAR PROGRAMS', 'Operations', 'General Administration and Support', 'Support to Operations',
           'Locally-Funded Project(s)', 'Locally - Funded Project(s)', 'PROJECT(S)', 'B. PROJECT(S)', 'PROJECTS',
           'Foreign-Assisted Project(s)', 'PURPOSE(S)'}
FUNDS = {'Loan Proceeds', 'GOP Counterpart', 'Grant Proceeds'}
# Any case: the Senate's inserted headings are Annex A's capitals ("REGION III - CENTRAL LUZON", "CENTRAL OFFICE"; 2026-12-28).
PLACE = re.compile(r'^(National Capital Region|Cordillera Administrative Region|Region\b|Bangsamoro|Negros Island Region|Nationwide|Central Office$)|\((NCR|CAR|BARMM|NIR)\)', re.I)
CLASS = {'1': 'PS', '2': 'MOOE', '3': 'FinEx', '6': 'CO'}
def split_path(r):
    """(the path above the place, the place, fund source, expense class) of a line."""
    labs = list(r.get('labels') or [])
    fund = labs.pop() if labs and labs[-1] in FUNDS else None
    k = next((i for i, x in enumerate(labs) if PLACE.search(x)), len(labs))
    cls = None if r.get('labels', [''])[:1] == ['PURPOSE(S)'] else CLASS.get(str(r.get('e')))
    return labs[:k], labs[k:], fund, cls
def line_name(r, fallback):
    if not r.get('labels'): return fallback, '', ''
    above, where, fund, cls = split_path(r)
    prog = [x for x in above if x not in GENERIC]
    name = re.sub(r'^\d+\.\s*', '', prog[-1]) if prog else (above or where)[-1]
    if [w.lower() for w in where] == ['national capital region (ncr)', 'central office']: where = ['Central Office']
    extra = [x for x in (fund, cls) if x]
    return name + (f' ({", ".join(extra)})' if extra else ''), (prog[-2] if len(prog) > 1 else ''), ' › '.join(where)

items = []
for x in ITEMS:
    r = row.get(x['id'], {})
    name, ctx, where = line_name(r, x['label']) if x['type'] == 'line' else (r.get('t') or x['label'], '', '')
    items.append({'id': x['id'], 'dept': x['dept'], 'department': x['department'], 'agency': x['agency'], 'type': TYPE[x['type']],
                  'label': name, 'context': ctx, 'where': where, 'path': r.get('labels') or [], 'region': r.get('r'), 'office': r.get('of'),
                  'parent': r.get('parent'), 'nep': I(x['nep']), 'house': I(x['house']), 'senate': I(x['senate']), 'bicam': I(x['after']),
                  'before': I(x['before_public']), 'before_state': x['before_state'], 'overrode': x['overrode_decision'] == 'yes',
                  'new': x['new_in_report'] == 'yes', 'artifact': is_artifact(x)})
# Report lines that are a project a version already has, in other words or as one of several lines
# (scripts/bicam/relink-2027.json, 2026-12-23): their amount is that project's, not a new item's (as add_final.py does).
# `senate_annex` relinks (2026-12-27) are lines our Senate parse had missed; this change report predates them, so their
# report lines stay new items here.
RELINK = [r for r in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'relink-2027.json')))['lines']
          if r.get('kind') != 'senate_annex']
by_id = {it['id']: it for it in items}
for r in RELINK:
    line, orig = by_id.get(r['line']), by_id.get(r['item'])
    if not line or not orig or line['bicam'] != r['b']:
        raise SystemExit(f"build_report: relink {r['line']} → {r['item']} doesn't fit the change report's items")
    orig['bicam'] += line['bicam']
    orig['before'] += line['before']
    orig['relinked'] = True
gone = {r['line'] for r in RELINK}
items = [it for it in items if it['id'] not in gone]
print('relinked report lines folded into their projects:', len(gone))
# HFEP facilities as the program page has them (programs/hfep/projects.parquet). This change report predates the
# 2026-12-28 fixes (docs/bicam-2027.md, "HFEP per component"): the Senate's HFEP rows read per facility and category
# (scripts/senate-cr/map_hfep.py), the versions paired by component, and the report's lines per component (Montevista's
# infrastructure and Ospital ng Maynila's equipment its own lines; two Senate lines relinked). So their amounts follow
# the data, facilities it no longer has go, and its new ones come in under the HFEP line.
import pyarrow.parquet as _pq
REFRESH = ('hfep',)
_tmpl = {t: next(it for it in items if it['type'] == t) for t in REFRESH}
_pj_parent = {}
for _a in ov['annexes']:
    def _walk_pj(nodes):
        for nd in nodes:
            for x in nd.get('x') or []:
                for pp in x.get('pj') or []: _pj_parent[pp['id']] = x['id']
            _walk_pj(nd.get('c') or [])
    for ag in json.load(open(os.path.join(args.data, 'd', _a['dept'] + '.json')))['agencies']: _walk_pj(ag['tree'])
for t in REFRESH:
    now = {r['id']: r for r in _pq.read_table(os.path.join(args.data, 'programs', t, 'projects.parquet')).to_pylist()}
    have = {it['id'] for it in items if it['type'] == t}
    items = [it for it in items if it['type'] != t or it['id'] in now]
    for it in items:
        if it['type'] == t:
            r = now[it['id']]
            it.update(nep=r['nep_php'] or 0, house=r['house_php'] or 0, senate=r['senate_php'] or 0, bicam=r['bicam_php'] or 0)
    for i in now.keys() - have:
        r = now[i]
        if not any(r[f'{v}_php'] for v in ('nep', 'house', 'senate', 'bicam')): continue
        base = _tmpl[t]
        items.append({**{k: base[k] for k in ('dept', 'department', 'agency', 'type')}, 'id': i, 'label': r['title'], 'context': '',
                      'where': '', 'path': [], 'region': r['region'], 'office': r['office'], 'parent': _pj_parent[i],
                      'nep': r['nep_php'] or 0, 'house': r['house_php'] or 0, 'senate': r['senate_php'] or 0, 'bicam': r['bicam_php'] or 0,
                      'before': 0, 'before_state': '', 'overrode': False, 'new': not (r['nep_php'] or r['house_php'] or r['senate_php']),
                      'artifact': False})
    print(f'{t}: facilities as the program page has them: {len(have - now.keys())} gone, {len(now.keys() - have)} new')
# lines whose amount is the sum of their projects (FMR regional lines, the HFEP line, NIA's): the House's plus the projects' changes
pj_delta = collections.Counter()
for it in items:
    if it['parent']: pj_delta[(it['parent'], 'h')] += it['house']; pj_delta[(it['parent'], 's')] += it['senate']; pj_delta[(it['parent'], 'b')] += it['bicam']
pj_lines = []
for r in ROWS:
    if r['kind'] == 'line' and r.get('has_pj'):
        b = r['h'] + pj_delta[(r['id'], 'b')] - pj_delta[(r['id'], 'h')]
        name, ctx, where = line_name(r, ' › '.join(r['labels'][-3:]))
        pj_lines.append({'id': r['id'], 'dept': r['dept'], 'department': next(d['name'] for d in depts if d['id'] == r['dept']),
                         'agency': r['agency'], 'type': 'line', 'label': name, 'context': ctx, 'where': where, 'path': r['labels'],
                         'nep': r['n'], 'house': r['h'], 'senate': r['s'], 'bicam': b, 'projects': True})

# the leaves add up to each department's change: check
chg = collections.Counter()
for it in items: chg[it['dept']] += it['bicam'] - it['house']
bad = [d['id'] for d in depts if chg[d['id']] != d['bicam'] - d['house']]
print('departments whose items add up to the General Summary:', len(depts) - len(bad), 'of', len(depts), bad[:5])

def followed(h, s, b):
    if h == s: return 'same' if b == h else 'both_changed'
    if b == h: return 'house'
    if b == s: return 'senate'
    if min(h, s) < b < max(h, s): return 'between'
    return 'neither'
def short(it, extra=()):
    o = {k: it[k] for k in ('id', 'dept', 'department', 'agency', 'label', 'context', 'where', 'nep', 'house', 'senate', 'bicam') if it.get(k) not in (None, '')}
    for k in ('nep', 'house', 'senate', 'bicam'): o.setdefault(k, 0)
    o['followed'] = followed(it['house'], it['senate'], it['bicam'])
    for k in extra:
        if it.get(k) is not None: o[k] = it[k]
    return o

real_lines = [it for it in items if it['type'] == 'line' and not it['artifact']] + pj_lines
# whose version, by kind: count and the budget at stake (|House − Senate|)
def whose(xs):
    c = collections.Counter(); amt = collections.Counter()
    for it in xs:
        f = followed(it['house'], it['senate'], it['bicam'])
        c[f] += 1; amt[f] += abs(it['house'] - it['senate']) if f not in ('same', 'both_changed') else abs(it['bicam'] - it['house'])
    return {k: {'n': c[k], 'amount': amt[k]} for k in ('house', 'senate', 'between', 'neither', 'same', 'both_changed')}
# activities: an activity's lines summed across its places. The line-level picture splits what is one decision: the Senate
# moved DepEd's ₱31.2B for new school positions from the Central Office line to the regions' lines, and the report kept
# that; as lines it reads "₱31.2B cut" plus seventeen raises, as an activity a small net change.
acts = collections.OrderedDict()
for it in real_lines:
    r = row.get(it['id'], {})
    above, where, fund, cls = split_path(r) if r.get('labels') else ([it['id']], [], None, None)
    # The Senate lists its support to foreign-assisted projects purpose by purpose ("A. DAR — …" to "AU. DOTR — …",
    # ₱102.9B); the House bill and the report have one purpose, "3. Support to Foreign-Assisted Projects".
    if it['dept'] == UNPROG and len(above) == 2 and re.match(r'^[A-Z]{1,2}\. [A-Z]+ — ', above[1]):
        above = ['PURPOSE(S)', '3. Support to Foreign-Assisted Projects']
    k = (it['dept'], it['agency'].lower(), tuple(above), fund, cls)
    a = acts.setdefault(k, {'lines': [], 'places': set()})
    a['lines'].append(it); a['places'].add(' › '.join(where))
activities = []
for a in acts.values():
    ls = a['lines']; top = max(ls, key=lambda it: abs(it['bicam'] - it['house']))
    x = {k: top.get(k) for k in ('id', 'dept', 'department', 'agency', 'label', 'context', 'where')}
    if len(ls) > 1: x['where'] = f"{len(a['places'])} places" if len(a['places']) > 1 else x['where']; x['label'] = re.sub(r'\s+$', '', x['label'])
    x.update({v: sum(it[v] for it in ls) for v in ('nep', 'house', 'senate', 'bicam')}, n=len(ls))
    activities.append(x)
print('activities:', len(activities), 'from', len(real_lines), 'lines')
by_kind = {'activities': whose([a for a in activities]), 'lines': whose([it for it in real_lines if not it.get('projects')])}
for t in ('dpwh', 'fmr', 'hfep', 'nia'): by_kind[t] = whose([it for it in items if it['type'] == t])
dept_whose = {d['id']: followed(d['house'], d['senate'], d['bicam']) for d in depts}

# ---- the largest changes ----
big_house = sorted((it for it in activities if it['bicam'] != it['house']), key=lambda it: -abs(it['bicam'] - it['house']))[:40]
big_senate = sorted((it for it in activities if it['bicam'] != it['senate'] and it['house'] != it['senate']), key=lambda it: -abs(it['bicam'] - it['senate']))[:25]

# ---- programs (project by project) ----
def program(t):
    xs = [it for it in items if it['type'] == t]
    def s(pred, f=lambda it: it['bicam'] - it['house']):
        ys = [it for it in xs if pred(it)]; return {'n': len(ys), 'house': sum(it['house'] for it in ys), 'senate': sum(it['senate'] for it in ys), 'bicam': sum(it['bicam'] for it in ys)}
    return {
        'n': len(xs), 'house': sum(it['house'] for it in xs), 'senate': sum(it['senate'] for it in xs), 'bicam': sum(it['bicam'] for it in xs),
        'nep': sum(it['nep'] for it in xs),
        'kept': s(lambda it: it['house'] > 0 and it['bicam'] == it['house']),
        'raised': s(lambda it: it['house'] > 0 and it['bicam'] > it['house']),
        'cut': s(lambda it: 0 < it['bicam'] < it['house']),
        'removed': s(lambda it: it['house'] > 0 and it['bicam'] == 0),
        'senate_added_kept': s(lambda it: it['house'] == 0 and it['senate'] > 0 and it['bicam'] > 0),
        'senate_added_dropped': s(lambda it: it['house'] == 0 and it['senate'] > 0 and it['bicam'] == 0),
        'new': s(lambda it: it['new']),
        'house_inserted': s(lambda it: it['house'] > 0 and it['nep'] == 0),
        'house_inserted_removed': s(lambda it: it['house'] > 0 and it['nep'] == 0 and it['bicam'] == 0),
    }
programs = {t: program(t) for t in ('dpwh', 'fmr', 'hfep', 'nia')}
VERSIONS = ('nep', 'house', 'senate', 'bicam')
D = [it for it in items if it['type'] == 'dpwh']
dpwh = {
    'raised': [short(it, ('region', 'office')) for it in sorted((x for x in D if x['house'] > 0 and x['bicam'] > x['house']), key=lambda x: -(x['bicam'] - x['house']))[:25]],
    'removed': [short(it, ('region', 'office')) for it in sorted((x for x in D if x['house'] > 0 and x['bicam'] == 0), key=lambda x: -x['house'])[:25]],
    'new': [short(it, ('region', 'office')) for it in sorted((x for x in D if x['new']), key=lambda x: -x['bicam'])[:25]],
    'programs': [], 'regions': [],
}
# One name per program and region: the Senate's annex prints "CONVERGENCE AND SPECIAL SUPPORT PROGRAM" and "MIMAROPA Region".
CANON = {'mimaropa region': 'MIMAROPA'}
# DPWH's programs as the report prints them (build_programs.py's `program`, from scripts/bicam/dpwh_sections.py): its five
# programs, then Locally-Funded and Foreign-Assisted Projects, not the House bill's and the Senate's headings.
import pyarrow.parquet as pq
# Projects with an amount in each version (the overview's "From the NEP to the bicam report"; Jason, 2026-12-28: "let's also
# add the project counts"), counted on the program pages' lists so they are the counts those pages show. The build stops if
# a list's amounts disagree with the ones above.
for _key, _prog in programs.items():
    rs = pq.read_table(os.path.join(args.data, 'programs', _key, 'projects.parquet'), columns=[f'{v}_php' for v in VERSIONS]).to_pylist()
    for v in VERSIONS:
        assert sum(r[f'{v}_php'] or 0 for r in rs) == _prog[v], f'{_key}: {v} ₱{_prog[v]:,} against its program page'
    _prog['count'] = {v: sum(1 for r in rs if (r[f'{v}_php'] or 0) > 0) for v in VERSIONS}
    print(f'{_key}: projects with an amount', _prog['count'])

# The budget's printed lines with an amount in each version, for the overview's totals (Jason, 2026-12-28: "The overview
# would need to have the total number of lines and projects too") and the insertions page's other lines. A line is a
# department tree's `x`, outside DPWH's project section (`pj: 1`); the lines that carry the other lists' projects (`x.pj`:
# NIA's 7, farm-to-market roads' 16, HFEP's 1) count as their projects, and the bookkeeping rows (`r:` the rest of the
# Senate's change, `u:` unitemized) aren't lines. `changed`: lines whose amount in the report isn't the NEP's. The counted
# lines, what the project-carrying lines have beyond their projects (NIA's ₱12.19B in the NEP) and the bookkeeping rows make
# up the programmed budget less the four lists to the peso; the build stops if not.
_num = lambda v: int(v) if v not in (None, '', '0') else 0
_C = dict(zip('nhsb', VERSIONS))
_lines = {k: {'amount': dict.fromkeys(VERSIONS, 0), 'count': dict.fromkeys(VERSIONS, 0), 'changed': 0, 'rest': dict.fromkeys(VERSIONS, 0)}
          for k in ('programmed', 'unprogrammed')}
for _fn in sorted(os.listdir(os.path.join(args.data, 'd'))):
    _d = json.load(open(os.path.join(args.data, 'd', _fn)))
    _part = _lines['unprogrammed' if _d['id'] == UNPROG else 'programmed']

    def _walk(nodes, in_list):
        for nd in nodes:
            here = in_list or nd.get('pj') == 1
            for x in [] if here else nd.get('x') or []:
                a = {_C[c]: _num(x.get(c)) for c in 'nhsb'}
                if x.get('pj') or x['id'][:2] in ('r:', 'u:'):
                    for v in VERSIONS:
                        _part['rest'][v] += a[v] - sum(_num(pp.get(c)) for pp in x.get('pj') or [] for c in 'nhsb' if _C[c] == v)
                    continue
                for v in VERSIONS:
                    _part['amount'][v] += a[v]
                    _part['count'][v] += a[v] > 0
                _part['changed'] += a['nep'] != a['bicam']
            _walk(nd.get('c') or [], here)
    for _ag in _d['agencies']:
        _walk(_ag['tree'], False)
_pl = _lines['programmed']
for v in VERSIONS:
    _want = totals['programmed'][v] - sum(programs[k][v] for k in programs)
    assert _pl['amount'][v] + _pl['rest'][v] == _want, f'programmed lines, {v}: ₱{_pl["amount"][v]:,} + ₱{_pl["rest"][v]:,} against ₱{_want:,}'
# Our NEP data has no unprogrammed lines; the NEP prints the House bill's five at the same amounts (Volume III, p. 966:
# PDIC ₱57B, risk management ₱3.6B, foreign-assisted projects ₱4,721,846,000 and ₱37,831,648,000, GOCC subsidy ₱8.831B).
NEP_UNPROGRAMMED_LINES = [3_600_000_000, 4_721_846_000, 8_831_000_000, 37_831_648_000, 57_000_000_000]
_ul = _lines['unprogrammed']
_ua_doc = json.load(open(os.path.join(args.data, 'd', UNPROG + '.json')))
def _ua_lines(nodes):
    for nd in nodes:
        yield from (x for x in nd.get('x') or [] if x['id'][:2] not in ('r:', 'u:') and _num(x.get('h')) > 0)
        yield from _ua_lines(nd.get('c') or [])
_house_ua = sorted(_num(x['h']) for _ag in _ua_doc['agencies'] for x in _ua_lines(_ag['tree']))
assert _house_ua == NEP_UNPROGRAMMED_LINES, f'unprogrammed: the House bill\'s lines {_house_ua} against the NEP\'s printed ones'
assert _ul['count']['nep'] == 0, 'unprogrammed: our NEP data now has lines; count them instead'
_ul['count']['nep'] = len(NEP_UNPROGRAMMED_LINES)
_pp = {v: sum(programs[k]['count'][v] for k in programs) for v in VERSIONS}
counts = {
    'programmed': {'projects': _pp, 'lines': _pl['count'], 'lines_changed': _pl['changed']},
    'unprogrammed': {'lines': _ul['count']},
    'total': {'projects': _pp, 'lines': {v: _pl['count'][v] + _ul['count'][v] for v in VERSIONS}},
}
print('counts:', counts)
PROGRAM_OF = {r['id']: r['program'] for r in pq.read_table(os.path.join(args.data, 'programs', 'dpwh', 'projects.parquet'),
                                                            columns=['id', 'program']).to_pylist()}
for key, idx in (('programs', 1), ('regions', None)):
    g = collections.defaultdict(list); shown = {}
    for it in D:
        k = (it['region'] if idx is None else PROGRAM_OF.get(it['id']) or (it['path'][idx] if len(it['path']) > idx else '—')) or '—'
        c = CANON.get(k.lower(), k); kk = c.lower()
        if kk not in shown or (shown[kk].isupper() and not c.isupper()): shown[kk] = c
        g[kk].append(it)
    dpwh[key] = sorted(({'name': shown[k], 'n': len(v), 'house': sum(x['house'] for x in v), 'senate': sum(x['senate'] for x in v), 'bicam': sum(x['bicam'] for x in v),
                         'removed_n': sum(1 for x in v if x['house'] > 0 and x['bicam'] == 0), 'new_n': sum(1 for x in v if x['new'])} for k, v in g.items()),
                       key=lambda x: -x['bicam'])

# ---- foreign-assisted projects: lines under "Foreign-Assisted Project(s)" and DPWH's "Foreign-assisted projects" ----
# The report cuts their programmed budget (DOTr's railways, DPWH's loan projects) while Unprogrammed Appropriations'
# support to foreign-assisted projects rises: budget that waits for revenue instead of being programmed.
FA = [it for it in items if not it['artifact'] and it['type'] in ('line', 'dpwh') and any(x.lower().startswith('foreign-assisted project') for x in it['path'])]
fa_d = collections.defaultdict(list)
for it in FA: fa_d[it['department']].append(it)
# `count`: the lines with an amount in each version.
fa_sum = lambda v: {'n': len(v), **{k: sum(x[k] for x in v) for k in VERSIONS}, 'count': {k: sum(1 for x in v if x[k] > 0) for k in VERSIONS}}
ua_fap = next(a for a in activities if a['dept'] == UNPROG and a['label'] == 'Support to Foreign-Assisted Projects')
foreign_assisted = {
    **fa_sum(FA),
    'by_department': sorted(({'department': k, **fa_sum(v)} for k, v in fa_d.items()), key=lambda x: x['bicam'] - x['house']),
    'unprogrammed': {k: ua_fap[k] for k in ('nep', 'house', 'senate', 'bicam')},
    'largest': [short(it, ('type', 'region', 'office')) for it in sorted(FA, key=lambda it: it['bicam'] - it['house'])[:20]],
    # Every project, for the section's Foreign-assisted page (/bicam/2027/foreign-assisted; 2026-12-23), largest first.
    'projects': [short(it, ('type',)) for it in sorted(FA, key=lambda it: -max(it['nep'], it['house'], it['senate'], it['bicam']))],
}
print('foreign-assisted (programmed):', {k: foreign_assisted[k] for k in ('n', 'house', 'senate', 'bicam')}, 'unprogrammed support:', foreign_assisted['unprogrammed'])

# ---- new in the report, and House items it doesn't fund ----
def group(xs, val):
    g = collections.defaultdict(lambda: [0, 0])
    for it in xs: g[(it['department'], it['type'])][0] += 1; g[(it['department'], it['type'])][1] += val(it)
    return [{'department': k[0], 'type': k[1], 'n': v[0], 'amount': v[1]} for k, v in sorted(g.items(), key=lambda kv: -kv[1][1])]
NEW = [it for it in items if it['new']]
DROP = [it for it in items if it['house'] > 0 and it['bicam'] == 0 and not it['artifact']]
new_items = {'n': len(NEW), 'amount': sum(it['bicam'] for it in NEW), 'groups': group(NEW, lambda it: it['bicam']),
             'largest': [short(it, ('type',)) for it in sorted(NEW, key=lambda it: -it['bicam'])[:25]]}
dropped = {'n': len(DROP), 'house': sum(it['house'] for it in DROP), 'groups': group(DROP, lambda it: it['house']),
           'largest': [short(it, ('type',)) for it in sorted(DROP, key=lambda it: -it['house'])[:25]]}

# ---- the update to the Bicam page (2026-12-23): before (public, approved values only) and after ----
st0 = collections.Counter('pending' if it['before_state'] in ('not set', 'draft') else it['before_state'] for it in items)
st1 = collections.Counter('carried over' if it['bicam'] == it['house'] else 'decided' for it in items)
ov_rows = [it for it in items if it['overrode'] and not it['artifact']]
ph_rows = [it for it in items if it['overrode'] and it['artifact']]
byd = collections.defaultdict(lambda: [0, 0])
for it in ov_rows: byd[it['department']][0] += 1; byd[it['department']][1] += it['bicam'] - it['before']
update = {
    'set_on': '2026-12-23',
    'entries': {'first': plans[0]['entries'], 'corrections': plans[1]['entries'] + plans[2]['entries'], 'already': plans[0]['skipped']['already']},
    'items': len(items),
    # As the public page counted them (its API, before and after): an item an encoder decided at the House bill's amount
    # stays decided (126 of them); the change report's CSV calls those carried over.
    'status_before': {'decided': API0['decided']['lines'], 'carried over': API0['decided']['carried_over'],
                      'pending': len(items) - sum(1 for it in items if it['new']) - API0['decided']['lines'] - API0['decided']['carried_over'],
                      'new': sum(1 for it in items if it['new'])},
    'status_after': {'decided': API1['decided']['lines'], 'carried over': API1['decided']['carried_over'],
                     'decided_at_house': API1['decided']['lines'] - st1.get('decided', 0)},
    'changed_on_page': sum(1 for it in items if it['bicam'] != it['before']),
    'overridden': {'n': len(ov_rows), 'placeholders': len(ph_rows),
                   'by_department': [{'department': k, 'n': v[0], 'change': v[1]} for k, v in sorted(byd.items(), key=lambda kv: -kv[1][0])],
                   'largest': [dict(short(it), was=it['before']) for it in sorted(ov_rows, key=lambda it: -abs(it['bicam'] - it['before']))[:20]]},
    'carried_changed': sum(1 for it in items if it['before_state'] == 'carried over' and it['bicam'] != it['before']),
    'delayed_flags_off': sum(1 for d in API0['departments'] if d['posting_delayed']),
    'decided_before_api': API0['decided'],
}
# ---- insertions and put backs: the project lists, by what each chamber and the report did (2026-12-23) ----
# Jason: "make me a new page for the insertions report and put back in the bicam report". The labels are the Bicam
# page's (bicamMove in src/lib/bicam.ts; the Senate's from the data's `st`).
def bicam_move(it):
    n_, h, s_, b = it['nep'], it['house'], it['senate'], it['bicam']
    if not h and not s_: return ('put_back_nep' if n_ else 'added') if b else None
    if not b: return 'stays_removed' if h and not s_ else 'removed'
    if h and not s_: return 'put_back'
    if not h: return 'kept_insertion' if b == s_ else 'insertion_new_amount'
    if b == h == s_: return None
    return 'senate_amount' if b == s_ else 'house_amount' if b == h else 'new_amount'
ST = {}
def _walk(nodes):
    for nd in nodes:
        for x in nd.get('x') or []:
            if 't' in x: ST[x['id']] = x.get('st')
            for pp in x.get('pj') or []: ST[pp['id']] = pp.get('st')
        _walk(nd.get('c') or [])
for a in ov['annexes']:
    for ag in json.load(open(os.path.join(args.data, 'd', a['dept'] + '.json')))['agencies']: _walk(ag['tree'])
def region_name(r):
    """One name per region: the annexes print "REGION IVA - CALABARZON", "MIMAROPA Region", "Cordillera Administrative Region"."""
    if not r: return 'Not given'
    u = r.upper()
    if 'MIMAROPA' in u or re.search(r'\bIV-?B\b', u): return 'MIMAROPA'
    if 'CALABARZON' in u or re.search(r'\bIV-?A\b', u): return 'Region IV-A'
    if 'CORDILLERA' in u or u == 'CAR': return 'CAR'
    m = re.match(r'REGION\s+([IVX]+)\b', u)
    return f'Region {m.group(1)}' if m else r
KINDS = ('dpwh', 'fmr', 'hfep', 'nia')
PJ = [it for it in items if it['type'] in KINDS]
for it in PJ: it['move'] = bicam_move(it); it['st'] = ST.get(it['id'])
def cell(ys): return {'n': len(ys), **{k: sum(y[k] for y in ys) for k in ('nep', 'house', 'senate', 'bicam')}}
def by_kind_cell(pred): return {'all': cell([it for it in PJ if pred(it)]), **{t: cell([it for it in PJ if it['type'] == t and pred(it)]) for t in KINDS}}
def plist(ys, key, k=30): return [short(it, ('type', 'region', 'office', 'st', 'move')) for it in sorted(ys, key=key)[:k]]
put = [it for it in PJ if it['move'] == 'put_back']
reg = collections.defaultdict(list)
for it in put: reg[region_name(it['region'])].append(it)
insertions = {
    'put_back': {
        'by_kind': by_kind_cell(lambda it: it['move'] == 'put_back'),
        'stays_removed': by_kind_cell(lambda it: it['move'] == 'stays_removed'),
        'at_house': by_kind_cell(lambda it: it['move'] == 'put_back' and it['bicam'] == it['house']),
        'house_inserted': by_kind_cell(lambda it: it['move'] == 'put_back' and it['nep'] == 0),
        'regions': sorted(({'name': k, **cell(v)} for k, v in reg.items()), key=lambda g: -g['bicam']),
        'largest': plist(put, lambda it: -it['bicam']),
    },
    'senate': {
        'all': by_kind_cell(lambda it: it['house'] == 0 and it['senate'] > 0),
        'kept': by_kind_cell(lambda it: it['move'] == 'kept_insertion'),
        'new_amount': by_kind_cell(lambda it: it['move'] == 'insertion_new_amount'),
        'removed': by_kind_cell(lambda it: it['house'] == 0 and it['senate'] > 0 and it['bicam'] == 0),
        'largest_kept': plist([it for it in PJ if it['move'] in ('kept_insertion', 'insertion_new_amount')], lambda it: -it['bicam'], 25),
        'largest_removed': plist([it for it in PJ if it['house'] == 0 and it['senate'] > 0 and it['bicam'] == 0], lambda it: -it['senate'], 25),
    },
    'house': {
        'all': by_kind_cell(lambda it: it['nep'] == 0 and it['house'] > 0),
        'kept': by_kind_cell(lambda it: it['nep'] == 0 and it['house'] > 0 and it['bicam'] == it['house']),
        'changed': by_kind_cell(lambda it: it['nep'] == 0 and it['house'] > 0 and it['bicam'] > 0 and it['bicam'] != it['house']),
        'removed': by_kind_cell(lambda it: it['nep'] == 0 and it['house'] > 0 and it['bicam'] == 0),
        'senate_removed': by_kind_cell(lambda it: it['nep'] == 0 and it['house'] > 0 and it['senate'] == 0),
        'largest_removed': plist([it for it in PJ if it['nep'] == 0 and it['house'] > 0 and it['bicam'] == 0], lambda it: -it['house'], 25),
    },
    'bicam_only': {
        'by_kind': by_kind_cell(lambda it: it['move'] in ('added', 'put_back_nep')),
        'nep_put_back': by_kind_cell(lambda it: it['move'] == 'put_back_nep'),
        'largest': plist([it for it in PJ if it['move'] in ('added', 'put_back_nep')], lambda it: -it['bicam'], 25),
    },
}
# Every project in one of the page's groups, for its filters (Jason, 2026-12-23: "I think this needs the filters now as
# well instead of largest"): report-insertions.json, its own file so the other report pages don't load it.
# g, a bitmask: 1 removed by the Senate (House > 0, Senate 0), 2 a House insertion (no NEP amount), 4 a Senate
# insertion (not in the House bill), 8 in the report only (no version; or NEP only).
def groups(it):
    return ((1 if it['house'] > 0 and it['senate'] == 0 else 0) | (2 if it['nep'] == 0 and it['house'] > 0 else 0)
            | (4 if it['house'] == 0 and it['senate'] > 0 else 0) | (8 if it['move'] in ('added', 'put_back_nep') else 0))
LIST = [it for it in PJ if groups(it)]
dept_of = {}
for it in LIST:
    if dept_of.setdefault(it['type'], it['dept']) != it['dept']:
        raise SystemExit(f"build_report: {it['type']} projects in two departments ({dept_of[it['type']]}, {it['dept']})")
REGIONS = sorted({region_name(it['region']) for it in LIST})
insertions_list = {
    '_': 'The bicam report\'s Insertions and put backs page: every project of the four lists (DPWH, farm-to-market roads, HFEP, '
         'NIA) the Senate removed, a chamber inserted or only the report has. Built by scripts/bicam/report-2027/build_report.py.',
    'built_at': None,
    'groups': {'1': 'Removed by the Senate', '2': 'House insertions', '4': 'Senate insertions', '8': 'In the report only'},
    'dept_of': dept_of, 'regions': REGIONS,
    'cols': ['id', 'type', 'label', 'region', 'office', 'nep', 'house', 'senate', 'bicam', 'st', 'move', 'g'],
    'rows': [[it['id'], it['type'], it['label'], REGIONS.index(region_name(it['region'])), it.get('office') or '',
              it['nep'], it['house'], it['senate'], it['bicam'], it.get('st') or '', it['move'] or '', groups(it)]
             for it in sorted(LIST, key=lambda it: -max(it['nep'], it['house'], it['senate'], it['bicam']))],
}
print('put back in the bicam:', {t: insertions['put_back']['by_kind'][t]['n'] for t in KINDS}, 'stays removed:', {t: insertions['put_back']['stays_removed'][t]['n'] for t in KINDS})
print('senate insertions kept:', insertions['senate']['kept']['all']['n'] + insertions['senate']['new_amount']['all']['n'], 'removed:', insertions['senate']['removed']['all']['n'],
      '| house insertions:', insertions['house']['all']['all']['n'], 'removed:', insertions['house']['removed']['all']['n'])

annex = json.load(open(W + 'work/annex/summary.json')); dsum = json.load(open(W + 'work/dpwh/summary.json'))
out = {
    'built_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'senate_version': ov.get('senate'),
    'ceiling': ov['totals']['programmed']['nep'],
    'totals': totals,
    # Projects (the four lists) and printed lines with an amount in each version; `lines_changed`: programmed lines whose
    # amount in the report isn't the NEP's.
    'counts': counts,
    'departments': depts, 'dept_followed': dept_whose,
    'followed': by_kind, 'big_vs_house': [short(it, ('n',)) for it in big_house], 'big_vs_senate': [short(it, ('n',)) for it in big_senate],
    'programs': programs, 'dpwh': dpwh, 'foreign_assisted': foreign_assisted, 'new_items': new_items, 'dropped': dropped, 'insertions': insertions, 'update': update,
    'source': {'dpwh_projects': dsum['enrolled_projects'], 'dpwh_total': dsum['enrolled_total'],
               'fmr_total': annex['fmr']['enrolled_list_total'], 'agencies': [{'name': a['name'], 'no': a['no']} for a in json.load(open(W + 'work/map/gaa-2027.json'))['agencies']]},
    'checks': {'departments': len(depts), 'departments_match': sum(1 for d in depts if d['bicam'] is not None) if not bad else len(depts) - len(bad),
               'grand_total_match': totals['total']['bicam'] == 4606066495000},
}
json.dump(out, open(args.out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote', args.out, os.path.getsize(args.out) // 1024, 'KB')
insertions_list['built_at'] = out['built_at']
list_out = args.list_out or os.path.join(os.path.dirname(args.out), 'report-insertions.json')
json.dump(insertions_list, open(list_out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote', list_out, os.path.getsize(list_out) // 1024, 'KB,', len(insertions_list['rows']), 'projects;',
      {v: sum(1 for r in insertions_list['rows'] if r[-1] & int(k)) for k, v in insertions_list['groups'].items()})
print('whose (lines):', {k: v['n'] for k, v in by_kind['lines'].items()})
print('whose (activities):', {k: v['n'] for k, v in by_kind['activities'].items()})
print('totals:', {k: v['bicam'] for k, v in totals.items()})
