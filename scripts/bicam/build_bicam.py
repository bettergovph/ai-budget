"""
The bicameral conference encoder's static data (`/bicam/2027`): every line of the FY2027 budget with its NEP, House bill
and Senate (third reading) amounts, in the bill's own hierarchy, plus every project of the four project annexes (DPWH,
farm-to-market roads, NIA, HFEP) in any version, under the line it belongs to. The bicameral amounts themselves are
not here: editors set them live (D1 `bicam_log`, src/worker/bicam.ts); this is what they start from.

    python scripts/bicam/build_bicam.py --hgab data/hgab/2027 --senate data/senate/2027 \
        --senate-build data/senate-build/2027/r3 --out data/bicam/2027

Inputs (all built already; nothing is parsed here):
  - the House bill explorer, `hgab/2027/explorer/d/<dept>.json`: every line (an expense class at the deepest level the
    bill prints) with its NEP and House amounts, NEP-only lines included;
  - the Senate's version, `senate/2027/r3/explorer/<dept>.json` (the Senate amount of every House line it changes, keyed
    by the House line, and each agency's General Summary total) and `senate/2027/compare/lines/<dept>.json` (Annex A's
    rows: what the Senate inserts);
  - the side-by-side project lists, `senate/2027/compare/<program>/projects.parquet`: every project in the NEP, the
    House bill or any Senate version; and the third reading's DPWH annex parse (`annex_a4.json`) for the heading path of
    each project the Senate inserts.

Outputs (`--out`, published to R2 `bicam/2027/`):
  - `overview.json`: the files (volumes, departments, agencies, annexes) with their NEP, House and Senate totals, and the
    build's checks; `manifest.json`, the commit it was built from;
  - `d/<dept>.json`: one department's tree. A line is `{id, e, n, h, s, ...}`; a line the project annexes break down
    carries its projects, `pj`, each `{id, t, n, h, s, ...}`.

Placement:
  - A House line keeps its place; its Senate amount is the Senate explorer's where the Senate changes it.
  - A line the Senate inserts (Annex A, status new / new_class) goes where Annex A says: an added expense class under
    the House heading it cites; an inserted heading after the House line at the page and line its instruction names
    ("Between lines 50 and 51"), else at the end of its agency. Rows Annex A prints at two levels (a heading's total
    above its parts) count once.
  - Whatever the agency's Senate total (the General Summary) still differs from its lines by is one line,
    "Rest of the Senate's change", so every agency adds up to the Senate's printed total.
  - A project sits under the House line of its program, activity, region and office (DPWH), else the nearest line of
    its annex; projects in a place the House bill has no line for get a new line there.

Ids are stable across rebuilds (the documents are final): a House line `ia:<pdf page>:<line>:<class>` (as the Senate
explorer keys it), a line without a House page a hash of its path, a Senate line `s:` and a hash, a project
`<annex>:<side-by-side id>`.
"""
from __future__ import annotations

import argparse
import collections
import copy
import difflib
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone

import duckdb

CLASS_E = {"PS": "1", "MOOE": "2", "FINEX": "3", "FE": "3", "CO": "6"}
ANNEXES = [
    # key, explorer z, department, title, the Senate's annex, the House bill's document
    ("fmr", "fmr", "department-of-agriculture", "Farm-to-market roads", "Annex A-1", "Volume I-A"),
    ("hfep", "hfep", "department-of-health", "Health Facilities Enhancement Program", "Annex A-3", "Volume I-A"),
    ("nia", "nia", "budgetary-support-to-government-corporations", "National Irrigation Administration projects", "Annex A-4", "Volume I-B"),
    ("dpwh", "dpwh", "department-of-public-works-and-highways", "DPWH programs and projects", "Annex A-5", "Volume I-C"),
]
VOLUMES = {"hb10858-3r-vol-ia": "vol-ia", "hb10858-3r-vol-ib": "vol-ib"}
VOLUME_NAMES = {"vol-ia": "Volume I-A", "vol-ib": "Volume I-B"}

checks: list[str] = []
problems: list[str] = []


def check(ok: bool, msg: str, blocking: bool = True) -> None:
    (checks if ok else problems if blocking else checks).append(("" if ok else "NOT OK: ") + msg)


def norm(s: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def h10(*parts: object) -> str:
    return hashlib.sha1("\x1f".join(str(p) for p in parts).encode()).hexdigest()[:10]


ROMAN = r"(XIII|XII|XI|IX|X|VIII|VII|VI|V|IV|III|II|I)"
# Senate lines that keep the id they had before a re-parse moved their row (senate-ids-2027.json).
KEEP_IDS: dict[str, str] = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "senate-ids-2027.json")))["ids"]
SECTION_HEAD = re.compile(r"^(PROJECT\(S\)|PROJECTS|REGULAR PROGRAMS?|REGULAR PROGRAM\(S\))$", re.I)


def region_code(label: str | None) -> str:
    """'Region IVA - CALABARZON', 'Region IV-A', 'National Capital Region (NCR)', 'NCR', 'MIMAROPA' → one code."""
    s = (label or "").upper()
    if "NATIONAL CAPITAL" in s or s.strip() == "NCR":
        return "NCR"
    if "CORDILLERA" in s or s.strip() == "CAR":
        return "CAR"
    if "NEGROS ISLAND" in s or s.strip() == "NIR":
        return "NIR"
    if "BANGSAMORO" in s or "BARMM" in s:
        return "BARMM"
    if s.strip() == "MIMAROPA":
        return "IVB"
    if s.strip() in ("CALABARZON",):
        return "IVA"
    m = re.match(r"\s*REGION\s+" + ROMAN + r"\s*-?\s*([AB])?\b", s)
    if m:
        return m.group(1) + (m.group(2) or "")
    if "NATIONWIDE" in s:
        return "NATIONWIDE"
    return norm(label)


ORDINALS = {"first": "1st", "second": "2nd", "third": "3rd", "fourth": "4th", "fifth": "5th", "sixth": "6th", "seventh": "7th"}


def office_key(s: str | None) -> str:
    s = (s or "").lower()
    for w, r in ORDINALS.items():
        s = re.sub(rf"\b{w}\b", r, s)
    return norm(s)


def line_key(p: list, e: str) -> str:
    """The Senate explorer's key for a House line: document, PDF page, line, class."""
    return f"{p[0]}:{p[1]}:{p[3]}:{e}"


def line_id(p: list, e: str) -> str:
    return f"{VOLUMES.get(p[0], p[0]).replace('vol-', '')}:{p[1]}:{p[3]}:{e}"


def load(path: str):
    with open(path) as f:
        return json.load(f)


# --------------------------------------------------------------------------------------------------------------------
# House tree + Senate amounts


def walk_lines(nodes, path=()):
    """Every (path of nodes, line) in document order."""
    for n in nodes:
        here = path + (n,)
        for x in n.get("x", []) or []:
            yield here, x
        yield from walk_lines(n.get("c", []) or [], here)


def to_tree(nodes, dept_id: str, agency_id: str, senate_lines: dict, used_keys: set, path_labels=()):
    """Copy the House explorer tree into the encoder's shape, with each line's id and Senate amount."""
    out = []
    for n in nodes:
        labels = path_labels + (n["l"],)
        node = {"k": n["k"], "l": n["l"]}
        xs = []
        for x in n.get("x", []) or []:
            e = x["e"]
            line = {"e": e, "n": x["n"], "h": x["h"]}
            if x.get("p"):
                key = line_key(x["p"], e)
                line["id"] = line_id(x["p"], e)
                line["p"] = [x["p"][0], x["p"][1], x["p"][2], x["p"][3]]
                if key in senate_lines:
                    line["s"] = senate_lines[key]
                    used_keys.add(key)
                else:
                    line["s"] = x["h"]
            else:
                line["id"] = f"n:{h10(dept_id, agency_id, *labels, e)}"
                line["s"] = x["h"]
            if x.get("q"):
                line["q"] = x["q"][:3]
            if x.get("z"):
                line["z"] = x["z"]
            if x.get("a"):
                line["a"] = 1
            if x.get("s") == "nep_only":
                line["o"] = "nep"
            elif x.get("s") == "house_only":
                line["o"] = "house"
            xs.append(line)
        if xs:
            node["x"] = xs
        kids = to_tree(n.get("c", []) or [], dept_id, agency_id, senate_lines, used_keys, labels)
        if kids:
            node["c"] = kids
        out.append(node)
    return out


def sum_tree(nodes):
    """Fill each node's n/h/s from its lines and children; returns the totals."""
    tot = [0, 0, 0]
    for n in nodes:
        t = [0, 0, 0]
        for x in n.get("x", []) or []:
            t[0] += x["n"]; t[1] += x["h"]; t[2] += x["s"]
        if n.get("c"):
            c = sum_tree(n["c"])
            t = [a + b for a, b in zip(t, c)]
        n["n"], n["h"], n["s"] = t
        tot = [a + b for a, b in zip(tot, t)]
    return tot


# --------------------------------------------------------------------------------------------------------------------
# Lines the Senate inserts (Annex A)


INSTR_LINE = re.compile(r"(?:between|after|before)\s+lines?\s+(\d+)", re.I)


# A place heading Annex A prints under a line the Senate inserts (as parse_annex_a.py's PLACE_REGION, PLACE_OFFICE), and
# the section headings above it.
PLACE_HEAD = re.compile(r"^(REGION\s*[IVX\d]|NATIONAL CAPITAL REGION|CORDILLERA ADMINISTRATIVE|NEGROS ISLAND REGION|"
                        r"BANGSAMORO AUTONOMOUS|AUTONOMOUS REGION|CARAGA\b|MIMAROPA\b|CENTRAL OFFICE\b|REGIONAL OFFICE\b)", re.I)
PLACE_SECTION = re.compile(r"^([A-Z]\.\s*)?(PROJECT\s*\(S\)|PROJECTS|LOCALLY-FUNDED PROJECT\s*\(S\)|FOREIGN-ASSISTED PROJECT\s*\(S\))$", re.I)


REGION_HEAD = re.compile(r"^(REGION\b|NATIONAL CAPITAL REGION|CORDILLERA ADMINISTRATIVE|NEGROS ISLAND REGION|BANGSAMORO|"
                         r"AUTONOMOUS REGION|CENTRAL OFFICE\b|NATIONWIDE)", re.I)


def head_level(ctx: str) -> int:
    """How deep a heading Annex A prints sits: a region 2, anything under it (an office, a school, a campus) 3, a
    program or activity 1."""
    first = (ctx or "").split(" > ")[0].strip()
    if REGION_HEAD.match(first):
        return 2
    if re.search(r"\b(OFFICE|SCHOOL|DIVISION|CAMPUS|UNIT|CENTER|CENTRE|HOSPITAL|COLLEGE|UNIVERSITY)\b", first, re.I) and \
            not re.match(r"^(SUPPORT|PROVISION|CONSTRUCTION|ESTABLISHMENT|OPERATION|IMPLEMENTATION|ACQUISITION)", first, re.I):
        return 3
    return 1


def outline_rank(ctx: str) -> int:
    """A heading's depth: its outline number when it has one ("1." above "A." above "a."), else head_level."""
    first = (ctx or "").split(" > ")[0].strip().lstrip("[")
    if re.match(r"^\d+\.", first):
        return 1
    if re.match(r"^[A-Z]{1,2}\.\s", first):
        return 2
    if re.match(r"^[a-z]{1,2}\.\s", first):
        return 3
    return head_level(ctx)


def subtotal_rows(rows: list[dict]) -> set[int]:
    """Rows printed above their parts (a region's total above its one office, "1. Support to ..." above its lettered
    lines): a row whose amount the next rows of the same class, all at deeper headings, add up to."""
    drop = set()
    for i, r in enumerate(rows):
        s, k, rank = 0, 0, outline_rank(r["ctx"])
        for j in range(i + 1, min(len(rows), i + 400)):
            q = rows[j]
            if q["agency_key"] != r["agency_key"] or q["instruction"] != r["instruction"]:
                break
            if q["label"] != r["label"]:
                continue
            if outline_rank(q["ctx"]) <= rank:
                break
            s += q["v"]; k += 1
            if s == r["v"]:
                drop.add(i)
                break
            if abs(s) > abs(r["v"]):
                break
    return drop


def no_key(no: str | None) -> tuple:
    """An agency number's sort key: "H.2" → ("H", 2)."""
    return tuple(int(p) if p.isdigit() else p for p in re.split(r"[.]", no or "~"))


def place_senate_rows(dept_id: str, agencies: list[dict], rows: list[dict], senate_version: str, gs: dict) -> None:
    """Insert Annex A's new lines into the agencies' trees; then one reconciling line per agency."""
    by_name = {norm(a["name"]): a for a in agencies}

    def agency_for(r):
        """By name (Annex A numbers a group's agencies, "2. Marikina Polytechnic College"); the department's own office
        when Annex A calls it the Office of the Secretary; an agency the House bill doesn't have, a new one."""
        name = re.sub(r"^\s*\d+\.\s*", "", r["agency"] or "")
        k = norm(name)
        if k in by_name:
            return by_name[k]
        # A misspelt name ("Bureau of Jail Managment and Penology", p. 160) is the House agency it nearly is.
        near = difflib.get_close_matches(k, [n for n, x in by_name.items() if not x.get("new")], n=1, cutoff=0.95)
        if near:
            by_name[k] = by_name[near[0]]
            return by_name[k]
        if not k or k == "officeofthesecretary":
            return agencies[0]
        a = {"id": re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", name.lower())).strip("-"), "no": r["agency_no"] or None,
             "name": name.upper(), "tree": [], "new": 1}
        # after the last agency of its group with a lower number (H.1 → H.2, as add_gaa.py places the report's), else at the end
        group, at = (a["no"] or "").split(".")[0], len(agencies)
        for i, x in enumerate(agencies):
            if group and (x.get("no") or "").split(".")[0] == group and no_key(x.get("no")) < no_key(a["no"]):
                at = i + 1
        agencies.insert(at, a)
        by_name[k] = a
        return a

    # Rows Annex A amends a House line with but that we couldn't key to it (its heading cited without a page: the
    # Unprogrammed Appropriations' first purpose): the House line of the same agency and class with that House amount
    # under a heading that reads the same.
    for r in rows:
        b = r["by"].get(senate_version)
        if not b or r["kind"] != "class" or r["label"] == "TOTAL" or b["status"] not in ("no_hb_table", "unmatched"):
            continue
        e = CLASS_E.get(r["label"].upper().replace(" ", ""))
        if not e or not r.get("house") or b.get("senate") is None:
            continue
        a = agency_for(r)
        ctx = norm(re.sub(r"^[\[\s]*\d+\.\s*", "", (r["context"] or "").replace(" > ", " ")))[:24]
        if not a or len(ctx) < 10:
            continue
        cands = [x for path, x in walk_lines(a["tree"]) if x["e"] == e and x["h"] == r["house"] and x["s"] == x["h"]
                 and any(norm(re.sub(r"^\s*\d+\.\s*", "", n["l"])).startswith(ctx) for n in path)]
        if len(cands) == 1:
            cands[0]["s"] = b["senate"]
            cands[0]["sp"] = b.get("senate_page")
            checks.append(f"{dept_id}: Annex A's {r['context'][:50]!r} {r['label']} applied to its House line by heading and amount")

    new_rows = []
    for idx, r in enumerate(rows):
        b = r["by"].get(senate_version)
        if not b or r["kind"] != "class" or r["label"] == "TOTAL":
            continue
        if b["status"] not in ("new", "new_class"):
            continue
        e = CLASS_E.get(r["label"].upper().replace(" ", ""))
        if not e:
            continue
        a = agency_for(r)
        new_rows.append({
            "idx": idx, "row": r, "b": b, "e": e, "v": b["net"] or 0, "label": r["label"],
            "agency": a, "agency_key": a["id"] if a else None, "instruction": b.get("instruction") or "", "ctx": r["context"] or "",
        })

    # Per agency: drop subtotal rows only when that brings the lines closer to the agency's Senate total.
    groups = collections.defaultdict(list)
    for r in new_rows:
        groups[r["agency_key"]].append(r)
    kept = []
    for akey, rs in groups.items():
        target = gs.get(akey, {}).get("new_lines")
        drop = subtotal_rows(rs)
        if target is not None and drop:
            before = abs(target - sum(r["v"] for r in rs))
            after = abs(target - sum(r["v"] for i, r in enumerate(rs) if i not in drop))
            if after >= before:
                drop = set()
        kept += [r for i, r in enumerate(rs) if i not in drop]

    # Agencies the House bill has no lines for (one the Senate adds, from a government-corporation annex): their lines
    # go under the section and program headings the annex prints, as the House bill nests them.
    empty = {id(x) for x in agencies if not x["tree"]}
    for r in kept:
        a = r["agency"]
        if a is None:
            problems.append(f"{dept_id}: an Annex A row names an agency we can't find: {r['row']['agency']!r}")
            continue
        row, b = r["row"], r["b"]
        ctx = [c.strip() for c in (row["context"] or "").split(" > ") if c.strip()]
        line = {
            "id": KEEP_IDS.get(sid := f"s:{h10(dept_id, a['id'], row['context'], row['label'], b.get('senate_page'), r['idx'])}", sid),
            "e": r["e"], "n": 0, "h": 0, "s": r["v"], "o": "senate",
            "sp": b.get("senate_page"),
        }
        hb = row.get("hb") or [None, None, None, None]
        if b["status"] == "new_class" and hb[0]:
            # An expense class added to a House heading: under the node whose lines are on that page and line.
            target = None
            for path, x in walk_lines(a["tree"]):
                if x.get("p") and x["p"][0] == hb[0] and x["p"][1] == hb[1] and str(x["p"][3]) == str(hb[3]):
                    target = path[-1]
                    break
            if target is not None:
                target.setdefault("x", []).append(line)
                continue
        # An inserted heading: after the House line at the page and line its instruction names.
        page = hb[2]
        m = INSTR_LINE.search(r["instruction"])
        at_line = int(m.group(1)) if m else 999
        last = None
        if page:
            for path, x in walk_lines(a["tree"]):
                p = x.get("p")
                if not p:
                    continue
                if (p[2], int(p[3])) <= (page, at_line):
                    last = path
        # A line Annex A prints with its place (parse_annex_a.py nests an inserted block: "CAMIGUIN AIRPORT" >
        # "NATIONAL CAPITAL REGION (NCR)" > "CENTRAL OFFICE"; or a region above its regional office): its headings,
        # the line under the deepest, as deep as the House line it follows, after that line's own headings.
        parts = [c for c in ctx if not PLACE_SECTION.match(c)]
        at = next((i for i, c in enumerate(parts) if PLACE_HEAD.match(c)), None)
        if last is not None and at is not None:
            chain = ([" ".join(parts[:at])] if at else []) + parts[at:]
            if len(last) > len(chain):
                nodes, after = last[-len(chain) - 1].setdefault("c", []), last[-len(chain)]
            else:
                nodes, after = a["tree"], last[0]
            for depth, label in enumerate(chain):
                nd = next((n for n in nodes if norm(n["l"]) == norm(label)), None)
                if nd is None:
                    nd = {"k": "senate", "l": label}
                    if depth == 0 and after in nodes:
                        j = nodes.index(after) + 1
                        while j < len(nodes) and nodes[j].get("k") == "senate":
                            j += 1
                        nodes.insert(j, nd)
                    else:
                        nodes.append(nd)
                if depth == len(chain) - 1:
                    nd.setdefault("x", []).append(line)
                else:
                    nodes = nd.setdefault("c", [])
            continue
        # Its name without the section headings Annex A prints above it ("PROJECT(S)", "LOCALLY-FUNDED PROJECT(S)").
        title = " ".join(parts) if parts else " ".join(ctx) if ctx else row.get("label")
        node = {"k": "senate", "l": title, "x": [line]}
        if last is not None and len(last) >= 2:
            # Beside the House line it follows; when that line is an activity's region and office, beside the activity
            # (DOLE's "LABOR ATTORNEY'S OFFICE", inserted after Case Management's last region, p. 168).
            up = 3 if len(last) >= 3 and last[-1].get("k") == "office" and last[-2].get("k") == "region" else 1
            parent, here = (last[-up - 1], last[-up]) if len(last) > up else (None, last[0])
            kids = parent["c"] if parent is not None else a["tree"]
            # Consecutive rows under the same heading share one node.
            pos = kids.index(here) if here in kids else len(kids) - 1
            j = pos + 1
            while j < len(kids) and kids[j].get("k") == "senate":
                if kids[j]["l"] == title:
                    kids[j]["x"].append(line)
                    break
                j += 1
            else:
                kids.insert(j, node)
        elif id(a) in empty and len(ctx) >= 3 and SECTION_HEAD.match(ctx[0]):
            node["l"] = " ".join(ctx[2:])
            nodes = a["tree"]
            for k, label in (("section", ctx[0]), ("program", ctx[1])):
                nd = next((n for n in nodes if n.get("k") == k and n["l"] == label), None)
                if nd is None:
                    nd = {"k": k, "l": label, "c": []}
                    nodes.append(nd)
                nodes = nd.setdefault("c", [])
            same = next((n for n in nodes if n.get("k") == "senate" and n["l"] == node["l"]), None)
            if same is not None:
                same["x"].append(line)
            else:
                nodes.append(node)
        else:
            a["tree"].append(node)


def place_deped_niu(agencies: list[dict], rows: list[dict], senate_version: str, path: str) -> None:
    """DepEd's non-implementing-unit schools the Senate adds (Annex A-2.a), as lines under their division.

    Annex A prints the Senate's change as the division office's MOOE increase ("Division of Lucena City > Division
    Office - Proper" MOOE +849, 3rd reading p. 54, Vol I-A p. 335 line 37). The House bill's division office line is,
    in our House data, its Volume I-B detail (the office's own PS and its schools, each a line), so that increase has no
    line to land on. Annex A-2.a names the schools the increase is for, with their amounts: each is a Senate line here,
    under the division office's activity, region and division, and a division's schools must add up to Annex A's
    increase."""
    if not os.path.exists(path):
        return
    recs = load(path)
    dop = {}  # (junior|senior, division) -> the Annex A row's Senate figures
    for r in rows:
        b = r["by"].get(senate_version)
        ctx = norm(r.get("context"))
        if b and r["kind"] == "class" and r["label"] == "MOOE" and b["status"] in ("exact", "exact_nearby") \
                and ctx.endswith("divisionofficeproper") and ("juniorhigh" in ctx or "seniorhigh" in ctx):
            div = (r["context"] or "").split(" > ")[-2]
            dop[("junior" if "juniorhigh" in ctx else "senior", norm(div))] = b
    level = lambda prog: "junior" if "juniorhigh" in norm(prog) else "senior" if "seniorhigh" in norm(prog) else None
    region = division = None
    schools = collections.defaultdict(list)
    divisions = {}
    for r in recs:
        if r["kind"] == "region":
            region = r["name"]
        elif r["kind"] == "division":
            division = r["name"]
            divisions[(level(r["program"]), region, division)] = r["increase"]
        elif r["kind"] == "school":
            schools[(level(r["program"]), region, division)].append(r)
    placed = 0
    for key, inc in divisions.items():
        lv, reg, div = key
        b = dop.get((lv, norm(div)))
        got = sum(x["increase"] or 0 for x in schools.get(key, []))
        check(b is not None and b["net"] == inc == got,
              f"department-of-education: Annex A-2.a's {div} ({lv} high school) schools add up to Annex A's division office "
              f"MOOE increase ({got:,} / {inc:,} / {(b or {}).get('net')})")
        if b is None:
            continue
        # The division's node: activity (Operation of Schools - Junior/Senior High School) > region > division.
        node = None
        for path_, _x in walk_lines(agencies[0]["tree"]):
            labels = [norm(n["l"]) for n in path_]
            for i, n in enumerate(path_):
                if n.get("k") == "activity" and level(n["l"]) == lv and i + 2 < len(path_) \
                        and labels[i + 1] == norm(reg) and labels[i + 2] == norm(div):
                    node = path_[i + 2]
                    break
            if node is not None:
                break
        check(node is not None, f"department-of-education: {div} ({lv} high school) is in the House tree")
        if node is None:
            continue
        kids = node.setdefault("c", [])
        for x in schools[key]:
            name = x["name"]
            check(not any(norm(k["l"]) == norm(name) for k in kids),
                  f"department-of-education: Annex A-2.a's {name} is not already a House line under {div}")
            line = {"id": f"s:{h10('department-of-education', 'deped-niu', lv, div, name)}", "e": "2", "n": 0, "h": 0,
                    "s": x["increase"], "o": "senate", "sp": b.get("senate_page")}
            # The House bill lists a division's schools by name, after the division office.
            j = next((i for i, k in enumerate(kids) if i and k["l"].casefold() > name.casefold()), len(kids))
            kids.insert(j, {"k": "senate", "l": name, "x": [line]})
            placed += 1
    checks.append(f"department-of-education: {placed} Annex A-2.a schools placed under their divisions")


# --------------------------------------------------------------------------------------------------------------------
# Projects (the annexes)


def ancestors_labels(path) -> dict:
    out = {}
    for n in path:
        out.setdefault(n["k"], n["l"])
    return out


def attach_projects(annex: str, z: str, dept: dict, projects: list[dict]) -> dict:
    """Put each project under its line; new lines for places the House bill has none. Returns stats."""
    zlines = []  # (labels by kind, node path, line)
    for a in dept["agencies"]:
        for path, x in walk_lines(a["tree"]):
            if x.get("z") == z:
                zlines.append((path, x, a))
    idx = collections.defaultdict(list)
    for path, x, a in zlines:
        labs = [norm(n["l"]) for n in path]
        reg = next((region_code(n["l"]) for n in path if n["k"] == "region"), None)
        off = next((norm(n["l"]) for n in path if n["k"] in ("office", "unit")), None)
        acts = [norm(n["l"]) for n in path if n["k"] in ("activity", "subprogram", "program", "class", "kind", "group", "fund")]
        for act in acts:
            idx[("aro", act, reg, off)].append((path, x, a))
            idx[("ar", act, reg)].append((path, x, a))
            idx[("a", act)].append((path, x, a))
        idx[("r", reg)].append((path, x, a))
        idx[("all",)].append((path, x, a))

    def prefer_co(c):
        co = [t for t in c if t[1]["e"] == "6"]
        return (co or c)[0]

    # DPWH: the House bill's tables put every Central Office project under NCR > Central Office, and a few offices are
    # named differently there ("Cavite District Engineering Office" for the annex's "Cavite 1st ..."). House projects are
    # placed as a group (activity, region, office), by name, else by the one line in the region whose amount is theirs.
    fixed: dict[str, tuple] = {}
    line_by: dict[tuple, tuple] = {}
    if annex == "dpwh":
        act_labels = sorted({norm(n["l"]) for t in zlines for n in t[0] if n["k"] in ("activity", "subprogram", "program")}, key=len)
        act_words = {}
        for t in zlines:
            for n in t[0]:
                if n["k"] in ("activity", "subprogram", "program"):
                    act_words[norm(n["l"])] = {w.rstrip("s") for w in re.findall(r"[a-z0-9]+", n["l"].lower())}
        act_memo: dict[str, str] = {}

        def resolve_act(pap):
            """The House table's name for an annex activity: "BIP - X" is "Basic Infrastructure Program (BIP) - X";
            "Buildings And Other Structures" is "Buildings and Other Structures - Multipurpose Facilities/...")."""
            k = norm(pap)
            if k not in act_memo:
                alt = "basicinfrastructureprogram" + k if k.startswith("bip") else k
                c = [l for l in act_labels if l == k or l == alt] or [l for l in act_labels if alt in l or k in l] \
                    or [l for l in act_labels if l.startswith(k[:40]) or l.startswith(alt[:60])]
                if not c:
                    # One House activity covering several annex headings ("Construction/Rehabilitation of Water
                    # Supply/Septage and Sewerage/Rainwater Collector Systems"): every word of the heading in it.
                    words = {w.rstrip("s") for w in re.findall(r"[a-z0-9]+", (pap or "").lower())} - {"and", "of", "for", "the", "to"}
                    c = [l for l in act_labels if words and words <= act_words.get(l, set())]
                act_memo[k] = c[0] if c else k
            return act_memo[k]

        def place_key(pr):
            reg, off = region_code(pr.get("region")), office_key(pr.get("office"))
            return resolve_act(pr.get("pap")), ("NCR" if off == "centraloffice" else reg), off

        by_act_reg = collections.defaultdict(list)
        for t in zlines:
            path = t[0]
            reg = next((region_code(n["l"]) for n in path if n["k"] == "region"), None)
            off = next((office_key(n["l"]) for n in path if n["k"] in ("office", "unit")), None)
            for n in path:
                if n["k"] in ("activity", "subprogram", "program"):
                    line_by.setdefault((norm(n["l"]), reg, off), t)
                    by_act_reg[(norm(n["l"]), reg)].append(t)
        groups = collections.defaultdict(list)
        for pr in projects:
            if pr["_out"]["h"]:
                groups[place_key(pr)].append(pr)
        taken = {id(t[1]) for k, t in line_by.items() if k in groups}
        for key, prs in groups.items():
            t = line_by.get(key)
            if t is None:
                hs = sum(p["_out"]["h"] for p in prs)
                c = [t for t in by_act_reg.get(key[:2], []) if t[1]["h"] == hs and id(t[1]) not in taken]
                if len({id(t[1]) for t in c}) == 1:
                    t = c[0]
                    taken.add(id(t[1]))
            if t is not None:
                for p in prs:
                    fixed[p["id"]] = t
        for pr in projects:
            if pr["id"] not in fixed and not pr["_out"]["h"]:
                t = line_by.get(place_key(pr))
                if t is not None:
                    fixed[pr["id"]] = t

    def find(pr):
        if pr["id"] in fixed:
            return fixed[pr["id"]], "aro"
        reg = region_code(pr.get("region"))
        off = norm(pr.get("office"))
        for act in (norm(pr.get("pap")), norm(pr.get("program"))):
            if not act:
                continue
            for key in (("aro", act, reg, off), ("ar", act, reg), ("a", act)):
                c = idx.get(key)
                if c:
                    return prefer_co(c), key[0]
            # A heading the annex prints cut short ("... Strategic Public Buildings/").
            for (kind, *rest), c in idx.items():
                if kind == "aro" and rest[0].startswith(act[:40]) and rest[1] == reg and rest[2] == off and len(act) >= 30:
                    return prefer_co(c), "aro~"
        c = idx.get(("r", reg))
        if c:
            return prefer_co(c), "r"
        return prefer_co(idx[("all",)]), "all"

    stats = collections.Counter()
    new_nodes: dict[tuple, dict] = {}
    for pr in projects:
        (path, x, a), how = find(pr)
        stats[how] += 1
        # DPWH: a project the House bill has no line for at its place (a Senate insertion, an NEP project) gets one.
        if annex == "dpwh" and how != "aro" and not pr["_out"]["h"] and pr.get("pap") and pr.get("region") and pr.get("office"):
            act_node = None
            for n in path:
                if n["k"] in ("activity", "subprogram", "program") and norm(n["l"]).startswith(norm(pr["pap"])[:40]):
                    act_node = n
            parent = act_node or next((n for n in path if norm(n["l"]).startswith(norm(pr.get("program"))[:30])), None)
            if parent is not None:
                co = office_key(pr["office"]) == "centraloffice"
                key = (id(parent), "NCR" if co else region_code(pr["region"]), office_key(pr["office"]))
                line = new_nodes.get(key)
                if line is None:
                    reg_node = next((c for c in parent.get("c", []) if c["k"] == "region" and region_code(c["l"]) == key[1]), None)
                    if reg_node is None:
                        reg_node = {"k": "region", "l": "National Capital Region (NCR)" if co else pr["region"], "c": [], "new": 1}
                        parent.setdefault("c", []).append(reg_node)
                    off_node = {"k": "office", "l": pr["office"], "new": 1,
                                "x": [{"id": f"p:{h10(dept['id'], parent['l'], pr['region'], pr['office'])}", "e": "6",
                                       "n": 0, "h": 0, "s": 0, "z": z, "o": "projects", "pj": []}]}
                    reg_node.setdefault("c", []).append(off_node)
                    line = off_node["x"][0]
                    new_nodes[key] = line
                x = line
                stats["new_line"] += 1
        x.setdefault("pj", []).append(pr["_out"])
    # DPWH: a line's Senate amount is its projects' (the Senate states DPWH project by project); a new line has no NEP
    # or House amount (its NEP projects count in the NEP's own lines).
    if annex == "dpwh":
        off = 0
        for path, x, a in zlines:
            ps = x.get("pj", [])
            if sum(p["h"] for p in ps) != x["h"]:
                off += 1
                x["pd"] = 1  # its House projects don't add up to the line (placed by the nearest heading)
            x["s"] = sum(p["s"] for p in ps)
        stats["house_lines_off"] = off
        for line in new_nodes.values():
            line["s"] = sum(p["s"] for p in line["pj"])
    return stats


REGION_ORDER = ["NCR", "CAR", "I", "II", "III", "IVA", "IVB", "V", "VI", "NIR", "VII", "VIII", "IX", "X", "XI", "XII", "XIII",
                "BARMM", "NATIONWIDE"]


def project_order(pid: str) -> tuple:
    """House bill projects in the order Volume I-C prints them, then the NEP's, then the Senate's insertions."""
    m = re.search(r"(\d+)$", pid)
    n = int(m.group(1)) if m else 0
    kind = 0 if "house-reading" in pid else 1 if pid.startswith("stage:") else 2
    return kind, n


def prune(nodes: list) -> list:
    out = []
    for n in nodes:
        if n.get("c"):
            n["c"] = prune(n["c"])
            if not n["c"]:
                del n["c"]
        if n.get("x") == []:
            del n["x"]
        if n.get("x") or n.get("c"):
            out.append(n)
    return out


def dpwh_projects_tree(agency: dict, projects: list[dict]) -> dict:
    """DPWH as its project annex prints it (the House bill's Volume I-C, the Senate's Annex A-5): program, activity,
    region, office, project. Replaces the House tables' project lines, which add up to the same projects."""
    removed = [0, 0, 0]

    def strip(nodes):
        for n in nodes:
            keep = []
            for x in n.get("x", []) or []:
                if x.get("z") == "dpwh":
                    removed[0] += x["n"]; removed[1] += x["h"]; removed[2] += x["s"]
                else:
                    keep.append(x)
            if "x" in n:
                n["x"] = keep
            strip(n.get("c", []) or [])

    strip(agency["tree"])
    agency["tree"] = prune(agency["tree"])

    root: dict = {}
    for pr in sorted(projects, key=lambda p: project_order(p["id"])):
        prog = pr.get("program") or "Program not stated in the Senate’s annex"
        act = pr.get("pap") or "Activity not stated"
        reg = pr.get("region") or "Region not stated"
        off = pr.get("office") or "Office not stated"
        root.setdefault(prog, {}).setdefault(act, {}).setdefault(reg, {}).setdefault(off, []).append(pr["_out"])

    def reg_rank(r):
        c = region_code(r)
        return REGION_ORDER.index(c) if c in REGION_ORDER else len(REGION_ORDER)

    progs = []
    for prog, acts in root.items():
        pn = {"k": "program", "l": prog, "c": []}
        for act, regs in acts.items():
            an = {"k": "activity", "l": act, "c": []}
            for reg in sorted(regs, key=reg_rank):
                rn = {"k": "region", "l": reg, "c": []}
                for off, items in regs[reg].items():
                    rn["c"].append({"k": "office", "l": off, "x": items})
                an["c"].append(rn)
            pn["c"].append(an)
        progs.append(pn)
    agency["tree"].append({"k": "section", "l": "PROGRAMS AND PROJECTS (House Volume I-C · Senate Annex A-5)", "c": progs, "pj": 1})
    got = [sum(p["_out"][k] for p in projects) for k in ("n", "h", "s")]
    check(got[1] == removed[1], f"dpwh: the projects' House amounts {got[1]:,} = the House tables' project lines {removed[1]:,}")
    return {"nep_diff": removed[0] - got[0], "senate_lines": removed[2], "senate_projects": got[2]}


def read_projects(con, senate_dir: str, annex: str, senate_version: str, dpwh_paths: dict) -> list[dict]:
    pq = os.path.join(senate_dir, "compare", annex, "projects.parquet")
    v = senate_version
    rows = con.execute(f"""
        SELECT id, house_id, title, hb_title, region, office, program, pap,
               nep_php, house_php, {v}_php AS s_php, {v}_status AS s_status, {v}_title AS s_title, {v}_listed AS listed,
               house_doc, house_page, nep_doc, nep_page, {v}_doc AS s_doc, {v}_page AS s_page, undocumented, change
        FROM read_parquet('{pq}') ORDER BY id""").fetchall()
    cols = [d[0] for d in con.description]
    out = []
    for r in rows:
        d = dict(zip(cols, r))
        st = d["s_status"]
        if st is None and not (d["nep_php"] or d["house_php"] or d["s_php"]):
            continue  # a row with no amount in any version (a heading the side-by-side keeps)
        if annex == "dpwh" and not d["pap"] and d["s_php"]:
            path = dpwh_paths.get((norm(d["s_title"] or d["title"]), norm(d["office"]), d["s_php"]))
            if path:
                d["program"], d["pap"] = path
        n, h, s = int(d["nep_php"] or 0), int(d["house_php"] or 0), int(d["s_php"] or 0)
        o = {"id": f"{annex}:{d['id']}", "t": d["s_title"] or d["title"] or d["hb_title"], "n": n, "h": h, "s": s}
        if d["hb_title"] and d["s_title"] and norm(d["hb_title"]) != norm(d["s_title"]):
            o["ht"] = d["hb_title"]
        if st:
            o["st"] = st
        if d["region"]:
            o["r"] = d["region"]
        if d["office"]:
            o["of"] = d["office"]
        if d["house_doc"] and d["house_page"]:
            o["hp"] = [d["house_doc"], int(d["house_page"])]
        if d["nep_doc"] and d["nep_page"]:
            o["np"] = [d["nep_doc"], int(d["nep_page"])]
        if d["s_doc"] and d["s_page"]:
            o["sp"] = [d["s_doc"], int(d["s_page"])]
        if d["undocumented"]:
            o["u"] = 1
        d["_out"] = o
        out.append(d)
    return out


def dpwh_insertion_paths(build_dir: str) -> dict:
    """(title, office, Senate amount) → (program, activity) of each DPWH project the Senate inserts."""
    rows = load(os.path.join(build_dir, "annex_a4.json"))
    out = {}
    for r in rows:
        if r.get("kind") != "project" or not r.get("sv") or r.get("gab"):
            continue
        p = r.get("path") or []
        if len(p) < 4:
            continue
        if p[1].upper().startswith("CONVERGENCE"):
            prog, pap = p[1], p[3] if len(p) > 3 else p[2]
        else:
            prog, pap = p[2], p[3]
        out[(norm(r.get("senate_title") or r.get("hb_title")), norm(r.get("office")), int(r["sv"]))] = (prog, pap)
        out[(norm(r.get("hb_title")), norm(r.get("office")), int(r["sv"]))] = (prog, pap)
    return out


# --------------------------------------------------------------------------------------------------------------------


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--hgab", required=True)
    ap.add_argument("--senate", required=True)
    ap.add_argument("--senate-build", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    versions = load(os.path.join(args.senate, "versions.json"))
    sv = versions["current"]
    sv_meta = next(v for v in versions["versions"] if v["key"] == sv)
    hidx = load(os.path.join(args.hgab, "explorer", "index.json"))
    os.makedirs(os.path.join(args.out, "d"), exist_ok=True)

    con = duckdb.connect()
    dpwh_paths = dpwh_insertion_paths(args.senate_build)
    annex_projects = {a[0]: read_projects(con, args.senate, a[0], sv, dpwh_paths) for a in ANNEXES}

    depts_out = []
    for row in hidx["departments"]:
        did = row["id"]
        hd = load(os.path.join(args.hgab, "explorer", "d", f"{did}.json"))
        sx_path = os.path.join(args.senate, sv, "explorer", f"{did}.json")
        sx = load(sx_path) if os.path.exists(sx_path) else {"lines": {}, "agencies": {}}
        cl_path = os.path.join(args.senate, "compare", "lines", f"{did}.json")
        cl = load(cl_path) if os.path.exists(cl_path) else {"rows": []}

        used: set = set()
        agencies = []
        for a in hd["agencies"]:
            agencies.append({
                "id": a["id"], "no": a.get("no"), "name": a["name"],
                "tree": to_tree(a["tree"], did, a["id"], sx["lines"], used),
            })
        missing = set(sx["lines"]) - used
        check(not missing, f"{did}: every Senate line amount lands on a House line ({len(missing)} don't)", blocking=bool(missing))

        place_senate_rows(did, agencies, cl["rows"], sv, sx.get("agencies", {}))
        if did == "department-of-education":
            place_deped_niu(agencies, cl["rows"], sv, os.path.join(args.senate_build, "annex_deped_niu.json"))

        # Projects under their lines.
        for key, z, adept, *_ in ANNEXES:
            if adept == did and key == "dpwh":
                res = dpwh_projects_tree(agencies[0], annex_projects[key])
                checks.append(f"dpwh: projects tree: {res}")
                if res["nep_diff"]:
                    agencies[0]["tree"].append({"k": "senate", "l": "NEP amount its DPWH project list doesn’t itemize", "x": [{
                        "id": f"r:{h10(did, 'nep')}", "e": "0", "n": res["nep_diff"], "h": 0, "s": 0, "o": "rest"}]})
            elif adept == did:
                stats = attach_projects(key, z, {"id": did, "agencies": agencies}, annex_projects[key])
                checks.append(f"{key}: {len(annex_projects[key])} projects placed: {dict(stats)}")

        # Totals, and one reconciling line per agency where its lines don't reach the Senate's printed total.
        for a in agencies:
            n, h, s = sum_tree(a["tree"])
            ga = sx.get("agencies", {}).get(a["id"])
            hx = next((x for x in hd["agencies"] if x["id"] == a["id"]), None)
            if hx:
                check(n == hx["nep"] and h == hx["house"], f"{did}/{a['id']}: NEP and House lines add up to the explorer's totals ({n:,}/{hx['nep']:,}, {h:,}/{hx['house']:,})")
            if ga:
                gap = ga["senate"] - s
                if gap:
                    a["tree"].append({"k": "senate", "l": "Rest of the Senate’s change to this agency", "x": [{
                        "id": f"r:{h10(did, a['id'])}", "e": "0", "n": 0, "h": 0, "s": gap, "o": "rest",
                    }]})
                    checks.append(f"{did}/{a['id']}: the Senate's lines leave ₱{gap:,} of its General Summary total; a 'rest' line carries it")
                n, h, s = sum_tree(a["tree"])
                check(s == ga["senate"], f"{did}/{a['id']}: Senate lines add up to the General Summary ({s:,} vs {ga['senate']:,})")
            a["nep"], a["house"], a["senate"] = n, h, s

        # What the department's Senate total (General Summary) still differs from its agencies by: one line of its own.
        if sx.get("senate") is not None:
            gap = sx["senate"] - sum(a["senate"] for a in agencies)
            if gap:
                a = {"id": "senate-rest", "no": None, "name": "REST OF THE SENATE’S CHANGE TO THIS DEPARTMENT", "new": 1, "tree": [
                    {"k": "senate", "l": "Rest of the Senate’s change to this department", "x": [{
                        "id": f"r:{h10(did)}", "e": "0", "n": 0, "h": 0, "s": gap, "o": "rest"}]}]}
                a["nep"], a["house"], a["senate"] = sum_tree(a["tree"])
                agencies.append(a)
                checks.append(f"{did}: the agencies leave ₱{gap:,} of the Senate's department total; a 'rest' line carries it")
        dn = sum(a["nep"] for a in agencies)
        dh = sum(a["house"] for a in agencies)
        ds = sum(a["senate"] for a in agencies)
        check(dh == hd["house"], f"{did}: House total {dh:,} = explorer {hd['house']:,}")
        if sx.get("senate") is not None:
            check(ds == sx["senate"], f"{did}: Senate total {ds:,} = General Summary {sx['senate']:,}")

        # The volume its main table is in (DepEd's non-implementing schools list is in Volume I-B; DepEd is in I-A).
        vols = collections.Counter(x["p"][0] for a in hd["agencies"] for _, x in walk_lines(a["tree"]) if x.get("p") and not x.get("a"))
        vol = VOLUMES.get(vols.most_common(1)[0][0]) if vols else "vol-ib"
        lines = sum(1 for a in agencies for _ in walk_lines(a["tree"]))
        projects = sum(len(x.get("pj", [])) for a in agencies for _, x in walk_lines(a["tree"]))
        out = {
            "id": did, "roman": hd["roman"], "name": hd["name"], "volume": vol,
            "nep": dn, "house": dh, "senate": ds, "lines": lines, "projects": projects,
            "agencies": [{"id": a["id"], "no": a["no"], "name": a["name"], "nep": a["nep"], "house": a["house"],
                          "senate": a["senate"], "tree": a["tree"]} for a in agencies],
        }
        body = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
        with open(os.path.join(args.out, "d", f"{did}.json"), "w") as f:
            f.write(body)
        depts_out.append({
            "id": did, "roman": hd["roman"], "name": hd["name"], "volume": vol, "nep": dn, "house": dh, "senate": ds,
            "lines": lines, "projects": projects, "bytes": len(body.encode()),
            "agencies": [{"id": a["id"], "no": a["no"], "name": a["name"], "nep": a["nep"], "house": a["house"], "senate": a["senate"]} for a in agencies],
        })

    ua = next(d for d in depts_out if d["id"] == "unprogrammed-appropriations")
    prog = [d for d in depts_out if d["id"] != ua["id"]]
    totals = {
        "programmed": {k: sum(d[k] for d in prog) for k in ("nep", "house", "senate")},
        "unprogrammed": {"nep": 111984494000, "house": ua["house"], "senate": ua["senate"]},
    }
    gs = load(os.path.join(args.senate, sv, "departments.json"))["totals"]
    check(totals["programmed"]["house"] == gs["PROGRAMMED APPROPRIATIONS"]["house"], f"programmed House {totals['programmed']['house']:,} = General Summary")
    check(totals["programmed"]["senate"] == gs["PROGRAMMED APPROPRIATIONS"]["senate"], f"programmed Senate {totals['programmed']['senate']:,} = General Summary {gs['PROGRAMMED APPROPRIATIONS']['senate']:,}")
    check(totals["unprogrammed"]["senate"] == gs["UNPROGRAMMED APPROPRIATIONS"]["senate"], f"unprogrammed Senate {totals['unprogrammed']['senate']:,} = General Summary")
    check(totals["programmed"]["nep"] == hidx["nep_total"], f"programmed NEP {totals['programmed']['nep']:,} = {hidx['nep_total']:,}")

    annexes = []
    for key, z, adept, title, s_annex, h_doc in ANNEXES:
        ps = [p["_out"] for p in annex_projects[key]]
        annexes.append({
            "key": key, "title": title, "dept": adept, "senate_doc": s_annex, "house_doc": h_doc, "projects": len(ps),
            "nep": sum(p["n"] for p in ps), "house": sum(p["h"] for p in ps), "senate": sum(p["s"] for p in ps),
            "status": dict(collections.Counter(p.get("st") or "none" for p in ps)),
        })

    index = {
        "schema": 1,
        "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "fy": 2027,
        "senate": {"key": sv, "label": sv_meta["label"], "date": sv_meta["date"],
                   "documents": sv_meta["documents"]},
        "cap": hidx["nep_total"],
        "totals": totals,
        "volumes": [
            {"key": k, "name": VOLUME_NAMES[k], "depts": [d["id"] for d in depts_out if d["volume"] == k]}
            for k in ("vol-ia", "vol-ib")
        ],
        "annexes": annexes,
        "depts": depts_out,
        "checks": checks,
    }
    with open(os.path.join(args.out, "overview.json"), "w") as f:
        json.dump(index, f, ensure_ascii=False, separators=(",", ":"))
    # The uploader's manifest: the commit the files were built from.
    commit = os.popen("git rev-parse HEAD 2>/dev/null").read().strip() or "unknown"
    with open(os.path.join(args.out, "manifest.json"), "w") as f:
        json.dump({"source_commit": commit, "built_at": index["built_at"], "senate": sv}, f)

    for c in checks:
        if c.startswith("NOT OK") or "rest" in c or "placed" in c:
            print(c)
    for p in problems:
        print("PROBLEM:", p)
    print(f"{len(depts_out)} departments, programmed NEP {totals['programmed']['nep']:,} House {totals['programmed']['house']:,} "
          f"Senate {totals['programmed']['senate']:,}; unprogrammed House {totals['unprogrammed']['house']:,} Senate {totals['unprogrammed']['senate']:,}")
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
