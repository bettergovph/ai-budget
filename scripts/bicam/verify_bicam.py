#!/usr/bin/env python3
"""Quality checks on the built bicam data, read again from the bicameral conference committee report's PDFs.

Jason, 2026-12-24: "For the Bicam, we are missing our quality checks, sample and total checks like what we used to do
before. Let's introduce those so we can verify our numbers". Like the Senate data page's checks and the House bill's
spot checks, and written apart from the build: it reads the PDFs' text itself (pdftotext -layout) and the built files,
never the build's configs or its own sums.

1. Sources: each PDF read is the one the site publishes (SHA-256 pinned in src/lib/bicam-section.ts).
2. General Summary (general-summary.pdf, in thousand pesos), every row read from the page:
   - its own arithmetic: House bill + increases + decreases = bicam, increases + decreases = net change; each department
     = its agencies, each group (A. University of the Philippines System) = its members; Departments, Special Purpose
     Funds, Programmed, Unprogrammed and Total = their rows;
   - ours against it: every department's and every agency's bicam and House bill amounts, added up from the lines and
     projects in d/<dept>.json; the programmed total = the NEP's ceiling.
3. Project lists against the totals the report prints: DPWH's OPERATIONS (Volume I-C) and each of its programs,
   adding up each project where the report prints it (by page); farm-to-market roads (Volume I-B's list total); HFEP
   (its GRAND TOTAL); NIA (each sub-program's printed total). Also shown, not failed: the DPWH page's "By program line"
   grouping (the Senate list's, foreign-assisted projects under their program) beside the report's printed programs.
4. Page links, all of them: every line and project with a bicam amount and a report page has that amount printed on
   that page (a project the report prints as several lines: each line on its page).
5. Samples, seeded so anyone gets the same draw (--seed): N random lines and projects, the amount AND the name on the
   linked page; N random project lines printed in Volume I-C and the farm-to-market road and NIA lists, each found in
   our data at that amount, on that page, with that name. Headings that print a total (programs, activities, regions,
   offices) are left out of that draw by their wording, and so is Volume I-C p. 402, printed twice over itself.
6. The files agree: overview.json, the department files, the four project lists (parquet and summary), districts.json,
   leaderboard.json, report.json and double-appropriations.json add up to the same totals.

Writes <out>/checks.json and checks.csv (every check), page-misses.csv and sample-misses.csv (to check by hand).
Exits 1 when a total or consistency check fails; page and sample misses are listed, not fatal.

  python3 scripts/bicam/verify_bicam.py --out data/bicam/2027 [--src /data/bicam-report-2027/src] [--seed 2027] [--sample 1000]
Run by scripts/bicam/run.sh as its last step. Needs pdftotext (poppler) and pyarrow.
"""
from __future__ import annotations

import argparse
import collections
import csv
import datetime
import glob
import hashlib
import json
import os
import random
import re
import subprocess
import sys
import unicodedata
import urllib.request

import pyarrow.parquet as pq

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
R2 = 'https://budget-assets.bettergov.ph/bicam/2027/pdf/'
DOCS = {'gaa2027-general-summary': 'general-summary.pdf', 'gaa2027-vol-ia': 'gaa-vol-1a.pdf',
        'gaa2027-vol-ib': 'gaa-vol-1b.pdf', 'gaa2027-vol-ic': 'gaa-vol-1c.pdf'}
STOP = set('construction concreting improvement rehabilitation repair establishment provision the and with for from '
           'along including barangay brgy sitio purok phase road roads project projects system building buildings '
           'multi purpose facility facilities municipality province city national region office central district '
           'engineering various other program programs activities'.split())


def fold(s: str | None) -> str:
    """Lower case without accents: Dasmariñas and the PDF's n + combining tilde both read dasmarinas."""
    return ''.join(c for c in unicodedata.normalize('NFKD', s or '') if not unicodedata.combining(c)).lower()


def norm(s: str | None) -> str:
    return re.sub(r'[^a-z0-9]', '', fold(s))


def words(s: str | None) -> list[str]:
    return list(dict.fromkeys(w for w in re.findall(r'[a-z]{4,}', fold(s)) if w not in STOP))[:8]


def peso(v: int) -> str:
    return f'{v:,}'


def has_amount(text: str, v: int) -> bool:
    return re.search(r'(?<![\d,])' + re.escape(peso(v)) + r'(?![\d,])', text) is not None


# ---------------------------------------------------------------------------------------------------------- inputs

def pdf_path(src: str | None, key: str) -> str:
    name = DOCS[key]
    for d in [src, os.environ.get('BICAM_REPORT_SRC'), '/data/bicam-report-2027/src']:
        if d and os.path.exists(os.path.join(d, name)):
            return os.path.join(d, name)
    os.makedirs('/tmp/bicam-verify', exist_ok=True)
    path = f'/tmp/bicam-verify/{name}'
    if not os.path.exists(path):
        print(f'downloading {R2}{key}.pdf', file=sys.stderr)
        urllib.request.urlretrieve(f'{R2}{key}.pdf', path)
    return path


def pdf_pages(path: str) -> list[str]:
    """The PDF's pages as text (1-based: pages[p - 1]), cached beside it in /tmp."""
    os.makedirs('/tmp/bicam-verify', exist_ok=True)
    sha = sha256(path)
    cache = f'/tmp/bicam-verify/{sha[:16]}.txt'
    if not os.path.exists(cache):
        subprocess.run(['pdftotext', '-layout', path, cache], check=True)
    pages = open(cache, encoding='utf-8').read().split('\f')
    return pages[:-1] if pages and not pages[-1].strip() else pages


_sha: dict[str, str] = {}


def sha256(path: str) -> str:
    if path not in _sha:
        h = hashlib.sha256()
        with open(path, 'rb') as f:
            for chunk in iter(lambda: f.read(1 << 20), b''):
                h.update(chunk)
        _sha[path] = h.hexdigest()
    return _sha[path]


def pinned_sha() -> dict[str, str]:
    """SHA-256 per document as the site publishes it (BICAM_DOCS in src/lib/bicam-section.ts)."""
    ts = open(os.path.join(ROOT, 'src/lib/bicam-section.ts'), encoding='utf-8').read()
    block = ts[ts.index('export const BICAM_DOCS'):]
    block = block[:block.index('];')]
    return dict(re.findall(r"key: '([^']+)'[^}]*?sha256: '([0-9a-f]{64})'", block, re.S))


def walk(nodes: list[dict], path: tuple = ()):
    """(heading labels, item, its line) for every line (line None) and every project in a line's project list."""
    for n in nodes:
        here = path + (n['l'],)
        for x in n.get('x') or []:
            yield here, x, None
            for p in x.get('pj') or []:
                yield here, p, x
        yield from walk(n.get('c') or [], here)


# ---------------------------------------------------------------------------------------------------------- checks

class Checks:
    def __init__(self):
        self.groups: list[dict] = []

    def group(self, key: str, title: str, about: str) -> list[dict]:
        g = {'key': key, 'title': title, 'about': about, 'rows': []}
        self.groups.append(g)
        return g['rows']

    @staticmethod
    def row(rows: list[dict], check: str, ours, printed, source: str, note: str = '', blocking: bool = True):
        ok = ours == printed
        r = {'check': check, 'ours': ours, 'printed': printed, 'ok': ok, 'source': source}
        if isinstance(ours, int) and isinstance(printed, int):
            r['difference'] = ours - printed
        if note:
            r['note'] = note
        if not blocking:
            r['blocking'] = False
        rows.append(r)
        return ok


NUM = r'(?:\(?[\d,]+\)?|-)'
GS_ROW = re.compile(rf'^(?P<label>.*?)\s+(?P<h>{NUM})\s+(?P<i>{NUM})\s+(?P<d>{NUM})\s+(?P<n>{NUM})\s+(?P<b>{NUM})\s*$')
GS_SKIP = re.compile(r'AMENDMENTS TO FIGURES|Appropriations Bill|Department/Agency|Corporation/Fund|\(H\.B\. No\.|'
                     r'\(BICAM Report\)|In Thousand Pesos|Increases|^\s*\d+\s*$')


def gs_value(t: str) -> int:
    if t == '-':
        return 0
    neg = t.startswith('(')
    v = int(t.strip('()').replace(',', '')) * 1000
    return -v if neg else v


def roman(n: int) -> str:
    out = ''
    for v, sym in ((40, 'XL'), (10, 'X'), (9, 'IX'), (5, 'V'), (4, 'IV'), (1, 'I')):
        while n >= v:
            out, n = out + sym, n - v
    return out


def read_general_summary(pages: list[str]) -> list[dict]:
    """Every row of the General Summary's table, in order: label (its lines joined), code and the five columns.
    A department is the next Roman numeral in order (I, II, … XLIII), so an agency lettered I, V, X or L isn't one."""
    rows, pending = [], []
    started = False
    want = 1
    for page in pages:
        for line in page.splitlines():
            if 'PROGRAMMED APPROPRIATIONS' in line:
                started = True
            if not started:
                continue
            if not line.strip():
                pending = []
                continue
            if GS_SKIP.search(line):
                continue
            m = GS_ROW.match(line)
            if not m:
                pending.append(line.strip())
                continue
            label = re.sub(r'\s+', ' ', ' '.join(pending + [m.group('label').strip()])).strip()
            pending = []
            r = {'label': label, **{k: gs_value(m.group(k)) for k in 'hidnb'}}
            if (c := re.match(r'^([IVXL]+)\.\s+(.*)$', label)) and c.group(1) == roman(want):
                r.update(kind='dept', code=c.group(1), name=c.group(2))
                want += 1
            elif (c := re.match(r'^([A-Z]{1,2})\.(\d+)\s+(.*)$', label)):  # A.1, AA.1
                r.update(kind='sub', code=f'{c.group(1)}.{c.group(2)}', name=c.group(3))
            elif (c := re.match(r'^([A-Z]{1,2})\.\s+(.*)$', label)):  # A. … Z., then AA., AB. …
                r.update(kind='agency', code=c.group(1), name=c.group(2))
            else:
                r.update(kind='total', code=None, name=label)
            rows.append(r)
            if label.startswith('TOTAL NEW APPROPRIATIONS') and any(x['label'].startswith('XLIII') for x in rows):
                return rows
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='data/bicam/2027')
    ap.add_argument('--src', default=None, help="the report's PDFs (else /data/bicam-report-2027/src, else R2)")
    ap.add_argument('--seed', type=int, default=2027)
    ap.add_argument('--sample', type=int, default=1000)
    args = ap.parse_args()
    out = args.out
    C = Checks()

    # 1. Sources ------------------------------------------------------------------------------------------------
    pins = pinned_sha()
    paths = {k: pdf_path(args.src, k) for k in DOCS}
    rows = C.group('sources', 'The report’s PDFs', 'Each PDF these checks read is the file the site publishes, byte for byte.')
    for k, p in paths.items():
        C.row(rows, f'{k}.pdf SHA-256', sha256(p), pins.get(k), 'src/lib/bicam-section.ts BICAM_DOCS')
    text = {k: pdf_pages(p) for k, p in paths.items()}

    # Our data: every line and project with its amounts and page
    ov = json.load(open(f'{out}/overview.json'))
    relink = json.load(open(os.path.join(HERE, 'relink-2027.json')))
    parts_of: dict[str, list] = collections.defaultdict(list)  # item -> [(doc, page, amount)] printed lines
    for r in relink['lines']:
        parts_of[r['item']].append((r['gp'][0], r['gp'][1], r['b']))
    printed_as = {r['item']: [tuple(x) for x in r['lines']] for r in relink.get('printed', [])}
    items = []  # dicts: dept, agency, id, name, b, h, gp, line(bool)
    dept_sum: dict[str, dict] = {}
    agency_sum: dict[tuple, dict] = {}
    for d in ov['depts']:
        dd = json.load(open(f'{out}/d/{d["id"]}.json'))
        ds = dept_sum.setdefault(d['id'], {'b': 0, 'h': 0})
        for a in dd['agencies']:
            s = agency_sum.setdefault((d['id'], a['id']), {'b': 0, 'h': 0})
            for path, x, line in walk(a['tree']):
                top = line is None  # a line; a project's amount is inside its line's
                if top:
                    ds['b'] += x.get('b', 0)
                    ds['h'] += x.get('h', 0)
                    s['b'] += x.get('b', 0)
                    s['h'] += x.get('h', 0)
                items.append({'dept': d['id'], 'agency': a['id'], 'id': x['id'], 'name': x.get('t') or path[-1],
                              'b': x.get('b', 0), 'h': x.get('h', 0), 'gp': x.get('gp'), 'top': top,
                              'has_pj': bool(x.get('pj'))})

    # 2. General Summary --------------------------------------------------------------------------------------
    gs = read_general_summary(text['gaa2027-general-summary'])
    rows = C.group('summary-arithmetic', 'The General Summary adds up',
                   'Every row: House bill + increases + decreases = bicam, and increases + decreases = net change. Every '
                   'department = its agencies; Departments, Special Purpose Funds, Programmed and Total = their rows.')
    bad = [r for r in gs if r['h'] + r['i'] + r['d'] != r['b'] or r['i'] + r['d'] != r['n']]
    C.row(rows, f'Row arithmetic, all {len(gs)} rows', len(gs) - len(bad), len(gs), 'General Summary',
          '; '.join(r['label'][:40] for r in bad[:5]))
    depts = [r for r in gs if r['kind'] == 'dept']
    by_roman = {r['code']: r for r in depts}
    # members of each department / group, in order
    members: dict[str, list] = collections.defaultdict(list)
    subs: dict[tuple, list] = collections.defaultdict(list)
    cur = grp = None
    for r in gs:
        if r['kind'] == 'dept':
            cur, grp = r['code'], None
        elif r['kind'] == 'agency' and cur:
            members[cur].append(r)
            grp = r
        elif r['kind'] == 'sub' and cur and grp is not None:
            subs[(cur, grp['code'])].append(r)
        elif r['kind'] == 'total':
            cur = grp = None
    for code, ms in members.items():
        for col, what in (('b', 'bicam'), ('h', 'House bill')):
            if ms:
                C.row(rows, f'{code}. {by_roman[code]["name"][:60]}: agencies add up ({what})', sum(m[col] for m in ms),
                      by_roman[code][col], 'General Summary')
    for (code, g), ss in subs.items():
        gr = next(m for m in members[code] if m['code'] == g)
        C.row(rows, f'{code}. {g}. {gr["name"][:60]}: members add up (bicam)', sum(s['b'] for s in ss), gr['b'], 'General Summary')
    tot = {r['label']: r for r in gs if r['kind'] == 'total'}
    dept_rows = [r for r in depts if r['code'] != 'XLIII']
    romans = [r['code'] for r in depts]
    spf_start = romans.index('XXXVI')
    for col, what in (('b', 'bicam'), ('h', 'House bill')):
        dsum = sum(r[col] for r in depts[:spf_start])
        ssum = sum(r[col] for r in depts[spf_start:] if r['code'] != 'XLIII')
        C.row(rows, f'Departments I–XXXV add up ({what})', dsum, tot['DEPARTMENTS'][col], 'General Summary')
        C.row(rows, f'Special Purpose Funds XXXVI–XLII add up ({what})', ssum, tot['SPECIAL PURPOSE FUNDS'][col], 'General Summary')
        C.row(rows, f'Programmed = departments + special purpose funds ({what})', dsum + ssum,
              tot['TOTAL PROGRAMMED NEW APPROPRIATIONS'][col], 'General Summary')
        C.row(rows, f'Total = programmed + unprogrammed ({what})', dsum + ssum + by_roman['XLIII'][col],
              tot['TOTAL NEW APPROPRIATIONS'][col], 'General Summary')

    rows = C.group('summary-departments', 'Every department equals the General Summary',
                   'Our lines and projects added up per department, against the report’s General Summary (bicam) and its '
                   'House bill column.')
    ours_dept = {d['roman']: d for d in ov['depts']}
    for r in depts:
        d = ours_dept.get(r['code'])
        if not d:
            C.row(rows, f'{r["code"]}. {r["name"][:70]}', None, r['b'], 'General Summary', 'not in our data')
            continue
        s = dept_sum[d['id']]
        C.row(rows, f'{r["code"]}. {d["name"].title()[:70]}: bicam', s['b'], r['b'], 'General Summary')
        C.row(rows, f'{r["code"]}. {d["name"].title()[:70]}: House bill', s['h'], r['h'], 'General Summary, H.B. No. 10858 column')
    progb = sum(s['b'] for k, s in dept_sum.items() if k != 'unprogrammed-appropriations')
    C.row(rows, 'Programmed total (bicam) = the General Summary', progb, tot['TOTAL PROGRAMMED NEW APPROPRIATIONS']['b'], 'General Summary')
    C.row(rows, 'Programmed total (bicam) = the NEP’s ceiling', progb, ov['cap'], 'NEP FY2027')
    C.row(rows, 'Unprogrammed (bicam)', dept_sum['unprogrammed-appropriations']['b'], by_roman['XLIII']['b'], 'General Summary')
    C.row(rows, 'Total new appropriations (bicam)', sum(s['b'] for s in dept_sum.values()), tot['TOTAL NEW APPROPRIATIONS']['b'], 'General Summary')

    rows = C.group('summary-agencies', 'Every agency equals the General Summary',
                   'Our lines added up per agency (and per group of agencies the summary totals, such as a state university '
                   'system), against the General Summary’s bicam and House bill columns. Matched by name, else by letter.')
    unmatched = []
    for r in depts:
        d = ours_dept.get(r['code'])
        if not d:
            continue
        ours_ags = [a for a in d.get('agencies', [])]
        printed = members.get(r['code'], [])
        leaves = []  # printed rows that are one agency each: subs where a group has them, else the agency row
        for m in printed:
            ss = subs.get((r['code'], m['code']))
            leaves.extend(ss if ss else [m])
        if not leaves:  # a fund printed as one line: its one agency
            leaves = [{**r, 'kind': 'agency', 'code': None}]
        left = list(ours_ags)
        pairs = []
        for lv in leaves:
            hit = [a for a in left if norm(a['name']) == norm(lv['name'])]
            if not hit:
                hit = [a for a in left if a['no'] == lv['code'] or (a['no'] is None and len(leaves) == 1)]
            if not hit and lv['code'] and len(lv['code']) == 1:
                hit = [a for a in left if a['no'] is None and lv['code'] == 'A']
            if len(hit) >= 1:
                a = hit[0]
                left.remove(a)
                pairs.append((lv, a))
            else:
                unmatched.append(f'{r["code"]}. {lv["label"][:50]}')
        for a in left:
            s = agency_sum[(d['id'], a['id'])]
            if s['b'] or s['h']:  # a row with nothing in it (a Senate-only name, the Senate's rest) prints nowhere
                unmatched.append(f'{r["code"]}. ours: {a["name"][:50]}')
        for lv, a in pairs:
            s = agency_sum[(d['id'], a['id'])]
            C.row(rows, f'{r["code"]}. {lv["code"] or ""} {lv["name"][:70]}: bicam'.replace('  ', ' '), s['b'], lv['b'], 'General Summary')
            C.row(rows, f'{r["code"]}. {lv["code"] or ""} {lv["name"][:70]}: House bill'.replace('  ', ' '), s['h'], lv['h'], 'General Summary, H.B. No. 10858 column')
    C.row(rows, 'Agencies matched to a General Summary row', len(unmatched), 0, 'General Summary', '; '.join(unmatched[:8]))

    # 3. Project lists against printed totals -----------------------------------------------------------------
    rows = C.group('lists', 'The project lists equal the totals the report prints',
                   'DPWH’s projects (Volume I-C, OPERATIONS and each program, adding up each project where the report '
                   'prints it), the farm-to-market roads and HFEP (Volume I-B’s totals) and NIA (each sub-program).')
    prog = {k: pq.read_table(f'{out}/programs/{k}/projects.parquet').to_pylist() for k in ('dpwh', 'fmr', 'hfep', 'nia')}
    vc = text['gaa2027-vol-ic']
    m = next((re.search(r'^\s*OPERATIONS\s+([\d,]+)\s*$', ln) for p in vc for ln in p.splitlines()
              if re.search(r'^\s*OPERATIONS\s+([\d,]+)\s*$', ln)), None)
    ops = int(m.group(1).replace(',', '')) if m else None
    dpwh_b = sum(r['bicam_php'] or 0 for r in prog['dpwh'])
    C.row(rows, 'DPWH projects: OPERATIONS (Volume I-C)', dpwh_b, ops, 'Volume I-C, “OPERATIONS”')
    # DPWH by program, as printed: section headings, with the page and line they start on
    heads = []
    SECT = [(r'^\s*Asset Preservation Program\s+([\d,]+)\s*$', 'Asset Preservation Program'),
            (r'^\s*Network Development Program\s+([\d,]+)\s*$', 'Network Development Program'),
            (r'^\s*Bridge Program\s+([\d,]+)\s*$', 'Bridge Program'),
            (r'^\s*Flood Management Program\s+([\d,]+)\s*$', 'Flood Management Program'),
            (r'^\s*CONVERGENCE AND SPECIAL SUPPORT PROGRAM\s+([\d,]+)\s*$', 'Convergence and Special Support Program'),
            (r'^\s*LOCALLY-FUNDED PROJECTS\s+([\d,]+)\s*$', 'Locally-funded projects (National Building Program and PPP support)'),
            (r'^\s*FOREIGN-ASSISTED PROJECTS\s+([\d,]+)\s*$', 'Foreign-assisted projects')]
    for pno, page in enumerate(vc, 1):
        for i, ln in enumerate(page.splitlines()):
            for rx, name in SECT:
                mm = re.search(rx, ln)
                if mm and not any(h['name'] == name for h in heads):
                    heads.append({'name': name, 'page': pno, 'line': i, 'amount': int(mm.group(1).replace(',', ''))})
    heads.sort(key=lambda h: (h['page'], h['line']))
    # where each DPWH project is printed: (page, line) of its amount on its page
    dpwh_items = [it for it in items if it['dept'] == 'department-of-public-works-and-highways' and it['b'] and it['gp']
                  and it['gp'][0] == 'gaa2027-vol-ic' and it['top'] and it['id'].startswith('dpwh:')]

    def printed_parts(it):
        if it['id'] in printed_as:
            return [(d, p, v) for d, p, v in printed_as[it['id']]]
        ps = parts_of.get(it['id'], [])
        own = it['b'] - sum(v for _, _, v in ps)
        return ([(it['gp'][0], it['gp'][1], own)] if own > 0 else []) + ps

    def line_of(doc_pages, p, v, name):
        """The line index of the entry printing `v` on page p whose wording is most like `name` (None if not printed)."""
        if not (1 <= p <= len(doc_pages)):
            return None
        lines = doc_pages[p - 1].splitlines()
        cand = [i for i, ln in enumerate(lines) if has_amount(ln, v)]
        if not cand:
            return None
        ws = words(name)

        def score(i):
            blob = ' '.join(lines[max(0, i - 1):i + 4]).lower()
            return sum(w in blob for w in ws)
        return max(cand, key=score)

    sect_sum = collections.Counter()
    xt = collections.Counter()  # (the program line our DPWH page puts it under, the part of Volume I-C it's printed in)
    xn = collections.defaultdict(set)  # the same → the projects
    label_of = {r['id']: r['program'] for r in prog['dpwh']}
    unplaced = 0
    if heads:
        for it in dpwh_items:
            for doc, p, v in printed_parts(it):
                ln = line_of(vc, p, v, it['name'])
                if ln is None:
                    ln = 0
                pos = (p, ln)
                sect = None
                for h in heads:
                    if (h['page'], h['line']) <= pos:
                        sect = h['name']
                if sect is None:
                    unplaced += 1
                    continue
                sect_sum[sect] += v
                xt[(label_of.get(it['id']), sect)] += v
                xn[(label_of.get(it['id']), sect)].add(it['id'])
    for h in heads:
        C.row(rows, f'DPWH: {h["name"]}', sect_sum.get(h['name'], 0), h['amount'],
              f'Volume I-C p. {h["page"]}', 'our projects printed in this part of Volume I-C, added up')
    C.row(rows, 'DPWH: the printed programs add up to OPERATIONS', sum(h['amount'] for h in heads), ops, 'Volume I-C')
    # The DPWH page's "By program line" table groups projects by the Senate list's program line (as the NEP and House
    # columns beside it), not by where the report prints them: foreign-assisted projects sit under their program, and a
    # project keeps the House bill's heading where the report moved it. Shown, not failed.
    LABEL = {'Asset Preservation Program': 'Asset Preservation Program', 'Network Development Program': 'Network Development Program',
             'Bridge Program': 'Bridge Program', 'Flood Management Program': 'Flood Management Program',
             'Convergence and Special Support Program': 'Convergence and Special Support Program',
             'Local Program': 'Locally-funded projects (National Building Program and PPP support)',
             'National Building Program': 'Locally-funded projects (National Building Program and PPP support)'}
    by_label = collections.Counter()
    for r in prog['dpwh']:
        by_label[LABEL.get(r['program'], r['program'] or 'Not recorded')] += r['bicam_php'] or 0
    grows = C.group('dpwh-programs', 'DPWH by program: our page’s grouping and the report’s',
                    'The DPWH page’s “By program line” table groups projects as the Senate’s list does, so the NEP, House and '
                    'Senate columns beside it compare: foreign-assisted projects sit under their program (the report prints '
                    'them as a list of their own), and a project the report prints under another program keeps the House '
                    'bill’s heading. Each difference is broken down project by project, and the parts add up to it to the '
                    'peso. The DPWH total is the same either way. Shown here, not counted as a failed check.')
    FAP = 'Foreign-assisted projects'
    moved = collections.Counter()  # (our heading, where the report prints it) → budget, off the diagonal
    moved_n = collections.defaultdict(set)
    for (lab0, sec), v in xt.items():
        lab = LABEL.get(lab0, lab0 or 'Not recorded')
        if lab != sec:
            moved[(lab, sec)] += v
            moved_n[(lab, sec)] |= xn[(lab0, sec)]

    def explain(rows_: list[dict], name: str):
        """Break the row's difference (ours − printed) into the projects behind it; check the parts add up to it."""
        why = []
        for (lab, sec), v in sorted(moved.items(), key=lambda kv: -kv[1]):
            n = len(moved_n[(lab, sec)])
            what = f'{n:,} project{"s" if n != 1 else ""}'
            if lab == name:
                where = 'among the foreign-assisted projects' if sec == FAP else f'under {sec}'
                why.append({'php': v, 'n': n, 'text': f'{what} the report prints {where}; our page has them under this heading'})
            elif sec == name:
                why.append({'php': -v, 'n': n, 'text': f'{what} the report prints here; our page has them under {lab}'})
        r = rows_[-1]
        r['why'] = why
        r['explained'] = sum(w['php'] for w in why) == r.get('difference')

    for h in heads:
        C.row(grows, f'{h["name"]}: our DPWH page and the report', by_label.get(h['name'], 0), h['amount'],
              f'Volume I-C p. {h["page"]}', blocking=False)
        explain(grows, h['name'])
    for lab, v in by_label.items():
        if lab not in {h['name'] for h in heads}:
            C.row(grows, f'{lab}: our DPWH page and the report', v, 0, 'Volume I-C',
                  'a heading of ours the report doesn’t print as a program', blocking=False)
            explain(grows, lab)
    unexplained = [r['check'] for r in grows if not r['ok'] and not r.get('explained')]
    C.row(rows, 'DPWH: every difference between our page’s programs and the report’s is explained', len(unexplained), 0,
          'Volume I-C', '; '.join(unexplained[:4]))
    vb = text['gaa2027-vol-ib']
    # farm-to-market roads: the list's one total, printed beside its title on its first page
    fmr_total = None
    fp = [r['bicam_page'] for r in prog['fmr'] if r.get('bicam_page')]
    for page in vb[min(fp) - 2:max(fp)]:
        if 'FARM-TO-MARKET ROADS' in page and 'DESIGNATED KEY PRODUCTION AREAS' in page:
            mm = re.search(r'^\s*([\d]{1,3}(?:,\d{3}){2,})\s*$', page, re.M)
            if mm:
                fmr_total = int(mm.group(1).replace(',', ''))
                break
    C.row(rows, 'Farm-to-market roads: the list’s total (Volume I-B)', sum(r['bicam_php'] or 0 for r in prog['fmr']), fmr_total, 'Volume I-B, Annex A-1')
    hfep_total = None
    hp = [r['bicam_page'] for r in prog['hfep'] if r.get('bicam_page')]
    for p in range(min(hp), min(len(vb), max(hp) + 2) + 1):
        mm = re.search(r'^\s*GRAND TOTAL\s+.*?([\d]{1,3}(?:,\d{3})+)\s*$', vb[p - 1], re.M)
        if mm:
            hfep_total = int(mm.group(1).replace(',', ''))
    C.row(rows, 'HFEP: GRAND TOTAL (Volume I-B)', sum(r['bicam_php'] or 0 for r in prog['hfep']), hfep_total, 'Volume I-B, Annex A-3')
    nia_by = collections.Counter()
    for r in prog['nia']:
        nia_by[r['program']] += r['bicam_php'] or 0
    nia_printed = {}
    for page in vb:
        if 'IRRIGATION' not in page.upper():
            continue
        for mm in re.finditer(r'^\s*([A-Z][A-Za-z/ ]+ Sub-Program)\s+([\d,]+)\s*$', page, re.M):
            nia_printed.setdefault(mm.group(1).strip(), int(mm.group(2).replace(',', '')))
    for name, v in nia_printed.items():
        C.row(rows, f'NIA: {name}', nia_by.get(name, 0), v, 'Volume I-B, NIA irrigation program')
    C.row(rows, 'NIA: every project under a printed sub-program', sum(v for k, v in nia_by.items() if k not in nia_printed), 0,
          'Volume I-B')

    # 4. Page links: every amount on its page -----------------------------------------------------------------
    misses = []
    n_links = n_ok = n_next = 0
    no_page = 0
    for it in items:
        if not it['b'] or it['b'] <= 0:
            continue
        if not it['gp']:
            no_page += 1
            continue
        for doc, p, v in printed_parts(it):
            n_links += 1
            pages = text.get(doc)
            if pages and 1 <= p <= len(pages) and has_amount(pages[p - 1], v):
                n_ok += 1
            elif pages and p < len(pages) and has_amount(pages[p], v):
                n_next += 1
                misses.append({**{k: it[k] for k in ('dept', 'id', 'name')}, 'doc': doc, 'page': p, 'amount': v, 'found': 'next page'})
            else:
                misses.append({**{k: it[k] for k in ('dept', 'id', 'name')}, 'doc': doc, 'page': p, 'amount': v, 'found': 'no'})
    rows = C.group('pages', 'Every page link prints its amount',
                   'Each line and project with a bicam amount links its page in the report; that page prints the amount '
                   '(a project the report prints as several lines: each line on its page).')
    C.row(rows, 'Page links whose page prints the amount', n_ok, n_links, 'Volumes I-A, I-B, I-C',
          f'{n_next} on the next page (a row that runs over); the rest in page-misses.csv' if n_links - n_ok else '', blocking=False)

    # 5. Samples --------------------------------------------------------------------------------------------------
    rng = random.Random(args.seed)
    linked = [it for it in items if it['b'] and it['b'] > 0 and it['gp']]
    fwd = rng.sample(linked, min(args.sample, len(linked)))
    f_ok = 0
    s_miss = []
    for it in fwd:
        good = True
        for doc, p, v in printed_parts(it):
            pages = text[doc]
            here = pages[p - 1] if 1 <= p <= len(pages) else ''
            near = fold(' '.join(pages[q - 1] for q in (p - 1, p, p + 1) if 1 <= q <= len(pages)))
            ws = words(it['name'])
            named = not ws or sum(w in near for w in ws) / len(ws) >= 0.6
            if not (has_amount(here, v) and named):
                good = False
                s_miss.append({'sample': 'ours → report', **{k: it[k] for k in ('dept', 'id', 'name')}, 'doc': doc, 'page': p,
                               'amount': v, 'amount_on_page': has_amount(here, v), 'name_on_page': named})
        f_ok += good
    # reverse: printed project lines -> ours
    sys.path.insert(0, HERE)
    from build_double import entries  # the report reader the Double Entries page uses
    by_page_amount = collections.defaultdict(list)
    for it in items:
        if not it['b'] or not it['gp']:
            continue
        for doc, p, v in printed_parts(it):
            by_page_amount[(doc, p, v)].append(it)
    HEAD = re.compile(r'^(?:[a-z]{1,2}|\d{1,3}|[ivxlc]{1,6}|[A-Z])\.\s')
    activities = {norm(seg) for k in prog for r in prog[k] for seg in (r.get('pap') or '').split(' > ')}  # totals, not projects
    pool = []
    dpwh_pages = sorted({p for it in dpwh_items for _, p, _ in printed_parts(it)})
    ranges = [('gaa2027-vol-ic', range(dpwh_pages[0], dpwh_pages[-1] + 1))]
    for k in ('fmr', 'nia'):
        ps = [r['bicam_page'] for r in prog[k] if r.get('bicam_page')]
        ranges.append(('gaa2027-vol-ib', range(min(ps), max(ps) + 1)))
    # Printed project lines only: headings print a total the same way (an organizational outcome, a program, an
    # activity and its description, a region, an office, a table's header), so they are left out by their wording, and
    # so is a heading with no place in it (no comma, no number) that a region or an activity follows. A page printed
    # twice over itself (Volume I-C p. 402) reads as garbled text and is left out too.
    region_head = re.compile(r'^(National Capital Region|Region [IVX]+|MIMAROPA|Cordillera|CAR\b|BARMM|Bangsamoro|NIR\b|Negros Island)')
    total_head = re.compile(r'^(ORGANIZATIONAL OUTCOME|Climate Change Adaptation Works|Improvement of Service Roads in|'
                            r'Rehabilitation and Protection of Watershed|Extension/Expansion of Existing)|NAME OF PROJECTS')
    for doc, rg in ranges:
        for p in rg:
            page = text[doc][p - 1]
            if page.count('AMOUNT (Php)') >= 2:
                continue
            es = entries(page)
            for j, e in enumerate(es):
                t = e['text']
                nxt = es[j + 1]['text'] if j + 1 < len(es) else ''
                if (len(t) < 45 or HEAD.match(t) or re.search(r'(Engineering Office|Regional Office|Central Office|District Office|Region|Sub-Program|PROGRAM)$', t)
                        or re.search(r'\b(?:This|These) (?:involves?|covers?|includes?|refers?|pertains?|structures|projects)\b', t)
                        or norm(t) in activities or total_head.search(t)
                        or (not re.search(r'[\d,]', t) and (region_head.match(nxt) or norm(nxt) in activities))):
                    continue
                pool.append((doc, p, e['php'], t))
    rev = rng.sample(pool, min(args.sample, len(pool)))
    r_ok = 0
    for doc, p, v, t in rev:
        hit = None
        for q in (p, p - 1, p + 1):
            for it in by_page_amount.get((doc, q, v), []):
                ws = words(it['name'])
                tw = fold(t)
                if not ws or sum(w in tw for w in ws) / len(ws) >= 0.5 or sum(w in fold(it['name']) for w in words(t)) / max(1, len(words(t))) >= 0.5:
                    hit = it
                    break
            if hit:
                break
        if hit:
            r_ok += 1
        else:
            s_miss.append({'sample': 'report → ours', 'dept': '', 'id': '', 'name': t[:160], 'doc': doc, 'page': p, 'amount': v,
                           'amount_on_page': None, 'name_on_page': None})
    rows = C.group('samples', 'Random samples, both ways',
                   f'Drawn with seed {args.seed}, so a rerun draws the same. Ours → report: random lines and projects, the '
                   'amount on the linked page and most of the name’s distinctive words on it. Report → ours: random project '
                   'lines printed in Volume I-C and the farm-to-market road and NIA lists, each in our data at that amount '
                   'on that page with the same name.')
    C.row(rows, f'{len(fwd):,} random lines and projects: amount and name on the linked page', f_ok, len(fwd), 'Volumes I-A, I-B, I-C', blocking=False)
    C.row(rows, f'{len(rev):,} random printed project lines: in our data, same amount, page and name', r_ok, len(rev), 'Volumes I-B, I-C', blocking=False)

    # 6. The files agree --------------------------------------------------------------------------------------
    rows = C.group('files', 'The files agree with each other',
                   'The site’s files, each added up again: overview.json, the department files, the four project lists, '
                   'the Districts and Leaderboards files, the report and the Double Entries file.')
    for d in ov['depts']:
        s = dept_sum[d['id']]
        if d['bicam'] != s['b'] or d['house'] != s['h']:
            C.row(rows, f'overview.json {d["id"]}', d['bicam'], s['b'], 'd/' + d['id'] + '.json')
    C.row(rows, 'overview.json: every department = its file', sum(1 for d in ov['depts'] if d['bicam'] == dept_sum[d['id']]['b'] and d['house'] == dept_sum[d['id']]['h']), len(ov['depts']), 'd/*.json')
    ag_ok = sum(1 for d in ov['depts'] for a in d.get('agencies', []) if a['bicam'] == agency_sum[(d['id'], a['id'])]['b'])
    C.row(rows, 'overview.json: every agency = its file', ag_ok, sum(len(d.get('agencies', [])) for d in ov['depts']), 'd/*.json')
    C.row(rows, 'overview.json: programmed total', ov['totals']['programmed']['bicam'], progb, 'd/*.json')
    C.row(rows, 'overview.json: unprogrammed', ov['totals']['unprogrammed']['bicam'], dept_sum['unprogrammed-appropriations']['b'], 'd/*.json')
    for a in ov['annexes']:
        k = a['key']
        summ = json.load(open(f'{out}/programs/{k}/summary.json'))
        pb = sum(r['bicam_php'] or 0 for r in prog[k])
        C.row(rows, f'{k}: projects.parquet = overview.json', pb, a['bicam'], 'overview.json annexes')
        C.row(rows, f'{k}: summary.json = projects.parquet', summ.get('bicam_php'), pb, f'programs/{k}/projects.parquet')
        C.row(rows, f'{k}: summary.json rows = projects.parquet rows', summ.get('count'), len(prog[k]), f'programs/{k}/projects.parquet')
    proj_tree = sum(it['b'] for it in items if it['dept'] == 'department-of-public-works-and-highways' and it['id'].startswith('dpwh:') and it['top'])
    C.row(rows, 'DPWH: projects in the department file = projects.parquet', proj_tree, dpwh_b, 'd/department-of-public-works-and-highways.json')
    dist = json.load(open(f'{out}/districts.json'))
    C.row(rows, 'districts.json: offices + the rest = DPWH projects', dist['total']['bicam_php'], dpwh_b, 'programs/dpwh/projects.parquet')
    lb = json.load(open(f'{out}/leaderboard.json'))
    C.row(rows, 'leaderboard.json: placed + not placed = DPWH projects',
          lb['totals']['bicam']['placed']['bicam_php'] + lb['totals']['bicam']['not_placed']['bicam_php'], dpwh_b, 'programs/dpwh/projects.parquet')
    rep = json.load(open(f'{out}/report.json'))
    for k in ('programmed', 'unprogrammed', 'total'):
        want = progb if k == 'programmed' else dept_sum['unprogrammed-appropriations']['b'] if k == 'unprogrammed' else progb + dept_sum['unprogrammed-appropriations']['b']
        C.row(rows, f'report.json: {k}', rep['totals'][k]['bicam'], want, 'd/*.json')
    dbl = json.load(open(f'{out}/double-appropriations.json'))
    still = [p for p in dbl['pairs'] if sum(1 for ln in p['lines'] if (ln.get('bicam_php') or 0) > 0) >= 2 and p['status'] != 'named_apart']
    C.row(rows, 'double-appropriations.json: pairs double in the bicam', dbl['summary']['still']['n'], len(still), 'its pairs')
    C.row(rows, 'double-appropriations.json: budget on their lines', dbl['summary']['still']['php'],
          sum(ln.get('bicam_php') or 0 for p in still for ln in p['lines']), 'its pairs')

    # write ---------------------------------------------------------------------------------------------------
    allrows = [dict(r, group=g['key']) for g in C.groups for r in g['rows']]
    totals = [r for r in allrows if r.get('blocking', True)]
    failed = [r for r in totals if not r['ok']]
    summary = {
        'total_checks': len(totals), 'total_passed': len(totals) - len(failed),
        'page_links': n_links, 'page_links_ok': n_ok, 'page_links_next': n_next, 'with_budget_no_page': no_page,
        'sample_forward': {'n': len(fwd), 'ok': f_ok}, 'sample_reverse': {'n': len(rev), 'ok': r_ok, 'pool': len(pool)},
        'seed': args.seed,
    }
    try:
        commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    except Exception:
        commit = None
    doc = {'schema': 1, 'built_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
           'source_commit': commit, 'summary': summary, 'groups': C.groups,
           'page_misses': misses[:300], 'sample_misses': s_miss[:300]}
    with open(f'{out}/checks.json', 'w') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    with open(f'{out}/checks.csv', 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f)
        w.writerow(['group', 'check', 'ours', 'should_equal', 'difference', 'result', 'source', 'note'])
        for r in allrows:
            why = '; '.join(f"{w['php']:+,}: {w['text']}" for w in r.get('why', []))
            w.writerow([r['group'], r['check'], r['ours'], r['printed'], r.get('difference', ''),
                        'ok' if r['ok'] else ('explained' if r.get('explained') else 'to check' if r.get('blocking') is False else 'FAILED'),
                        r['source'], ' · '.join(x for x in (r.get('note', ''), why) if x)])
    for name, rows_, keys in (('page-misses.csv', misses, ['dept', 'id', 'name', 'doc', 'page', 'amount', 'found']),
                              ('sample-misses.csv', s_miss, ['sample', 'dept', 'id', 'name', 'doc', 'page', 'amount',
                                                             'amount_on_page', 'name_on_page'])):
        with open(f'{out}/{name}', 'w', newline='', encoding='utf-8-sig') as f:
            w = csv.DictWriter(f, fieldnames=keys)
            w.writeheader()
            w.writerows(rows_)
    print(f"bicam checks: {summary['total_passed']}/{summary['total_checks']} total and consistency checks pass; "
          f"page links {n_ok:,}/{n_links:,} print their amount ({n_next} on the next page); "
          f"samples: ours → report {f_ok}/{len(fwd)}, report → ours {r_ok}/{len(rev)} (seed {args.seed})")
    for r in failed[:40]:
        print('  FAILED', r['group'], '|', r['check'], '| ours', r['ours'], '| should equal', r['printed'], '|', r.get('note', ''))
    if failed:
        sys.exit(1)


if __name__ == '__main__':
    main()
