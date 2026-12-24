"""Where the bicameral conference committee report prints each DPWH project: the program or project list of Volume I-C.

The House bill and the Senate's list print DPWH's foreign-assisted projects under each program (Network Development
Program > Foreign-assisted projects), and a project keeps its heading there. The report (the GAA as enrolled) prints
Operations as five programs, then two lists of projects (its own "New Appropriations, by Program/Projects" table):

  Asset Preservation Program, Network Development Program, Bridge Program, Flood Management Program,
  Convergence and Special Support Program, Locally-Funded Projects, Foreign-Assisted Projects.

So the bicam's DPWH list (build_programs.py, `program`) and report.json's DPWH programs (report-2027/build_report.py)
group each project the report prints by the heading it prints it under: its amount's line on its page (a project the
report prints as several lines, relink-2027.json: each line's), after the last of those headings before it. Each
heading's printed total must equal the projects placed under it, to the peso, or the build stops. A project the report
doesn't print (no bicam budget) keeps the House bill's and the Senate's heading, with their foreign-assisted projects
under Foreign-Assisted Projects.

Jason, 2026-12-24, on the DPWH page's Network Development Program reading ₱113.75B against the report's ₱100.98B:
"Why can't we correct it?"
"""
from __future__ import annotations

import collections
import json
import os
import re
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
DOC = 'gaa2027-vol-ic'
HEADINGS = [  # (the line as printed, our name)
    (r'^\s*Asset Preservation Program\s+([\d,]+)\s*$', 'Asset Preservation Program'),
    (r'^\s*Network Development Program\s+([\d,]+)\s*$', 'Network Development Program'),
    (r'^\s*Bridge Program\s+([\d,]+)\s*$', 'Bridge Program'),
    (r'^\s*Flood Management Program\s+([\d,]+)\s*$', 'Flood Management Program'),
    (r'^\s*CONVERGENCE AND SPECIAL SUPPORT PROGRAM\s+([\d,]+)\s*$', 'Convergence and Special Support Program'),
    (r'^\s*LOCALLY-FUNDED PROJECTS\s+([\d,]+)\s*$', 'Locally-Funded Projects'),
    (r'^\s*FOREIGN-ASSISTED PROJECTS\s+([\d,]+)\s*$', 'Foreign-Assisted Projects'),
]
NAMES = [n for _, n in HEADINGS]
FAP = 'Foreign-Assisted Projects'
# The House bill's and the Senate's program lines, for projects the report doesn't print.
HOUSE_NAME = {'local program': 'Locally-Funded Projects', 'national building program': 'Locally-Funded Projects'}


def report_pages() -> list[str]:
    """Volume I-C's pages as text (build_double.py's reader: $BICAM_REPORT_PDF, the local copy, else the site's)."""
    sys.path.insert(0, HERE)
    from build_double import report_pages as read
    return read(types.SimpleNamespace(report_text=None, report_pdf=None))


def headings(pages: list[str]) -> list[dict]:
    """Each heading's first printing: name, page, line, printed total."""
    out = []
    for pno, page in enumerate(pages, 1):
        for i, ln in enumerate(page.splitlines()):
            for rx, name in HEADINGS:
                m = re.search(rx, ln)
                if m and not any(h['name'] == name for h in out):
                    out.append({'name': name, 'page': pno, 'line': i, 'amount': int(m.group(1).replace(',', ''))})
    missing = set(NAMES) - {h['name'] for h in out}
    if missing:
        raise SystemExit(f'dpwh_sections: Volume I-C headings not found: {sorted(missing)}')
    return sorted(out, key=lambda h: (h['page'], h['line']))


def _words(s: str) -> list[str]:
    return [w for w in re.findall(r'[a-z]{4,}', (s or '').lower().replace('ñ', 'n'))][:10]


def _line_of(pages: list[str], page: int, php: int, title: str) -> int | None:
    if not 1 <= page <= len(pages):
        return None
    lines = pages[page - 1].splitlines()
    amt = re.compile(r'(?<![\d,])' + re.escape(f'{php:,}') + r'(?![\d,])')
    cand = [i for i, ln in enumerate(lines) if amt.search(ln)]
    if not cand:
        return None
    ws = _words(title)
    return max(cand, key=lambda i: sum(w in ' '.join(lines[max(0, i - 1):i + 4]).lower() for w in ws))


def printed_parts(x: dict, relink: dict) -> list[tuple[int, int, str]]:
    """(PDF page, amount, wording) of each line the report prints a project as."""
    if x['id'] in relink.get('printed', {}):
        return [(p, v, x.get('t') or '') for d, p, v in relink['printed'][x['id']] if d == DOC]
    parts = [(r['gp'][1], r['b'], r.get('t') or '') for r in relink['lines'].get(x['id'], []) if r['gp'][0] == DOC]
    own = (x.get('b') or 0) - sum(v for _, v, _ in parts)
    gp = x.get('gp') or [None, None]
    return ([(gp[1], own, x.get('t') or '')] if own > 0 and gp[0] == DOC else []) + parts


def load_relink() -> dict:
    r = json.load(open(os.path.join(HERE, 'relink-2027.json')))
    lines = collections.defaultdict(list)
    for x in r['lines']:
        lines[x['item']].append(x)
    return {'lines': lines, 'printed': {p['item']: p['lines'] for p in r.get('printed', []) if p.get('lines')}}


def place(projects: list[dict], pages: list[str] | None = None) -> dict[str, str]:
    """{project id: the heading the report prints it under} for every project with a bicam budget; checks that each
    heading's projects add up to its printed total. A project printed under two headings goes under the one with more
    of its budget (none do in FY 2027; the totals check would catch it)."""
    pages = pages or report_pages()
    heads = headings(pages)
    relink = load_relink()
    out, sums, unplaced = {}, collections.Counter(), []
    for x in projects:
        if not (x.get('b') or 0) > 0:
            continue
        share = collections.Counter()
        for p, v, t in printed_parts(x, relink):
            ln = _line_of(pages, p, v, t)
            if ln is None:
                unplaced.append(x['id'])
                continue
            sect = None
            for h in heads:
                if (h['page'], h['line']) <= (p, ln):
                    sect = h['name']
            if sect is None:
                unplaced.append(x['id'])
                continue
            share[sect] += v
        if share:
            out[x['id']] = share.most_common(1)[0][0]
            for s, v in share.items():
                sums[s] += v
    if unplaced:
        raise SystemExit(f'dpwh_sections: {len(unplaced)} projects not found on their report page, e.g. {unplaced[:5]}')
    bad = [(h['name'], sums[h['name']], h['amount']) for h in heads if sums[h['name']] != h['amount']]
    if bad:
        raise SystemExit(f'dpwh_sections: headings whose projects don\'t add up to the printed total: {bad}')
    # the same with whole projects (a project printed under two headings would break this)
    whole = collections.Counter()
    for x in projects:
        if x['id'] in out:
            whole[out[x['id']]] += x['b']
    bad = [(h['name'], whole[h['name']], h['amount']) for h in heads if whole[h['name']] != h['amount']]
    if bad:
        raise SystemExit(f'dpwh_sections: a project printed under two headings moves budget between them: {bad}')
    return out


def fallback(path: tuple | list, label: str | None) -> str | None:
    """A project the report doesn't print: its House bill and Senate heading, foreign-assisted projects as their list."""
    if any((s or '').lower().startswith('foreign-assisted project') for s in path):
        return FAP
    if not label:
        return None
    return HOUSE_NAME.get(label.lower(), label)
