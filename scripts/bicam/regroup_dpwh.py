#!/usr/bin/env python3
"""DPWH's projects on its department page (the Browser, /bicam/2027/d/department-of-public-works-and-highways) under
the headings the committee report prints them under, not the House bill's and the Senate's.

build_bicam.py groups DPWH's projects as the House bill's Volume I-C and the Senate's Annex A-5 print them, so the page
read differently from the report: the Senate's projects sat under a second program, its annex's capitals
("CONVERGENCE AND SPECIAL SUPPORT PROGRAM"), and a project the report prints under another activity kept the House's.
Its BIP - Multi-Purpose Buildings read ₱83,546,744,000 (and ₱14,757,930,000 under the capitals) against the report's
₱98,714,674,000 (Volume I-B p. 201, Volume I-C p. 702).

This rebuilds the department file's "PROGRAMS AND PROJECTS" section as program › activity › region › office, as
Volume I-B prints it, and under Central Office the regions Volume I-C lists its projects by (the report prints every
Central Office project under National Capital Region):
  - a project with a bicam budget: the headings the report prints it under (scripts/bicam/report-headings-2027.json,
    from scripts/bicam/report-2027/headings.py); one the report prints as several lines goes under the heading with
    most of its budget (in FY 2027 each one's lines are under one heading);
  - a project the report doesn't print (no bicam budget): its House bill and Senate program and activity, by the
    report's name for them where it has one, and its region and office; a Central Office project under National
    Capital Region › Central Office › its region, as the report would print it;
  - the conference matrix's "not yet itemized" lines (all ₱0 since the report): under their program.
Headings come in the report's order; ones the report doesn't print follow.

Checks, or the build stops: every project with a bicam budget has its headings and its printed lines add up to it, and
no project without one has any; each program equals its printed total in Volume I-C and dpwh_sections.place() puts
every project under the same program; every activity, region and office Volume I-B prints for DPWH's five programs
equals the projects under it here, to the peso (Volume I-B prints Water Supply, Septage and Sewerage and Rainwater
Collector Systems as one activity, and the three facilities for persons with disabilities, elderlies and gender as one:
they are checked against the heading above them); the section's totals are unchanged.

Run by scripts/bicam/run.sh after build_programs.py (the DPWH list keeps the House bill's and the Senate's activity,
region and office; build_districts.py and build_leaderboard.py read that list).
  python3 scripts/bicam/regroup_dpwh.py --out data/bicam/2027
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import dpwh_sections  # noqa: E402
from verify_bicam import pdf_pages, pdf_path  # noqa: E402

DEPT = 'department-of-public-works-and-highways'
SECTION = 'PROGRAMS AND PROJECTS (as the bicam report prints them, Volume I-C)'
NCR, CO = 'National Capital Region', 'Central Office'
REGIONS = [NCR, 'Region I', 'Cordillera Administrative Region', 'Region II', 'Region III', 'Region IV-A', 'MIMAROPA Region',
           'Region V', 'Region VI', 'Negros Island Region', 'Region VII', 'Region VIII', 'Region IX', 'Region X', 'Region XI',
           'Region XII', 'Region XIII']  # Volume I-B's order
SHORT = {'NCR': NCR, 'CAR': 'Cordillera Administrative Region', 'MIMAROPA': 'MIMAROPA Region', 'NIR': 'Negros Island Region'}
norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower().replace('ñ', 'n'))


def bip(s: str | None) -> str:
    """An activity's name for comparing: Volume I-B spells out "Basic Infrastructure Program (BIP) -", Volume I-C prints "BIP -"."""
    s = re.sub(r'^Basic Infrastructure Program \(BIP\)\s*-\s*', 'BIP - ', s or '')
    return norm(s).replace('first', '1st')


ORDINAL = {'first': '1st', 'second': '2nd', 'third': '3rd', 'fourth': '4th', 'fifth': '5th', 'sixth': '6th'}


def office_key(s: str | None) -> str:
    """An office's name for comparing: Volume I-B writes some numbers out ("Cavite Third") and doubles a word."""
    k = norm(s).replace('districtdistrict', 'district')
    for w, n in ORDINAL.items():
        k = k.replace(w, n)
    return k


def region_label(r: str | None) -> str:
    """The report's name for a region ("NCR" → "National Capital Region", "Region IV-B" → "MIMAROPA Region")."""
    if not r:
        return 'Region not stated'
    if r in SHORT:
        return SHORT[r]
    m = re.match(r'^Region\s+([IVX]+(?:-[AB])?)$', r)
    if m:
        return 'MIMAROPA Region' if m.group(1) == 'IV-B' else f'Region {m.group(1)}'
    return r


# ------------------------------------------------------------------------------------------- Volume I-B's totals

IB_AMT = re.compile(r'\s{2,}(\d{1,3}(?:,\d{3})+)\s+(\d{1,3}(?:,\d{3})+)\s*$')
IB_PROGRAM = {n.upper(): n for n in dpwh_sections.NAMES[:5]}
IB_REGION = re.compile(r'^(?:(National Capital Region|Cordillera Administrative Region|Negros Island Region)(?:\s*\((?:NCR|CAR|NIR)\))?|'
                       r'Region\s*([IVX]+)\s*-?\s*([AB])?\s*-\s*[A-Za-z][A-Za-z ]+)$')


IB_NAMED = {'ilocos': 'Region I', 'cagayanvalley': 'Region II', 'centralluzon': 'Region III', 'calabarzon': 'Region IV-A',
            'mimaropa': 'MIMAROPA Region', 'bicol': 'Region V', 'westernvisayas': 'Region VI', 'centralvisayas': 'Region VII',
            'easternvisayas': 'Region VIII', 'zamboangapeninsula': 'Region IX', 'northernmindanao': 'Region X', 'davao': 'Region XI',
            'soccsksargen': 'Region XII', 'caraga': 'Region XIII'}


def ib_region(label: str) -> str | None:
    """Volume I-B's region heading as the report's region: by its name where it has one (it prints Caraga once as
    "Region XII - Caraga", p. 168), else its number."""
    m = IB_REGION.match(label)
    if not m:
        return None
    if m.group(1):
        return m.group(1)
    named = IB_NAMED.get(norm(label.split('-')[-1]))
    if named:
        return named
    k = m.group(2) + (f'-{m.group(3)}' if m.group(3) else '')
    return 'MIMAROPA Region' if k == 'IV-B' else f'Region {k}'


def volume_ib(pages: list[str], operations: int) -> dict[tuple, int]:
    """Volume I-B's DPWH Operations by program, activity, region and office: {(program,): total, (program, activity):
    total, (program, activity, region): total, (program, activity, region, office): total}. Its rows print the name
    (wrapped above) and two amounts, capital outlays and the total; each activity is printed twice. The table runs from
    the last "ASSET PRESERVATION PROGRAM" before "Sub-total, Operations" (the five programs' total) to that row."""
    rows = []
    for p, text in enumerate(pages, 1):
        above: list[str] = []
        for line in text.splitlines():
            m = IB_AMT.search(line)
            if not line.strip():
                above = []
            elif not m:
                above.append(line.strip())
            else:
                rows.append((p, re.sub(r'\s+', ' ', ' '.join(above + [line[:m.start()].strip()])).strip(), int(m.group(2).replace(',', ''))))
                above = []
    end = next((i for i, r in enumerate(rows) if r[1].startswith('Sub-total, Operations') and r[2] == operations), None)
    if end is None:
        raise SystemExit(f'regroup_dpwh: Volume I-B has no "Sub-total, Operations" of {operations:,}')
    start = max(i for i in range(end) if rows[i][1] == 'ASSET PRESERVATION PROGRAM')
    tot: dict[tuple, int] = {}
    prog = act = reg = None
    last = None
    for p, label, v in rows[start:end]:
        if label in IB_PROGRAM:
            prog, act, reg, last = IB_PROGRAM[label], None, None, None
            tot[(prog,)] = v
        elif ib_region(label):
            reg, last = ib_region(label), None
            tot[(prog, act, reg)] = v
        elif label.endswith('Office'):
            k = (prog, act, reg, label)
            tot[k] = tot.get(k, 0) + v
            last = None
        elif last != (label, v):  # an activity (its second printing is the same row again)
            act, reg, last = label, None, (label, v)
            tot[(prog, act)] = v
    kids: dict[tuple, int] = collections.Counter()
    for k, v in tot.items():
        if len(k) > 1:
            kids[k[:-1]] += v
    bad = [(k, v, kids[k]) for k, v in tot.items() if len(k) < 4 and kids[k] != v]
    if bad:
        raise SystemExit(f'regroup_dpwh: Volume I-B rows that don\'t add up to their heading (a reading problem): {bad[:5]}')
    return tot


# ---------------------------------------------------------------------------------------------------- the build

def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='data/bicam/2027')
    ap.add_argument('--headings', default=os.path.join(HERE, 'report-headings-2027.json'))
    ap.add_argument('--src', default=None, help="the report's PDFs (else /data/bicam-report-2027/src, else R2)")
    args = ap.parse_args()
    path = os.path.join(args.out, 'd', f'{DEPT}.json')
    d = json.load(open(path))
    H = json.load(open(args.headings))
    paths = [tuple(p) for p in H['paths']]
    agency = next(a for a in d['agencies'] if any(n.get('pj') for n in a['tree']))
    sec = next(n for n in agency['tree'] if n.get('pj'))
    before = {k: sec.get(k) for k in 'nhsb'}

    # the section's items, with the program and activity they sat under
    projects, matrix = [], []

    def walk(nodes, labels, prog, act):
        for n in nodes:
            here = labels + [n['l']]
            p = n['l'] if n['k'] == 'program' else prog
            a = n['l'] if n['k'] == 'activity' else act
            for x in n.get('x') or []:
                if 't' in x and x['id'].startswith('dpwh:'):
                    projects.append((x, here, p, a))
                elif n['k'] == 'bicam':
                    matrix.append((x, here, p, n['l']))
                else:
                    raise SystemExit(f'regroup_dpwh: an item that is neither a project nor a matrix line: {x["id"]}')
            walk(n.get('c') or [], here, p, a)
    walk(sec.get('c') or [], [], None, None)

    def program_of(labels, label):
        p = dpwh_sections.fallback(labels, label)
        return next((n for n in dpwh_sections.NAMES if p and n.lower() == p.lower()), p or 'Program not stated')

    # The report spells some offices more than one way ("Las Piñas Muntinlupa", "Las Piñas-Muntinlupa", "Las-Piñas
    # Muntinlupa"): a project it doesn't print takes the spelling under the same activity and region, else the first.
    acts: dict[str, dict[str, str]] = collections.defaultdict(dict)
    offices: dict[str, str] = {}
    local: dict[tuple, dict[str, str]] = collections.defaultdict(dict)
    for prog, sub, act, reg, off, subr in paths:
        acts[prog].setdefault(bip(act), act)
        if off:
            offices.setdefault(office_key(off), off)
            local[(prog, act, reg)].setdefault(office_key(off), off)

    def office_of(prog, act, reg, of):
        k = office_key(of)
        return local[(prog, act, reg)].get(k) or offices.get(k, of)

    def activity_of(prog, label):
        k = bip(label)
        mine = acts.get(prog, {})
        if k in mine:
            return mine[k]
        hit = {a for kk, a in mine.items() if min(len(k), len(kk)) >= 20 and (kk.startswith(k) or k.startswith(kk))}  # cut short, or plural
        return hit.pop() if len(hit) == 1 else (label or 'Activity not stated')

    # each project's headings
    place, rank, sub_of = {}, {}, {}
    missing, uneven, stale = [], [], []
    for x, labels, prog, act in projects:
        b = x.get('b') or 0
        v = H['items'].get(x['id'])
        if b > 0:
            if v is None:
                missing.append(x['id'])
                continue
            parts = [[v, b]] if isinstance(v, int) else v
            if sum(php for _, php in parts) != b:
                uneven.append((x['id'], b, parts))
            share = collections.Counter()
            for i, php in parts:
                share[i] += php
            i = share.most_common(1)[0][0]
            p, sub, a, reg, off, subr = paths[i]
            place[x['id']], rank[x['id']], sub_of[x['id']] = (p, a, reg, off, subr), i, sub
        else:
            if v is not None:
                stale.append(x['id'])
            p = program_of(labels, prog)
            a = activity_of(p, act)
            r = region_label(x.get('r'))
            of = x.get('of')
            place[x['id']] = (p, a, NCR, CO, r) if of == CO else (p, a, r, office_of(p, a, r, of) if of else 'Office not stated', None)
    known = {x['id'] for x, *_ in projects}
    stale += [i for i in H['items'] if i not in known]
    if missing or uneven or stale:
        raise SystemExit(f'regroup_dpwh: report-headings-2027.json is out of date (run scripts/bicam/report-2027/headings.py): '
                         f'{len(missing)} projects with a bicam budget and no headings, e.g. {missing[:3]}; '
                         f'{len(uneven)} whose printed lines don\'t add up to it, e.g. {uneven[:2]}; '
                         f'{len(stale)} with headings and no bicam budget or not in the data, e.g. {stale[:3]}')

    # the tree, in the report's order (each heading where it first prints), then headings only the versions have
    first: dict[tuple, int] = {}
    for i, (p, sub, a, reg, off, subr) in enumerate(paths):
        full = (p, a, reg, off, subr)
        for n in range(1, 6):
            first.setdefault(full[:n], i)
    names = list(dpwh_sections.NAMES)

    def key(pl):
        out = []
        for n in range(1, 6):
            pre = pl[:n]
            if pre in first:
                out.append((0, first[pre], ''))
            else:
                lab = pl[n - 1] or ''
                order = names.index(lab) if n == 1 and lab in names else REGIONS.index(lab) if n in (3, 5) and lab in REGIONS else 99
                out.append((1, order, lab.lower()))
        return out

    seq = {x['id']: k for k, (x, *_) in enumerate(projects)}  # the House bill's order within a heading
    root: dict = {}
    for x, *_ in sorted(projects, key=lambda t: (key(place[t[0]['id']]), seq[t[0]['id']])):
        node = root
        for lab in place[x['id']]:
            if lab is None:
                break
            node = node.setdefault(lab, {})
        node.setdefault(None, []).append(x)
    kinds = ['program', 'activity', 'region', 'office', 'region']

    def build(level, d_):
        out = []
        for lab, sub_ in d_.items():
            if lab is None:
                continue
            n = {'k': kinds[level], 'l': lab}
            kids = build(level + 1, sub_)
            if kids:
                n['c'] = kids
            if sub_.get(None):
                n['x'] = sub_[None]
            out.append(n)
        return out
    progs = build(0, root)
    # the matrix's lines, ₱0 since the report: under their program
    for x, labels, prog, label in matrix:
        p = program_of(labels, prog)
        pn = next((n for n in progs if n['l'] == p), None)
        if pn is None:
            pn = {'k': 'program', 'l': p}
            progs.append(pn)
        bn = next((n for n in pn.get('c', []) if n['k'] == 'bicam'), None)
        if bn is None:
            bn = {'k': 'bicam', 'l': label, 'x': []}
            pn.setdefault('c', []).append(bn)
        bn['x'].append(x)

    def total(n):
        t = dict.fromkeys('nhsb', 0)
        for x in n.get('x') or []:
            for k in t:
                t[k] += x.get(k) or 0
        for c in n.get('c') or []:
            ct = total(c)
            for k in t:
                t[k] += ct[k]
        n.update(t)
        return t
    sec['l'], sec['c'] = SECTION, progs
    total(sec)
    after = {k: sec[k] for k in 'nhsb'}
    if after != before:
        raise SystemExit(f'regroup_dpwh: the section\'s totals changed: {before} → {after}')
    # no heading twice under one heading, however it is spelled (an office the report spells two ways, a House label)
    twice = []

    def once(nodes):
        seen = collections.Counter(office_key(n['l']) for n in nodes if n['k'] != 'bicam')
        twice.extend(n['l'] for n in nodes if n['k'] != 'bicam' and seen[office_key(n['l'])] > 1)
        for n in nodes:
            once(n.get('c') or [])
    once(progs)
    if twice:
        raise SystemExit(f'regroup_dpwh: headings that show twice under one heading: {twice[:6]}')

    # checks against the report: Volume I-C's programs, dpwh_sections.place(), Volume I-B's activities, regions, offices
    pages_ic = dpwh_sections.report_pages()
    printed = {h['name']: h['amount'] for h in dpwh_sections.headings(pages_ic)}
    ours = {n['l']: n['b'] for n in progs}
    bad = [(p, ours.get(p, 0), v) for p, v in printed.items() if ours.get(p, 0) != v]
    bad += [(p, b, 0) for p, b in ours.items() if p not in printed and b]
    if bad:
        raise SystemExit(f'regroup_dpwh: programs that don\'t equal Volume I-C\'s printed totals: {bad}')
    under = dpwh_sections.place([x for x, *_ in projects], pages_ic)
    differ = [(i, under.get(i), place[i][0]) for i in rank if under.get(i) != place[i][0]]
    if differ:
        raise SystemExit(f'regroup_dpwh: {len(differ)} projects under another program than dpwh_sections.place() finds, e.g. {differ[:5]}')
    ib = volume_ib(pdf_pages(pdf_path(args.src, 'gaa2027-vol-ib')), sum(printed[n] for n in dpwh_sections.NAMES[:5]))
    mine = collections.defaultdict(int)  # (program, 'a'ctivity or 's'ub-program, its name[, region[, office]]) → bicam total
    named = {}  # our office's name by its key
    for x, *_ in projects:
        if x['id'] not in rank:
            continue
        p, a, reg, off, subr = place[x['id']]
        named[office_key(off)] = off
        for act_key in {('a', bip(a)), ('s', bip(sub_of[x['id']]))}:
            mine[(p,) + act_key] += x['b']
            mine[(p,) + act_key + (reg,)] += x['b']
            mine[(p,) + act_key + (reg, office_key(off))] += x['b']
    tops = {key[:3] for key in mine if len(key) == 3}

    def ours_for(p: str, k: str) -> tuple[str, str]:
        """Our activity (or the heading above it) Volume I-B's activity is: the same name, else the one whose name
        starts the other's ("… Boat Landing" / "… Boat Landings"; Volume I-C's sub-program rows keep a first line)."""
        for how in ('a', 's'):
            if (p, how, k) in tops:
                return how, k
        for how in ('a', 's'):
            hit = {t[2] for t in tops if t[0] == p and t[1] == how and len(t[2]) >= 20 and (k.startswith(t[2]) or t[2].startswith(k))}
            if len(hit) == 1:
                return how, hit.pop()
        return 'a', k

    wrong, checked, renamed = [], collections.Counter(), []
    ib_offices = collections.defaultdict(dict)  # (program, how, activity, region) → {Volume I-B office: total}
    for k, v in ib.items():
        if len(k) == 1:
            continue
        p = k[0]
        how, a = ours_for(p, bip(k[1]))
        checked[len(k)] += 1
        if len(k) == 4:
            ib_offices[(p, how, a, k[2])][k[3]] = v
            continue
        got = mine.get((p, how, a) + ((k[2],) if len(k) == 3 else ()), 0)
        if got != v:
            wrong.append((' › '.join(str(s) for s in k), f'Volume I-B {v:,}', f'here {got:,}'))
    for g, offs in ib_offices.items():
        here = {key[4]: v for key, v in mine.items() if len(key) == 5 and key[:4] == g}
        left = {}
        for label, v in offs.items():
            kk = office_key(label)
            if kk in here:
                if here.pop(kk) != v:
                    wrong.append((' › '.join(g[:1] + g[2:] + (label,)), f'Volume I-B {v:,}', f'here {mine[g + (kk,)]:,}'))
            else:
                left[label] = v
        for label, v in left.items():  # an office Volume I-B spells its own way ("Cavite District Engineering Office"): same total
            same = [kk for kk, hv in here.items() if hv == v]
            if len(same) == 1:
                renamed.append((label, named[same[0]]))
                here.pop(same[0])
            else:
                wrong.append((' › '.join(g[:1] + g[2:] + (label,)), f'Volume I-B {v:,}', 'no office here by that name'))
        wrong += [(' › '.join(g[:1] + g[2:] + (named[kk],)), 'not in Volume I-B', f'here {hv:,}') for kk, hv in here.items() if hv]
    if wrong:
        raise SystemExit(f'regroup_dpwh: {len(wrong)} of Volume I-B\'s totals differ from the projects under them here, e.g. ' + '; '.join(map(str, wrong[:8])))
    renamed = sorted(set(renamed))

    body = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
    with open(path, 'w') as f:
        f.write(body)
    ov_path = os.path.join(args.out, 'overview.json')
    ov = json.load(open(ov_path))
    for r in ov['depts']:
        if r['id'] == DEPT:
            r['bytes'] = len(body.encode())
    with open(ov_path, 'w') as f:
        json.dump(ov, f, ensure_ascii=False, separators=(',', ':'))
    print(f'regroup_dpwh: {len(projects):,} DPWH projects under the report\'s headings ({len(rank):,} it prints, '
          f'{len(projects) - len(rank):,} only in the versions); {len(progs)} programs equal Volume I-C; Volume I-B\'s '
          f'{checked[2]} activities, {checked[3]} regions and {checked[4]:,} offices equal the projects under them '
          f'({len(renamed)} offices it names its own way, by their totals: {renamed})')


if __name__ == '__main__':
    main()
