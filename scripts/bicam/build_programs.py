"""bicam/2027/programs/<program>/: the four project lists (DPWH, farm-to-market roads, HFEP, NIA) in the bicameral
conference committee report, for the section's program pages (src/pages/BicamProgram.tsx; Jason, 2026-12-23: "Those are
table view, reports, charts, summaries per particular annex. See our senate version's pages for references").

  python3 scripts/bicam/build_programs.py [--out data/bicam/2027] [--senate data/senate/2027]

Every project of the annex from the bicam data (`d/<dept>.json`: NEP, House, Senate and bicam amounts, the report's page),
with the Senate build's description of it (`senate/2027/compare/<program>/projects.parquet`: region, office, program,
kind of budget, the House bill's title, the NEP / House / Senate pages, the Senate's status). A bicam project id is
`<program>:<the Senate list's id>`; the report's own projects (`o: "gaa"`) take their place from the bicam data's headings.
Writes, per program:
  projects.parquet  one row per project (bicam_php null where the report doesn't have it), `move` = the Browser's label
                    (`bicamMove`, or `same` / `nep_only`), `report_title` (the report's wording, for a project it prints
                    in other words: scripts/bicam/relink-2027.json), `report_lines` (the lines it prints a split project
                    as), `search_text` for the page's search
  summary.json      totals, by label, by the Senate's status, by region, program line (HFEP: kind of budget) and office
DPWH's program line is the heading the report prints the project under (dpwh_sections.py: its five programs, then
Locally-Funded and Foreign-Assisted Projects; each heading's projects add up to its printed total, or the build stops);
a project the report doesn't print keeps the House bill's and the Senate's. Reads Volume I-C's text (pdftotext).
Needs duckdb (the Senate pipeline's venv: /tmp/senate-cr-venv/bin/python).
"""
import argparse, collections, datetime, json, os, re, sys
import duckdb

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dpwh_sections

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='data/bicam/2027')
ap.add_argument('--senate', default='data/senate/2027')
args = ap.parse_args()

PROGRAMS = ['dpwh', 'fmr', 'hfep', 'nia']
AGENCY = {'dpwh': 'Department of Public Works and Highways', 'fmr': 'Department of Agriculture',
          'hfep': 'Department of Health', 'nia': 'National Irrigation Administration'}
ov = json.load(open(os.path.join(args.out, 'overview.json')))
annex = {a['key']: a for a in ov['annexes']}


def bicam_move(n, h, s, b):
    """bicamMove (src/lib/bicam.ts), with `same` (the same in all three) and `nep_only` (NEP only, not in the report)."""
    if not h and not s:
        return ('put_back_nep' if n else 'added') if b else ('nep_only' if n else None)
    if not b: return 'stays_removed' if h and not s else 'removed'
    if h and not s: return 'put_back'
    if not h: return 'kept_insertion' if b == s else 'insertion_new_amount'
    if b == h == s: return 'same'
    return 'senate_amount' if b == s else 'house_amount' if b == h else 'new_amount'


ROMAN = ['I', 'II', 'III', 'IV-A', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII']
NAMED = [('CORDILLERA', 'CAR'), ('(CAR)', 'CAR'), ('NATIONAL CAPITAL', 'NCR'), ('(NCR)', 'NCR'), ('MIMAROPA', 'MIMAROPA'),
         ('IV-B', 'MIMAROPA'), ('CALABARZON', 'Region IV-A'), ('NEGROS ISLAND', 'NIR'), ('(NIR)', 'NIR'), ('BANGSAMORO', 'BARMM'),
         ('BARMM', 'BARMM'), ('CARAGA', 'Region XIII'), ('ILOCOS', 'Region I'), ('CAGAYAN VALLEY', 'Region II'),
         ('CENTRAL LUZON', 'Region III'), ('BICOL', 'Region V'), ('WESTERN VISAYAS', 'Region VI'), ('CENTRAL VISAYAS', 'Region VII'),
         ('EASTERN VISAYAS', 'Region VIII'), ('ZAMBOANGA', 'Region IX'), ('NORTHERN MINDANAO', 'Region X'), ('DAVAO', 'Region XI'),
         ('SOCCSKSARGEN', 'Region XII'), ('NATIONWIDE', 'Nationwide')]
def region_of(r):
    """The Senate list's region names ("Region IV-A", "CAR") for the report's own projects' ("REGION I - ILOCOS")."""
    if not r: return None
    u = r.upper()
    m = re.match(r'^REGION\s+([IVX]+(?:-[AB])?)\b', u)
    if m:
        k = m.group(1)
        if k == 'IV-B': return 'MIMAROPA'
        if k == 'IV': k = 'IV-A'
        if k in ROMAN: return f'Region {k}'
    for word, name in NAMED:
        if word in u: return name
    return r


def items_of(key):
    """(project, heading path, the line it hangs under) for every project of the annex."""
    a = annex[key]
    d = json.load(open(os.path.join(args.out, 'd', a['dept'] + '.json')))
    out = []
    def walk(nodes, path):
        for nd in nodes:
            p = path + [nd['l']]
            for x in nd.get('x') or []:
                if 't' in x:
                    if x['id'].split(':')[0] == key: out.append((x, p, None))
                for y in x.get('pj') or []:
                    if y['id'].split(':')[0] == key: out.append((y, p, x))
            walk(nd.get('c') or [], p)
    for ag in d['agencies']: walk(ag['tree'], [ag['name']])
    return a, out


def nz(v):
    return int(v) if v else None


con = duckdb.connect()
built = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
# The report's own HFEP projects: the category and component it prints them under (scripts/bicam/gaa-2027.json).
GAA_META = {p['id']: p for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gaa-2027.json')))['projects']
            if p.get('pap')}
for key in PROGRAMS:
    a, items = items_of(key)
    src = os.path.join(args.senate, 'compare', key, 'projects.parquet')
    cols = ['id', 'status', 'listed', 'title', 'hb_title', 'renamed', 'region', 'office', 'program', 'pap',
            'house_doc', 'house_page', 'nep_doc', 'nep_page', 'senate_doc', 'senate_page']
    meta = {r[0]: dict(zip(cols, r)) for r in con.execute(f"SELECT {', '.join(cols)} FROM read_parquet(?)", [src]).fetchall()}
    # The report's own projects under a line (farm-to-market roads) take its matched projects' program line.
    by_line = collections.defaultdict(collections.Counter)
    for x, path, line in items:
        m = meta.get(x['id'][len(key) + 1:])
        if m and m['program'] and line is not None: by_line[line['id']][(m['program'], m['pap'])] += 1
    # A heading the bicam data prints in capitals (the Senate annex's) reads as the Senate list's name for it.
    canon = {}
    for m in meta.values():
        for v in (m['program'], m['pap']):
            if v and (v.lower() not in canon or canon[v.lower()].isupper()): canon[v.lower()] = v
    same_name = lambda v: canon.get(v.lower(), v) if v else v
    # DPWH: the heading the report prints each project under, not the House bill's and the Senate's (dpwh_sections.py).
    printed_under = dpwh_sections.place([x for x, _, _ in items]) if key == 'dpwh' else {}
    rows = []
    for x, path, line in items:
        sid = x['id'][len(key) + 1:]
        m = meta.get(sid)
        n, h, s, b = x.get('n') or 0, x.get('h') or 0, x.get('s') or 0, x.get('b') or 0
        region, office, program, pap = (m['region'], m['office'], m['program'], m['pap']) if m else (None, None, None, None)
        st = ('untouched' if m['status'] == 'unchanged' and not m['listed'] else m['status']) if m else None
        # Where the Senate list has no place or program line (its insertions, the report's own projects): the bicam
        # data's, from the project and the headings it sits under.
        region = region or region_of(x.get('r'))
        office = office or x.get('of')
        if not program and x['id'] in GAA_META:
            program, pap = GAA_META[x['id']]['program'], GAA_META[x['id']]['pap']
        if not program:
            if key == 'dpwh':
                program = same_name(path[2]) if len(path) > 2 else None
                pap = same_name(re.sub(r'^Basic Infrastructure Program \(BIP\) - ', 'BIP - ', path[3])) if len(path) > 3 else None
            elif key == 'nia' and len(path) > 4:
                program, pap = same_name(path[4]), same_name(path[3])
            else:
                c = by_line.get(line['id'] if line else '', collections.Counter())
                program, pap = c.most_common(1)[0][0] if len(c) == 1 else (None, pap)
        if key == 'dpwh':
            program = printed_under.get(x['id']) or dpwh_sections.fallback(path, program)
        gp = x.get('gp') or [None, None]
        title = x['t']
        hb = (m or {}).get('hb_title') or x.get('ht')
        rows.append({
            'id': x['id'], 'senate_id': sid if m else None, 'title': title, 'hb_title': hb if hb and hb != title else None,
            'region': region, 'office': office, 'program': program, 'pap': pap,
            'nep_php': nz(n), 'house_php': nz(h), 'senate_php': nz(s), 'bicam_php': nz(b),
            'change_php': b - h, 'vs_senate_php': b - s,
            'move': bicam_move(n, h, s, b), 'senate_status': st, 'only_report': x.get('o') == 'gaa',
            'nep_doc': (m or {}).get('nep_doc'), 'nep_page': (m or {}).get('nep_page'),
            'house_doc': (m or {}).get('house_doc'), 'house_page': (m or {}).get('house_page'),
            'senate_doc': (m or {}).get('senate_doc'), 'senate_page': (m or {}).get('senate_page'),
            'bicam_doc': gp[0], 'bicam_page': gp[1],
            'report_title': ' · '.join(x['gt']) if x.get('gt') and not x.get('gs') else None, 'report_lines': x.get('gs'),
            'search_text': ' '.join(v for v in (title, hb, region, office, program, pap, x.get('r'), *(x.get('gt') or [])) if v).lower(),
        })
    tot = lambda rs: {'count': len(rs), **{f'{v}_php': sum(r[f'{v}_php'] or 0 for r in rs) for v in ('nep', 'house', 'senate', 'bicam')},
                      'changed': sum(1 for r in rs if (r['bicam_php'] or 0) != (r['house_php'] or 0))}
    def dim(col):
        g = collections.defaultdict(list)
        for r in rows: g[r[col] or 'Not recorded'].append(r)
        return sorted(({'label': k, **tot(v)} for k, v in g.items()), key=lambda d: -max(d['house_php'], d['bicam_php']))
    def by(col):
        g = collections.defaultdict(list)
        for r in rows: g[r[col] or 'none'].append(r)
        return {k: tot(v) for k, v in g.items()}
    total = tot(rows)
    # What the report did with the House bill's projects and the rest, as report.json's `programs` (the Overview's bars).
    def part(pred):
        rs = [r for r in rows if pred(r['nep_php'] or 0, r['house_php'] or 0, r['senate_php'] or 0, r['bicam_php'] or 0, r)]
        return {'n': len(rs), **{v: sum(r[f'{v}_php'] or 0 for r in rs) for v in ('nep', 'house', 'senate', 'bicam')}}
    parts = {
        'kept': part(lambda n, h, s, b, r: h > 0 and b == h),
        'raised': part(lambda n, h, s, b, r: h > 0 and b > h),
        'cut': part(lambda n, h, s, b, r: 0 < b < h),
        'removed': part(lambda n, h, s, b, r: h > 0 and b == 0),
        'senate_added_kept': part(lambda n, h, s, b, r: h == 0 and s > 0 and b > 0),
        'senate_added_dropped': part(lambda n, h, s, b, r: h == 0 and s > 0 and b == 0),
        'new': part(lambda n, h, s, b, r: r['only_report']),
        'nep_put_back': part(lambda n, h, s, b, r: h == 0 and s == 0 and b > 0 and not r['only_report']),
    }
    assert sum(parts[k]['bicam'] for k in ('kept', 'raised', 'cut', 'senate_added_kept', 'new', 'nep_put_back')) == total['bicam_php'], key
    assert total['bicam_php'] == a['bicam'], (key, total['bicam_php'], a['bicam'])
    summary = {
        '_': 'One project list of the bicameral conference committee report, for /bicam/2027/<program>. Built by scripts/bicam/build_programs.py.',
        'built_at': built, 'key': key, 'agency': AGENCY[key], 'title': a['title'], 'senate_doc': a['senate_doc'], 'house_doc': a['house_doc'],
        **total, 'parts': parts, 'moves': by('move'), 'senate_status': by('senate_status'),
        'regions': dim('region'), 'programs': dim('pap' if key == 'hfep' else 'program'),
        'offices': dim('office') if key in ('dpwh', 'nia') else None,
    }
    od = os.path.join(args.out, 'programs', key)
    os.makedirs(od, exist_ok=True)
    tmp = os.path.join(od, 'rows.json')
    json.dump(rows, open(tmp, 'w'))
    con.execute(f"""COPY (SELECT id, senate_id, title, hb_title, region, office, program, pap,
                         nep_php::BIGINT nep_php, house_php::BIGINT house_php, senate_php::BIGINT senate_php, bicam_php::BIGINT bicam_php,
                         change_php::BIGINT change_php, vs_senate_php::BIGINT vs_senate_php, move, senate_status, only_report,
                         nep_doc, nep_page::INTEGER nep_page, house_doc, house_page::INTEGER house_page,
                         senate_doc, senate_page::INTEGER senate_page, bicam_doc, bicam_page::INTEGER bicam_page,
                         report_title, report_lines::INTEGER report_lines, search_text
                  FROM read_json(?, format='array', columns={{
                    id: 'VARCHAR', senate_id: 'VARCHAR', title: 'VARCHAR', hb_title: 'VARCHAR', region: 'VARCHAR', office: 'VARCHAR',
                    program: 'VARCHAR', pap: 'VARCHAR', nep_php: 'BIGINT', house_php: 'BIGINT', senate_php: 'BIGINT', bicam_php: 'BIGINT',
                    change_php: 'BIGINT', vs_senate_php: 'BIGINT', move: 'VARCHAR', senate_status: 'VARCHAR', only_report: 'BOOLEAN',
                    nep_doc: 'VARCHAR', nep_page: 'INTEGER', house_doc: 'VARCHAR', house_page: 'INTEGER', senate_doc: 'VARCHAR',
                    senate_page: 'INTEGER', bicam_doc: 'VARCHAR', bicam_page: 'INTEGER', report_title: 'VARCHAR', report_lines: 'INTEGER',
                    search_text: 'VARCHAR'}})
                  ORDER BY greatest(coalesce(house_php, 0), coalesce(bicam_php, 0)) DESC, id)
                 TO '{os.path.join(od, 'projects.parquet')}' (FORMAT parquet, COMPRESSION zstd)""", [tmp])
    os.remove(tmp)
    json.dump(summary, open(os.path.join(od, 'summary.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f"{key}: {len(rows):,} projects, bicam ₱{total['bicam_php']:,} (annex ₱{a['bicam']:,}); "
          f"{sum(1 for r in rows if r['only_report'])} only in the report; regions {len(summary['regions'])}, "
          f"programs {len(summary['programs'])}; not recorded region {sum(1 for r in rows if not r['region'])}")
