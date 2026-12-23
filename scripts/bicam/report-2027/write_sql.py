"""Log entries that set every bicam amount to the enrolled GAA's. Guarded like the Worker's (src/worker/bicam.ts
append/bulk): an entry is written only if its item's newest entry is still the one read here.
  python write_sql.py <backup sqlite> [--chunk 4000]  → work/d1/write-NN.sql, work/d1/plan.json"""
import json, sqlite3, sys, collections, datetime
W = '/data/bicam-report-2027/work/'
DB = sys.argv[1]
CHUNK = int(sys.argv[sys.argv.index('--chunk') + 1]) if '--chunk' in sys.argv else 4000
OUTD = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else 'd1'   # work/<OUTD>/
FIX = '--fix' in sys.argv   # a second pass on the live log: corrections to the first
import os
MEMBER, NAME = os.environ['BICAM_MEMBER_ID'], os.environ['BICAM_MEMBER_NAME']   # the signing editor's review_members id and bicam_editors name
AT = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
NOTE = 'Bicameral conference committee report (GAA FY 2027 as enrolled), encoded 2026-12-23 at Jason’s request'
if FIX: NOTE += '; correction: matched to the report again'
F = json.load(open(W + 'map/final-targets.json'))
c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
cur = {r['item']: dict(r) for r in c.execute(
    'SELECT * FROM bicam_log b WHERE fy = 2027 AND seq = (SELECT MAX(seq) FROM bicam_log WHERE fy = 2027 AND item = b.item)')}
def q(v):
    if v is None: return 'NULL'
    if isinstance(v, int): return str(v)
    return "'" + str(v).replace("'", "''") + "'"
SMALL = {'of', 'and', 'the', 'for', 'in', 'on', 'to', 'a'}
def title(s):
    return ' '.join(w.lower() if i and w.lower() in SMALL else w.capitalize() for i, w in enumerate((s or '').split()))
def stmt(item, dept, label, value, text, nep, house, senate, note, approved, prev_seq):
    return (f"INSERT INTO bicam_log (fy, item, dept, label, value, text, prev, prev_text, nep, house, senate, note, member_id, name, at, undoes, approved, prev_approved) "
            f"SELECT 2027, {q(item)}, {q(dept)}, {q(label[:300])}, {q(value)}, {q(text)}, "
            f"(SELECT value FROM bicam_log WHERE fy = 2027 AND item = {q(item)} ORDER BY seq DESC LIMIT 1), "
            f"(SELECT text FROM bicam_log WHERE fy = 2027 AND item = {q(item)} ORDER BY seq DESC LIMIT 1), "
            f"{q(nep)}, {q(house)}, {q(senate)}, {q(note)}, {q(MEMBER)}, {q(NAME)}, {q(AT)}, NULL, {approved}, "
            f"COALESCE((SELECT approved FROM bicam_log WHERE fy = 2027 AND item = {q(item)} ORDER BY seq DESC LIMIT 1), 0) "
            f"WHERE COALESCE((SELECT MAX(seq) FROM bicam_log WHERE fy = 2027 AND item = {q(item)}), 0) = {prev_seq};")
out = []; plan = []; skip = collections.Counter()
for item, f in F.items():
    t, h = f['t'], f['h']
    e = cur.get(item)
    if e and e['value'] == t and e['approved'] in (1, 2):
        skip['already'] += 1; continue
    approved = 2 if t == h else 1
    label = f['label'] if f['kind'] in ('project', 'dpwh') else f"{title(f['agency'])} › {f['label']}"
    note = NOTE
    out.append(stmt(item, f['dept'], label, t, None, f['n'], h, f['s'], note, approved, e['seq'] if e else 0))
    plan.append({'item': item, 'dept': f['dept'], 'kind': f['kind'], 'label': label, 'from_value': e['value'] if e else None,
                 'from_approved': e['approved'] if e else None, 'to': t, 'approved': approved, 'h': h, 's': f['s'], 'why': f['why']})
# Old shared ids (now unique, `<id>:<6 hex>`): clear the few that held an amount, so nothing counts them
patched = {r['id'] for r in json.load(open(W + 'map/bicam-rows-patched.json'))}
for item, e in cur.items():
    if not item.startswith('set:') and item not in patched and e['value'] is not None:
        why = (': this line was added from the report twice; the report\'s line is the existing one, renamed, so this copy is cleared'
               if item.startswith('g:') else ': this id was shared by several lines; each now has its own')
        out.append(stmt(item, e['dept'], e['label'], None, None, e['nep'], e['house'], e['senate'], NOTE + why, 0, e['seq']))
        plan.append({'item': item, 'dept': e['dept'], 'kind': 'retired id', 'label': e['label'], 'from_value': e['value'], 'to': None})
# "Decided, posting delayed" flags: the report is out, so they go off
for item, e in cur.items():
    if item.startswith('set:delayed:') and e['text'] == 'on':
        out.append(stmt(item, e['dept'], e['label'], None, None, None, None, None, NOTE + ': numbers posted', 0, e['seq']))
        plan.append({'item': item, 'dept': e['dept'], 'kind': 'setting', 'label': e['label'], 'from_text': 'on', 'to_text': None})
for i in range(0, len(out), CHUNK):
    open(W + f'{OUTD}/write-{i // CHUNK:02d}.sql', 'w').write('\n'.join(out[i:i + CHUNK]) + '\n')
json.dump({'at': AT, 'entries': len(out), 'skipped': dict(skip), 'plan': plan}, open(W + f'{OUTD}/plan.json', 'w'))
print('entries', len(out), 'files', (len(out) + CHUNK - 1) // CHUNK, 'skipped', dict(skip))
print(collections.Counter((p['kind'], p.get('approved')) for p in plan))
