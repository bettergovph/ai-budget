"""The change report: what the update to the bicam report did, against the backup.

  python3 report.py [patched data dir]
Writes report/bicam-report-changes.md and report/bicam-report-changes-all-items.csv.
"""
import json, csv, sqlite3, collections, os, sys
SIGNER = os.environ.get('BICAM_MEMBER_NAME', 'an admin')
W = '/data/bicam-report-2027/work/'; OUT = '/data/bicam-report-2027/report/'
B = '/data/bicam-report-2027/backup/'
DB = B + 'bicam-20261223T050435Z.sqlite'
PATCHED = sys.argv[1] if len(sys.argv) > 1 else '/tmp/bicam-gaa-test'
os.makedirs(OUT, exist_ok=True)
F = json.load(open(W + 'map/final-targets.json'))
ov = json.load(open(os.path.join(PATCHED, 'overview.json')))
API0 = json.load(open(B + 'bicam-api-overview-20261223T050435Z.json'))['data']
plan = json.load(open(W + 'd1/plan.json'))
cfg = json.load(open(W + 'map/gaa-2027.json'))
c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
c.execute('CREATE TEMP TABLE m AS SELECT item, MAX(seq) s FROM bicam_log WHERE fy = 2027 GROUP BY item')
cur = {r['item']: dict(r) for r in c.execute('SELECT b.* FROM bicam_log b JOIN m ON b.seq = m.s')}
G = json.load(open(W + 'summary/general-summary.json'))
gs = {}
for g in G: gs.setdefault(g['hb'] * 1000, g)
dname = {d['id']: d['name'] for d in ov['depts']}
title = lambda s: (s or '').title().replace(' And ', ' and ').replace(' Of ', ' of ').replace(' The ', ' the ').replace(' For ', ' for ')

# ---- department totals before (public = approved only; editor = with drafts) ----
pub_before = collections.Counter(); ed_before = collections.Counter()
for d in ov['depts']: pub_before[d['id']] = ed_before[d['id']] = d['house']
for it, e in cur.items():
    if it.startswith('set:') or e['value'] is None or e['house'] is None: continue
    ed_before[e['dept']] += e['value'] - e['house']
    if e['approved'] in (1, 2): pub_before[e['dept']] += e['value'] - e['house']
api_before = {d['id']: d['bicam_php'] for d in API0['departments']}
delayed_before = [d['id'] for d in API0['departments'] if d['posting_delayed']]

# ---- item rows ----
STATE = {0: 'draft', 1: 'decided', 2: 'carried over'}
def group(it, f):
    if f['kind'] == 'dpwh': return 'DPWH project'
    if f['kind'] == 'project': return {'fmr': 'FMR project', 'nia': 'NIA project', 'hfep': 'HFEP facility'}[it.split(':')[0]]
    return 'line'
rows = []
for it, f in F.items():
    e = cur.get(it)
    has = bool(e and e['value'] is not None)
    pb = e['value'] if has and e['approved'] in (1, 2) else f['h']
    eb = e['value'] if has else f['h']
    st = STATE[e['approved']] if has else 'not set'
    rows.append({'id': it, 'dept': f['dept'], 'department': title(dname.get(f['dept'], f['dept'])), 'agency': title(f['agency']),
                 'type': group(it, f), 'label': f['label'], 'nep': f['n'], 'house': f['h'], 'senate': f['s'],
                 'before_state': st, 'before_public': pb, 'before_editor': eb, 'after': f['t'],
                 'after_state': 'carried over' if f['t'] == f['h'] else 'decided',
                 'change_vs_public': f['t'] - pb, 'change_vs_house': f['t'] - f['h'],
                 'overrode_decision': 'yes' if st == 'decided' and eb != f['t'] else '',
                 'new_in_report': 'yes' if f['why'] == 'new from GAA' else '', 'how_matched': f['why']})
with open(OUT + 'bicam-report-changes-all-items.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader()
    w.writerows(sorted(rows, key=lambda r: (r['dept'], -abs(r['change_vs_public']), r['id'])))
changed_only = [r for r in rows if r['change_vs_public'] != 0]
with open(OUT + 'bicam-report-changes-changed-items.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader()
    w.writerows(sorted(changed_only, key=lambda r: -abs(r['change_vs_public'])))

P = lambda v: '—' if v is None else (f"₱{v / 1e3:,.0f}K" if v >= 0 else f"−₱{-v / 1e3:,.0f}K")
S = lambda v: '—' if v is None else ('+' if v > 0 else '') + (f"₱{v / 1e3:,.0f}K" if v >= 0 else f"−₱{-v / 1e3:,.0f}K")
N = lambda v: f"{v:,}"
def item_name(r):
    lab = r['label'] if r['type'] == 'line' else r['label']
    return (r['agency'] + ' › ' if r['type'] == 'line' else '') + (lab or r['id']).replace('|', '/')

L = []
A = L.append
A('# Bicam numbers updated to the bicameral conference committee report (FY 2027)\n')
A('Encoded 23 December 2026, from the enrolled bill in the shared Drive folder ("BICAM Report (H.B. No. 10858)": GAA Volumes I-A, I-B, I-C and II, '
  'the General Summary, the joint explanation and the provisions matrix). Every line, DPWH project and annex project (farm-to-market roads, HFEP, NIA) now carries '
  'its amount in the report.\n')
A('## What was done\n')
A(f"- **Backup first** (before any write), in `/data/bicam-report-2027/backup/`: `bicam-d1-20261223T050435Z.sql` (D1 export of `bicam_log` and `bicam_editors`, "
  f"38,082 entries), `bicam-20261223T050435Z.sqlite` (the same as SQLite), `bicam-latest-values-20261223T050435Z.json` (each item's value before), "
  f"`bicam-api-overview-20261223T050435Z.json` (the public API as it stood) and `r2-bicam-2027-before/` (the data files on R2 before).")
fix1 = json.load(open(W + 'd1-fix/plan.json')); fix2 = json.load(open(W + 'd1-fix2/plan.json'))
total_entries = plan['entries'] + fix1['entries'] + fix2['entries']
A(f"- **{N(total_entries)} new entries** in the edit log (seq 38,083–{38082 + total_entries:,}): {N(plan['entries'])} in the first pass, then "
  f"{N(fix1['entries'] + fix2['entries'])} corrections after a re-check of the matching (see \"Corrections after a re-check\"). All signed {SIGNER}, note \"Bicameral conference committee "
  f"report (GAA FY 2027 as enrolled)\". Nothing was deleted or rewritten: any entry can still be undone from the editor. {N(plan['skipped']['already'])} items were already at their report amount and approved, so they got no entry.")
A('- Every item is now **approved**: "decided" where the report differs from the House bill, "carried over" where it doesn\'t.')
A(f"- The 9 **\"decided, posting delayed\"** flags were turned off ({', '.join(title(dname.get(x, x)) for x in delayed_before)}).")
A(f"- **Data files on R2** (`bicam/2027/`) were updated for 12 departments: {N(len(cfg['lines']))} lines, {N(len(cfg['projects']))} annex projects and 2 agencies that only "
  f"the report has were added (marked \"Bicam report only\" once the page change ships), {N(len(cfg['moves']))} NIA projects were moved to the sub-program the report files them under, "
  'and the ids that DepEd\'s school lists shared (298 ids standing for 20,732 lines) were made unique so each school can hold its own amount. The 3 old shared ids that held values were cleared.')
A(f"- {N(len(F))} items in all now carry the report's amount.")
A('- **Checked after:** the live API (`/api/v1/bicam/2027`) gives every one of the 43 departments exactly its General Summary amount, and the total is '
  '**₱4,606,066,495,000** (programmed ₱4,494,082,001,000 + unprogrammed ₱111,984,494,000). The programmed total is now exactly at the NEP ceiling; before, it was ₱10,864,309,000 over.\n')

# ---- totals ----
tb = sum(pub_before.values()); te = sum(ed_before.values())
ta = 0; after = {}
for d in ov['depts']:
    g = gs.get(d['house']); after[d['id']] = g['bicam'] * 1000 if g else None; ta += after[d['id']] or 0
A('## Totals\n')
A('| | Before (public) | Before (with encoders\' drafts) | After (report) | Change |')
A('|---|---:|---:|---:|---:|')
A(f"| Whole budget | {P(tb)} | {P(te)} | {P(ta)} | {S(ta - tb)} |")
p0 = API0['totals']['programmed']['bicam_php']
A(f"| Programmed | {P(p0)} | | {P(4494082001000)} | {S(4494082001000 - p0)} |")
A(f"| Unprogrammed | {P(API0['totals']['unprogrammed']['bicam_php'])} | | {P(111984494000)} | {S(111984494000 - API0['totals']['unprogrammed']['bicam_php'])} |\n")
cnt0 = collections.Counter(r['before_state'] for r in rows); cnt1 = collections.Counter(r['after_state'] for r in rows)
A('| Items (lines and projects) | Before | After |')
A('|---|---:|---:|')
for k in ('decided', 'carried over', 'draft', 'not set'):
    A(f"| {k.capitalize()} | {N(cnt0.get(k, 0))} | {N(cnt1.get(k, 0))} |")
A(f"| **All** | {N(len(rows))} | {N(len(rows))} |\n")
A(f"Before, {N(cnt0.get('not set', 0))} items had no entry and showed their House amount, pending. The public page counted {N(API0['decided']['lines'])} decided and "
  f"{N(API0['decided']['carried_over'])} carried over (it counts lines whose amount comes from their projects once, not each project).\n")

A('## Department totals\n')
A('"Before" is what the public page showed (approved values only). "After" is the General Summary of the enrolled bill, which the live page now shows to the peso.\n')
A('| Department | House bill | Before (public) | After (report) | Change | Report vs House |')
A('|---|---:|---:|---:|---:|---:|')
for d in sorted(ov['depts'], key=lambda d: -abs((after[d['id']] or 0) - pub_before[d['id']])):
    a = after[d['id']]
    A(f"| {title(d['name'])} | {P(d['house'])} | {P(pub_before[d['id']])} | {P(a)} | {S((a or 0) - pub_before[d['id']])} | {S((a or 0) - d['house'])} |")
A(f"| **Total** | {P(sum(d['house'] for d in ov['depts']))} | {P(tb)} | {P(ta)} | {S(ta - tb)} | {S(ta - sum(d['house'] for d in ov['depts']))} |\n")
mism = [d for d in ov['depts'] if api_before.get(d['id']) != pub_before[d['id']]]
if mism:
    A(f"(Before-totals recomputed from the log; {len(mism)} differ from the public API snapshot: " + ', '.join(f"{d['id']} {S(pub_before[d['id']] - api_before[d['id']])}" for d in mism) + '.)\n')

# ---- by type ----
A('## By type of item\n')
A('| Type | Items | Changed vs public | Raised vs House | Cut vs House | Zeroed (House had it) | New in report | House total | After total |')
A('|---|---:|---:|---:|---:|---:|---:|---:|---:|')
for t in ('line', 'DPWH project', 'FMR project', 'HFEP facility', 'NIA project'):
    R = [r for r in rows if r['type'] == t]
    A(f"| {t} | {N(len(R))} | {N(sum(r['change_vs_public'] != 0 for r in R))} | {N(sum(r['after'] > r['house'] for r in R))} | "
      f"{N(sum(0 < r['after'] < r['house'] for r in R))} | {N(sum(r['house'] > 0 and r['after'] == 0 for r in R))} | {N(sum(r['new_in_report'] == 'yes' for r in R))} | "
      f"{P(sum(r['house'] for r in R))} | {P(sum(r['after'] for r in R))} |")
A('\n(Annex project totals overlap their lines: a farm-to-market road, HFEP or NIA line\'s amount is the sum of its projects. The department totals above count each peso once.)\n')

# ---- encoder decisions overridden ----
ov_all = [r for r in rows if r['overrode_decision']]
ph_rows = [r for r in ov_all if r['id'].startswith(('u:', 'r:'))]
ov_rows = [r for r in ov_all if not r['id'].startswith(('u:', 'r:'))]
A(f"## Encoders' decisions the report overrode ({N(len(ov_rows))}, plus {N(len(ph_rows))} placeholders retired)\n")
A(f"{N(len(ph_rows))} of the approved decisions were placeholder lines (\"Bicam change, not yet itemized\" for DPWH and DOTr, \"Rest of the Senate's change\"): "
  "they held a department's net change until the report itemized it. They're 0 now; the itemized lines carry those amounts, and DPWH (₱649,056,577,000) and DOTr (₱222,078,538,000) end where the encoders had them.\n")
A('The rest are items an encoder had approved as "decided" at an amount the report doesn\'t have. Many are pairs where the encoder put an amount in one expense class or office and the report puts it in another '
  '(the agency\'s total is the same), or Senate lines the report funds under a different line. All are in the CSV (`overrode_decision = yes`).\n')
byd = collections.defaultdict(lambda: [0, 0])
for r in ov_rows: byd[r['department']][0] += 1; byd[r['department']][1] += r['after'] - r['before_editor']
A('| Department | Decisions overridden | Net change |'); A('|---|---:|---:|')
for k, (n, v) in sorted(byd.items(), key=lambda kv: -kv[1][0]): A(f"| {k} | {N(n)} | {S(v)} |")
A('\nLargest 25:\n')
A('| Department | Item | Encoder\'s decision | Report | Difference |'); A('|---|---|---:|---:|---:|')
for r in sorted(ov_rows, key=lambda r: -abs(r['after'] - r['before_editor']))[:25]:
    A(f"| {r['department']} | {item_name(r)[:140]} | {P(r['before_editor'])} | {P(r['after'])} | {S(r['after'] - r['before_editor'])} |")
co = [r for r in rows if r['before_state'] == 'carried over' and r['after'] != r['before_editor']]
dr = [r for r in rows if r['before_state'] == 'draft']
A(f"\nAlso: {N(len(co))} items approved as \"carried over\" got a different amount in the report, and {N(len(dr))} unapproved drafts were replaced "
  f"({N(sum(r['before_editor'] == r['after'] for r in dr))} of them already had the report's amount).\n")

# ---- largest changes ----
A('## Largest changes against the public page (top 40)\n')
A('| Department | Type | Item | Before | After | Change |'); A('|---|---|---|---:|---:|---:|')
for r in sorted(rows, key=lambda r: -abs(r['change_vs_public']))[:40]:
    A(f"| {r['department']} | {r['type']} | {item_name(r)[:140]} | {P(r['before_public'])} | {P(r['after'])} | {S(r['change_vs_public'])} |")

# ---- new in report ----
new = [r for r in rows if r['new_in_report']]
A(f"\n## New in the report ({N(len(new))} items, {P(sum(r['after'] for r in new))})\n")
A('Lines and projects the report itemizes that no version here had a line for. They\'re added to the data marked "Bicam report only" (`o: "gaa"`), with the GAA volume and page.\n')
A('| Department | Type | Items | Amount |'); A('|---|---|---:|---:|')
bynew = collections.defaultdict(lambda: [0, 0])
for r in new: bynew[(r['department'], r['type'])][0] += 1; bynew[(r['department'], r['type'])][1] += r['after']
for (dep, t), (n, v) in sorted(bynew.items(), key=lambda kv: -kv[1][1]): A(f"| {dep} | {t} | {N(n)} | {P(v)} |")
A('\nThe two agencies only the report has: Tourism Infrastructure and Enterprise Zone Authority (H.2) and Tourism Promotions Board (H.3), under Budgetary Support to Government Corporations.\n')
A('Largest 20 new items:\n')
A('| Department | Type | Item | Amount |'); A('|---|---|---|---:|')
for r in sorted(new, key=lambda r: -r['after'])[:20]: A(f"| {r['department']} | {r['type']} | {item_name(r)[:150]} | {P(r['after'])} |")

# ---- zeroed ----
z = [r for r in rows if r['house'] > 0 and r['after'] == 0]
A(f"\n## House items the report doesn't fund ({N(len(z))} items, House {P(sum(r['house'] for r in z))})\n")
A('Items with a House amount that are 0 now: the report drops them, or (for DPWH and annex projects) the report has no matching project, or the line is carried somewhere else in the report (see caveats).\n')
A('| Department | Type | Items | House amount |'); A('|---|---|---:|---:|')
byz = collections.defaultdict(lambda: [0, 0])
for r in z: byz[(r['department'], r['type'])][0] += 1; byz[(r['department'], r['type'])][1] += r['house']
for (dep, t), (n, v) in sorted(byz.items(), key=lambda kv: -kv[1][1])[:30]: A(f"| {dep} | {t} | {N(n)} | {P(v)} |")
A('\nLargest 20:\n')
A('| Department | Type | Item | House | Senate |'); A('|---|---|---|---:|---:|')
for r in sorted(z, key=lambda r: -r['house'])[:20]: A(f"| {r['department']} | {r['type']} | {item_name(r)[:150]} | {P(r['house'])} | {P(r['senate'])} |")

# ---- DPWH ----
dp = json.load(open(W + 'dpwh/summary.json'))
D = [r for r in rows if r['type'] == 'DPWH project']
rej = sum(r['how_matched'] == 'dpwh: match rejected' for r in D)
A('\n## DPWH projects (Volume I-C)\n')
A(f"- The report lists **{N(dp['enrolled_projects'])} DPWH projects, {P(dp['enrolled_total'])}**. DPWH's total is **₱649,056,577,000**, the figure in the General Summary.")
A(f"- {N(sum(1 for r in D if r['after'] > 0 and not r['new_in_report']))} existing project lines were matched to a report project, by region, office and title "
  "(exact title first, then a close spelling; every close match was re-checked for place names and numbers).")
A(f"- {N(sum(1 for r in D if r['new_in_report']))} report projects had no match and were added as new lines (\"Bicam report only\"), {P(sum(r['after'] for r in D if r['new_in_report']))}.")
A(f"- {N(sum(1 for r in D if r['house'] > 0 and r['after'] == 0))} House projects are 0 in the report (House {P(sum(r['house'] for r in D if r['house'] > 0 and r['after'] == 0))}). "
  f"In all {N(sum(1 for r in D if r['after'] == 0))} DPWH items are 0: those {N(sum(1 for r in D if r['after'] == 0 and r['house'] > 0))} House projects, "
  f"{N(sum(1 for r in D if r['after'] == 0 and not r['house'] and r['senate']))} Senate-only and {N(sum(1 for r in D if r['after'] == 0 and not r['house'] and not r['senate']))} NEP-only projects "
  "(already 0 in the House bill). None has a match in the report that survives the re-check; where a close match was rejected (different place or number), the report's project was added as new instead.")
A(f"- At House amount: {N(sum(r['after'] == r['house'] and r['house'] > 0 for r in D))}; raised: {N(sum(r['after'] > r['house'] for r in D))}; cut but funded: {N(sum(0 < r['after'] < r['house'] for r in D))}.")
A('- DPWH program lines that only summarize projects (Operations, "PROJECTS", "In the NEP only") are 0, because the project tree carries them; counting both would add ₱585,261K twice.\n')

# ---- annexes ----
an = json.load(open(W + 'annex/summary.json'))
A('## Annexes\n')
for key, t, nm in (('fmr', 'FMR project', 'Farm-to-market roads (DA, 16 regional lines)'), ('hfep', 'HFEP facility', 'Health Facilities Enhancement Program (DOH)'),
                   ('nia', 'NIA project', 'National Irrigation Administration (7 lines)')):
    R = [r for r in rows if r['type'] == t]
    A(f"**{nm}.** {N(len(R))} projects in the data after the update. "
      f"Matched to the report: {N(sum(r['after'] > 0 and not r['new_in_report'] for r in R))}; new from the report: {N(sum(r['new_in_report'] == 'yes' for r in R))} "
      f"({P(sum(r['after'] for r in R if r['new_in_report']))}); House projects not in the report: {N(sum(r['house'] > 0 and r['after'] == 0 for r in R))} "
      f"(House {P(sum(r['house'] for r in R if r['house'] > 0 and r['after'] == 0))}). Projects total: House {P(sum(r['house'] for r in R))} → report {P(sum(r['after'] for r in R))}.\n")
A('Each annex line now equals the sum of its projects, and that sum equals the line in the report: all 16 FMR regional lines, the HFEP line '
  '(Central Office, ₱10.02B in the House) and all 7 NIA lines.\n')
A(f"NIA: the report files projects under six sub-programs (National, Communal, Other, Pump, Special, Extension) plus the Operating Subsidy. "
  f"{N(len(cfg['moves']))} projects were moved to the sub-program line the report (or, for House projects, the House bill) puts them under, "
  "and one project that changed sub-program and amount (Bracbac SPIP, House ₱5M Pump → report ₱15M Communal) is 0 in its old place and new in its new one.\n")

# ---- corrections ----
A('## Corrections after a re-check\n')
A(f"After the first pass, a check of every House line the report seemed to drop found matches the first pass had missed or got wrong. "
  f"{N(fix1['entries'] + fix2['entries'])} more entries fixed them; **no department total changed**.\n")
A('- **House lines the report renamed** (22): the 8 new national irrigation projects of NIA (Lower Apayao, Bustos Dam, Paoay Lake, Cabiao, Abuan, East Apayao-Abulug, '
  'Alimit, Ilaguen: the same amounts as the House), DA\'s "Agri-Transport and Support Infrastructure Project" (12 lines; the report says "Agri-Transport Support and '
  'Infrastructure Project"), and DOTr\'s "Active Transport Bike Share System and Safe Pathways Program" (2 lines; "Active Transport Program" in the report, at the Senate\'s amounts). '
  'The first pass had set them to 0 and added the same lines again as new; now the House lines carry the report\'s amounts and the 21 copies are cleared.')
A('- **Senate lines paired by a loose title match** (DOTr): the Senate\'s print labels several airports "Borongan Airport"; New Siargao, Camiguin, Mati and Daet airports '
  '(₱100M, ₱100M, ₱300M, ₱100M) are now lines of their own, and Borongan keeps only its ₱100M. The LTFRB Regional Office II building in Tuguegarao (₱40M) had been put on '
  '"Navotas Feeder Route", and "Active Transport Program" on "Service Contracting Program"; both fixed.')
A('- **Sorsogon State University**: the report\'s ₱60M is for the Male and Female Dormitories (the Senate\'s line), not the House\'s Integrated Academic Building; the encoder had it right, and so does the page now.\n')

# ---- caveats ----
A('## Caveats\n')
A('- **Matching is by text.** House lines with no exact match were checked one by one (5 are really gone from the report: DA\'s ₱20B Animal Industry Development and Competitiveness Program (2 lines), DepEd\'s ₱31.2B central New School Personnel Positions (in the regions now, as the Senate had it), a Romblon senior high school extension (₱1.7M) and Sorsogon State University\'s academic building (₱60M)). Exact matches (same office and title) cover most projects; the rest are close spellings, all re-checked. A close match the re-check rejected became "0 here, new there", which keeps every total right but shows as a drop plus an addition. Reasons per item: `how_matched` in the CSV.')
A('- **Senate-only lines.** Where the report funds something the Senate added but files it somewhere other than the Senate\'s line, the Senate line is 0 and the report\'s line is new.')
A('- **DepEd school lists.** Schools are matched by name within each division (two House spellings fixed by hand). The report\'s School Building Program masterlist (Volume I-B, pp. 994–1177) and SBDP lists are not in the House print, so they aren\'t itemized here; their lines carry the amount.')
A('- **Unprogrammed appropriations** are the same as the House bill (₱111,984,494,000).')
A('- **The page copy** ("Report out" notice, "Bicam report only" chips, the landing page\'s stage notice, the API notice) changes when the pull request is merged; until then the numbers are already the report\'s but the notices still say the report isn\'t out.')
A('- **Ratification.** The volumes leave the R.A. number blank, so the budget-stage timeline still shows ratification as the current step.')
A('- **GAA pages** are stored per new item (`gp`: volume and page) but not linked yet: the enrolled PDFs aren\'t hosted on R2.\n')
A('## Files\n')
A('- `bicam-report-changes-all-items.csv`: all 71,395 items: before (public and with drafts), after, NEP, House, Senate, change, whether it overrode a decision, whether it\'s new, how it was matched.')
A('- `bicam-report-changes-changed-items.csv`: only the items whose public amount changed, largest first.')
A('- Working files: `/data/bicam-report-2027/work/` (parsed report, maps, the SQL that was run in `d1/`).')
open(OUT + 'bicam-report-changes.md', 'w').write('\n'.join(L) + '\n')
print('rows', len(rows), 'changed vs public', len(changed_only), 'overridden', len(ov_rows), 'new', len(new), 'zeroed', len(z))
print('totals before public', tb, 'editor', te, 'after', ta, 'api before sum', sum(api_before.values()))
