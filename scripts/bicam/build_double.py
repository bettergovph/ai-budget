"""build_double.py: double appropriations in DPWH, followed into the bicam (/bicam/2027/double-appropriations).

Writes data/bicam/2027/double-appropriations.json and .csv: the Senate page's pairs (data/senate/2027/compare/
double-appropriations.json, 116: the Center for National Budget's 50 and the 66 we found) with each line's amount in the
bicameral conference committee report, plus the pairs that became double in the bicam (scripts/bicam/double-2027.json,
found by find_double.py and checked by hand), numbered after them.

Every line that carries budget in the bicam is looked up in the report itself (gaa-vol-1c.pdf, as pdftotext -layout): its
amount on its page (or the page before or after: the report-only rows' pages can be one too high), the printed line that
best matches its wording and coordinates. That gives the report's own wording and the PDF page the site links. The build
stops if a line can't be found or two lines claim the same printed line.

  origin  the first stage where two of the pair's lines both carry budget: nep, house, senate or bicam
  status  where it ends in the bicam:
            still           double in the Senate version and still double in the bicam
            redoubled       the Senate had fixed it (or the House had), the bicam funds two lines again
            bicam_new       first double in the bicam
            named_apart     funded twice, but worded as different works (set by hand: double-2027.json `named_apart`, or
                            the Senate page's own, when the bicam keeps both lines)
            bicam_cut_one   double in the Senate version, the bicam funds one line
            bicam_merged    double in the Senate version, the bicam funds one line, at more than the Senate gave it
            bicam_cut_all   double in the Senate version, the bicam funds none
            (otherwise the Senate page's status: senate_cut_one, senate_merged, senate_cut_all, house_merged, house_dropped)

Usage: build_double.py --out data/bicam/2027 --senate data/senate/2027 [--report-pdf <gaa-vol-1c.pdf> | --report-text <txt>]
The report PDF defaults to $BICAM_REPORT_PDF, else /data/bicam-report-2027/src/gaa-vol-1c.pdf, else the site's copy
(https://budget-assets.bettergov.ph/bicam/2027/pdf/gaa2027-vol-ic.pdf, downloaded to /tmp). Needs pdftotext (poppler).
"""
import argparse
import csv
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request
from datetime import datetime, timezone

import pyarrow.parquet as pq

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from find_double import COMMON, DESCRIPTORS, coords, dist, norm  # noqa: E402

BICAM_DOC = 'gaa2027-vol-ic'
REPORT_URL = f'https://budget-assets.bettergov.ph/bicam/2027/pdf/{BICAM_DOC}.pdf'
STAGES = ('nep', 'house', 'senate', 'bicam')
DOUBLE = ('still', 'redoubled', 'bicam_new')
AMT = re.compile(r'\s{2,}(\d{1,3}(?:,\d{3})+)\s*$')
HEADER = re.compile(r'PROGRAMS/PROJECTS\s+(\d+)\s*$')
GENERIC = COMMON | DESCRIPTORS | {'municipality', 'sitio', 'purok', 'phase', 'various', 'proposed', 'new', 'ground', 'floor', 'two', 'storey'}


def words(t):
    """A wording's comparable words: normalized words of three letters or more, and numbers."""
    return {w for w in norm(t).split() if len(w) >= 3 or w.isdigit()}


def ensure(ok, msg):
    if not ok:
        raise SystemExit(f'build_double: {msg}')


def pos(v):
    return v is not None and v > 0


def report_pages(a):
    if a.report_text:
        return open(a.report_text).read().split('\f')
    pdf = a.report_pdf or os.environ.get('BICAM_REPORT_PDF') or '/data/bicam-report-2027/src/gaa-vol-1c.pdf'
    if not os.path.exists(pdf):
        pdf = os.path.join(tempfile.gettempdir(), f'{BICAM_DOC}.pdf')
        if not os.path.exists(pdf):
            print(f'build_double: downloading {REPORT_URL}')
            urllib.request.urlretrieve(REPORT_URL, pdf)
    out = subprocess.run(['pdftotext', '-layout', pdf, '-'], check=True, capture_output=True, text=True).stdout
    return out.split('\f')


def entries(text):
    """The page's printed lines: a line ending in an amount, and the lines under it up to a blank line. A few print the
    amount alone, on the line above the wording or below it (p. 841). Office headings print their totals the same way;
    they never match a project's wording."""
    out, cur, loose = [], None, []
    for i, line in enumerate(text.splitlines()):
        m = AMT.search(line)
        left = line[:m.start()].strip() if m else ''
        if not line.strip():
            cur, loose = None, []
        elif m:
            cur = {'php': int(m.group(1).replace(',', '')), 'parts': [left] if left else loose, 'i': i}
            out.append(cur)
            loose = []
        elif cur is not None:
            cur['parts'].append(line.strip())
        else:
            loose.append(line.strip())
    for e in out:
        t = ''
        for part in e['parts']:
            t = t + part if t.endswith('-') else (t + ' ' + part if t else part)
        e['text'] = re.sub(r'\s+', ' ', t).strip()
    return out


def printed_page_number(text):
    """The page number the report prints in its header (PDF page minus the front matter), when it has one."""
    for line in text.splitlines()[:4]:
        m = HEADER.search(line)
        if m:
            return int(m.group(1))
    return None


class Report:
    def __init__(self, pages):
        self.pages = pages
        self.cache = {}
        self.used = {}
        self.scores = []

    def on(self, pg):
        if pg not in self.cache:
            self.cache[pg] = entries(self.pages[pg - 1]) if 1 <= pg <= len(self.pages) else []
        return self.cache[pg]

    def find(self, line_id, page, php, titles):
        """The printed line for a project: its amount on its page (or one off), whose wording carries at least three in four of
        the project's distinctive words (place names, numbers: not "construction", "multi-purpose", "building"), or whose
        coordinates are within 2 m of the project's. The best match wins; a printed line goes to one project only."""
        want = set().union(*(words(t) for t in titles))
        key = {w for w in want if w not in GENERIC} or want
        pts = [c for t in titles for c in coords(t)]
        best = None
        for pg in (page, page - 1, page + 1):
            for e in self.on(pg):
                if e['php'] != php or (self.used.get((pg, e['i'])) or line_id) != line_id:
                    continue
                score = len(key & words(e['text'])) / len(key)
                near = [dist(c, d) for c in pts for d in coords(e['text'])]
                if near and min(near) <= 2:
                    score += 1
                if score >= 0.75 and (best is None or score > best[0] + 1e-9):
                    best = (score, pg, e)
        if best is None:
            seen = [(pg, e['text'][:100]) for pg in (page, page - 1, page + 1) for e in self.on(pg) if e['php'] == php]
            ensure(False, f'{line_id}: ₱{php:,} not found on report page {page} (or the page before or after) with its wording '
                          f'{sorted(key)}; printed lines of that amount: {seen}')
        self.used[(best[1], best[2]['i'])] = line_id
        self.scores.append((best[0], line_id, best[2]['text'][:100]))
        return best[1], best[2]['text']


def reworded(printed, title):
    """The report words the line differently from the latest version before it (spelling, coordinates and the province aside)."""
    return bool(printed) and norm(printed) != norm(title)


def page_offset(pages):
    """How much lower the report numbers its pages than the PDF: the same on every page that prints a number (6)."""
    seen = {i + 1 - n for i, t in enumerate(pages) if (n := printed_page_number(t))}
    ensure(len(seen) == 1, f'the report numbers its pages inconsistently: PDF page minus printed page is {sorted(seen)}')
    return seen.pop()


def gap(texts):
    """The largest distance between the lines' printed coordinates, in metres; none past 50 km, a misprint (pair 123: the
    report prints longitude 120.04 for 124.04)."""
    pts = [c for c in (next(iter(coords(t)), None) for t in texts) if c]
    m = round(max(dist(a, b) for i, a in enumerate(pts) for b in pts[i + 1:])) if len(pts) >= 2 else None
    return m if m is not None and m <= 50_000 else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='data/bicam/2027')
    ap.add_argument('--senate', default='data/senate/2027')
    ap.add_argument('--report-pdf')
    ap.add_argument('--report-text')
    a = ap.parse_args()

    senate = json.load(open(f'{a.senate}/compare/double-appropriations.json'))
    cfg = json.load(open(os.path.join(here, 'double-2027.json')))
    rows = {r['id'].split(':', 1)[1]: r for r in pq.read_table(f'{a.out}/programs/dpwh/projects.parquet').to_pylist()}
    rep = Report(report_pages(a))
    checks = []

    def bicam_fields(line_id, row_id, php=None):
        """A line's bicam amount, page and printed wording, from its bicam row (or a merged row's amount in the config)."""
        r = rows.get(row_id) if row_id else None
        ensure(row_id is None or r is not None, f'{line_id}: no bicam row {row_id}')
        amount = php if php is not None else (r['bicam_php'] if r else 0)
        if r is not None and r['move'] == 'nep_only' and amount is None:
            return {'bicam_id': row_id, 'bicam_php': None, 'bicam_page': None, 'bicam_title': None, 'bicam_move': r['move']}
        out = {'bicam_id': row_id, 'bicam_php': amount or 0, 'bicam_page': None, 'bicam_title': None, 'bicam_move': r['move'] if r else None}
        if pos(amount):
            ensure(r['bicam_page'], f'{line_id}: bicam row {row_id} has budget but no report page')
            titles = [t for t in (r['report_title'], r['title'], r['hb_title']) if t]
            pg, text = rep.find(line_id + '@' + row_id, r['bicam_page'], amount, titles)
            out['bicam_page'] = pg
            out['bicam_title'] = text
        return out

    pairs = []
    # The Senate page's pairs, each line followed into the bicam.
    for sp in senate['pairs']:
        merged = cfg['merged'].get(str(sp['n']))
        lines = []
        for i, l in enumerate(sp['lines']):
            if merged:
                ensure(l['merged_row'], f"pair {sp['n']}: config lists merged lines, the Senate page doesn't")
                b = bicam_fields(f"{sp['n']}.{i}", merged[i]['row'], merged[i]['php'])
                if merged[i].get('nep_from_row'):
                    r = rows[merged[i]['row']]
                    b.update(nep_php=r['nep_php'], nep_page=r['nep_page'])
            else:
                ensure(not l['merged_row'], f"pair {sp['n']}: merged on the Senate page, missing from double-2027.json `merged`")
                b = bicam_fields(f"{sp['n']}.{i}", l['id'].replace('senate-r3-', 'senate-r2-'))
            lines.append({**l, **b, 'bicam_reworded': reworded(b['bicam_title'], l['senate_title'] or l['title'])})
        pairs.append({**{k: v for k, v in sp.items() if k not in ('lines', 'status', 'origin', 'stages', 'smaller_php', 'coords_m', 'coords_from_senate', 'pair_lines')},
                      'note': cfg.get('notes', {}).get(str(sp['n']), sp.get('note')), 'senate_result': sp['status'], 'senate_origin': sp['origin'], 'lines': lines})
    ensure(len(pairs) == 116, f'{len(pairs)} Senate pairs, expected 116')

    # The pairs that became double in the bicam.
    on_senate = {l['id'].replace('senate-r3-', 'senate-r2-') for p in senate['pairs'] for l in p['lines']}
    for k, cp in enumerate(cfg['pairs']):
        n = 117 + k
        lines = []
        for rid in cp['lines']:
            ensure(rid not in on_senate, f'pair {n}: {rid} is already in a pair on the Senate page')
            r = rows.get(rid)
            ensure(r is not None, f'pair {n}: no bicam row {rid}')
            b = bicam_fields(f'{n}.{rid}', rid)
            # A Senate insertion has only the Senate's wording (in capitals): the line reads as the report prints it, with
            # the Senate's wording under it.
            inserted = r['senate_status'] == 'added'
            lines.append({
                'id': rid, 'record': True, 'title': b['bicam_title'] if inserted else (r['hb_title'] or r['title']),
                'senate_title': r['title'] if inserted else None, 'office': r['office'],
                'nep_php': r['nep_php'], 'nep_page': r['nep_page'], 'house_php': r['house_php'], 'house_page': r['house_page'],
                'senate_php': r['senate_php'], 'senate_page': r['senate_page'], 'senate_status': r['senate_status'] or 'not_in',
                'listed': r['senate_page'] is not None, 'merged_row': False, **b,
            })
            lines[-1]['bicam_reworded'] = reworded(lines[-1]['bicam_title'], lines[-1]['title'])
        pairs.append({'n': n, 'source': 'bettergov', 'match': cp['match'], 'poster_page': None, 'name': cp['name'], 'note': cp['note'],
                      'senate_result': None, 'senate_origin': None, 'lines': lines})

    named = cfg.get('named_apart', {})
    for p in pairs:
        lines = p['lines']
        stage = {}
        for s in STAGES:
            on = [l for l in lines if pos(l[f'{s}_php'])]
            stage[s] = {'n': len(on), 'php': sum(l[f'{s}_php'] for l in on)}
        origin = next((s for s in STAGES if stage[s]['n'] >= 2), None)
        ensure(origin, f"pair {p['n']} ({p['name']}) is never double: {stage}")
        sn, bn = stage['senate']['n'], stage['bicam']['n']
        apart = named.get(str(p['n'])) or (p['senate_result'] == 'named_apart' and 'named apart on the Senate page')
        if bn >= 2:
            status = 'named_apart' if apart else 'still' if sn >= 2 else 'bicam_new' if origin == 'bicam' else 'redoubled'
        elif sn >= 2 and bn == 1:
            # As the Senate page reads a Senate merge: the line left carries more than the Senate gave it.
            left = next(l for l in lines if pos(l['bicam_php']))
            status = 'bicam_merged' if left['bicam_php'] > (left['senate_php'] or 0) else 'bicam_cut_one'
        elif sn >= 2:
            status = 'bicam_cut_all'
        else:
            status = p['senate_result']
        ensure(status, f"pair {p['n']}: no status")
        ensure(not named.get(str(p['n'])) or bn >= 2, f"pair {p['n']}: named_apart in double-2027.json but not funded twice in the bicam")
        if named.get(str(p['n'])):
            p['note'] = ' '.join(x for x in (p['note'], named[str(p['n'])]) if x)
        if p['source'] == 'bettergov' and p['n'] > 116:
            ensure(origin == 'bicam', f"pair {p['n']}: listed as new in the bicam but double at {origin}")
        texts = [l['bicam_title'] or l['senate_title'] or l['title'] for l in lines if pos(l['bicam_php'])]
        p.update({
            'origin': origin, 'status': status, 'stages': stage,
            'smaller_php': min(l['bicam_php'] for l in lines if pos(l['bicam_php'])) if status in DOUBLE + ('named_apart',) else 0,
            'coords_m': gap(texts),
        })

    offset = page_offset(rep.pages)
    checks.append(f'The report numbers its DPWH pages {offset} lower than the PDF on every page that prints a number; the links open the PDF page.')
    by_status = {}
    for p in pairs:
        by_status[p['status']] = by_status.get(p['status'], 0) + 1
    dbl = [p for p in pairs if p['status'] in DOUBLE]
    by_origin = {o: {'n': sum(1 for p in pairs if p['origin'] == o), 'still': sum(1 for p in dbl if p['origin'] == o),
                     **{src: sum(1 for p in pairs if p['origin'] == o and p['source'] == src) for src in ('cnb', 'bettergov')}} for o in STAGES}
    by_source = {src: {'n': sum(1 for p in pairs if p['source'] == src), 'still': sum(1 for p in dbl if p['source'] == src)} for src in ('cnb', 'bettergov')}
    senate_still = [p for p in pairs if p['senate_result'] == 'still']
    checks.append(f'{len(pairs)} pairs: the Senate page\'s {len(senate["pairs"])} and {len(pairs) - len(senate["pairs"])} that became double in the bicam, every one funded twice at some stage.')
    checks.append(f'Every line with budget in the bicam ({sum(1 for p in pairs for l in p["lines"] if pos(l["bicam_php"]))}) is found in the committee report: '
                  'its amount on its page and the printed line that matches its wording.')
    checks.append(f'Of the {len(senate_still)} pairs still double in the Senate version, {sum(1 for p in senate_still if p["status"] == "still")} are still double in the bicam.')

    data = {
        'version': 'bicam', 'built': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'senate_version': senate['version'], 'source': senate['source'],
        'docs': {**senate['docs'], 'bicam': {'key': BICAM_DOC, 'offset': offset}},
        'summary': {
            'pairs': len(pairs), 'by_status': by_status, 'by_origin': by_origin, 'by_source': by_source,
            'still': {'n': len(dbl), 'php': sum(p['stages']['bicam']['php'] for p in dbl), 'smaller_php': sum(p['smaller_php'] for p in dbl)},
            'senate_still': {'n': len(senate_still), 'php': sum(p['stages']['senate']['php'] for p in senate_still)},
        },
        'pairs': pairs, 'checks': checks,
    }
    json.dump(data, open(f'{a.out}/double-appropriations.json', 'w'), ensure_ascii=False, indent=1)
    sk = senate['version']
    with open(f'{a.out}/double-appropriations.csv', 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f)
        w.writerow(['pair', 'source', 'match', 'cnb_page', 'pair_name', 'started_in', 'senate_result', 'bicam_result', 'line_id', 'office', 'title', 'senate_title', 'bicam_title',
                    'nep_php', 'nep_pdf_page', 'house_php', 'house_pdf_page', f'senate_{sk}_php', f'senate_{sk}_status', f'senate_{sk}_annex_a5_page',
                    'bicam_php', 'bicam_printed_page', 'bicam_pdf_page'])
        for p in pairs:
            for l in p['lines']:
                bp = l['bicam_page']
                w.writerow([p['n'], p['source'], '; '.join(p['match'] or []), p['poster_page'] or '', p['name'], p['origin'], p['senate_result'] or '', p['status'],
                            l['id'], l['office'], l['title'], l['senate_title'] or '', l['bicam_title'] or '',
                            l['nep_php'] or '', l['nep_page'] or '', l['house_php'] or '', l['house_page'] or '',
                            '' if l['senate_php'] is None else l['senate_php'], l['senate_status'], l['senate_page'] or '',
                            '' if l['bicam_php'] is None else l['bicam_php'], (bp - offset) if bp else '', bp or ''])
    print(f"bicam double appropriations: {by_status}; origin { {o: v['n'] for o, v in by_origin.items()} }; double in the bicam {data['summary']['still']}")


if __name__ == '__main__':
    main()
