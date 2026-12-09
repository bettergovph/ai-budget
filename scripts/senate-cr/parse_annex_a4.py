"""Annex A-4 of the Senate committee report: DPWH programs/projects (House bill Vol I-C) the Senate changed.

Columns: HB page | HB project name | revised project name (only when the Senate renames it) |
House bill amount | increase | decrease | net change | Senate amount, all in pesos.
Headings (program, region, office) carry totals; project rows sit at the deepest indent.

The second reading's copy (its Annex A-5) prints the same table on smaller pages and covers the whole
department: support to operations and general administration first, then OPERATIONS, the projects. Rows
before OPERATIONS are kept with their `section` and kind "support", so the project mapping skips them.

Usage: parse_annex_a4.py <pdf> <out.json> [layout: cr (default) | 2r]
"""
import json
import os
import re
import sys

import pdfplumber

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdfwords import amount, page_words, visual_lines  # noqa: E402

COLS = ("gab", "inc", "dec", "net", "sv")
COORD = re.compile(r"^(Start|End)\s*:", re.I)
LAYOUTS = {
    # rev_x: the revised-name column starts here; amt_x: amounts start here; project_x: project rows are indented
    # at least this far; head: the column headings end above this; ref_x1: the House bill page number ends left of
    # this; rights: the amount columns' right edges (None: read from the headings).
    "cr": {"rev_x": 326, "amt_x": 545, "project_x": 104, "head": 34, "ref_x1": 41, "rights": None},
    "2r": {"rev_x": 291, "amt_x": 455, "project_x": 110, "head": 56, "ref_x1": 50,
           "rights": {"gab": 502, "inc": 557, "dec": 613, "net": 677, "sv": 756}},
}
SECTIONS = ("SUPPORT TO OPERATIONS", "GENERAL ADMINISTRATIVE AND SUPPORT", "OPERATIONS")


def columns(words, lay):
    if lay["rights"]:
        return lay["rights"]
    hdr = {w["text"]: w for w in words if w["top"] < lay["head"]}
    return {"gab": hdr["10858)"]["x1"] + 7, "inc": hdr["Increase"]["x1"] + 18, "dec": hdr["Decrease"]["x1"] + 23,
            "net": hdr["Change"]["x1"] + 13, "sv": hdr["REPORT)"]["x1"]}


def heading_kind(text, x0):
    t = text.lower()
    if re.search(r"(district engineering office|central office|regional office|engineering office|\boffice\b)", t):
        return "office"
    if re.search(r"(\bregion\b|national capital region|cordillera|barmm|bangsamoro|mimaropa|calabarzon|caraga|\bncr\b|\bcar\b)", t):
        return "region"
    return "program"


def main(pdf_path, out_path, layout="cr"):
    lay = LAYOUTS[layout]
    REV_X, AMT_X, PROJECT_X = lay["rev_x"], lay["amt_x"], lay["project_x"]
    pdf = pdfplumber.open(pdf_path)
    items = []
    hb_page = None
    for pi, page in enumerate(pdf.pages):
        words = page_words(page, splits=(REV_X, AMT_X), x_tolerance=1.5)
        cols = columns(words, lay)
        body = [w for w in words if w["top"] > lay["head"] - 1]
        foot = [w for w in body if w["text"] == "Page" and w["top"] > page.height - 40]
        if foot:
            body = [w for w in body if w["top"] < foot[0]["top"] - 2]
        for ln in visual_lines(body):
            pref = None
            hb, rev, amts = [], [], {}
            for w in ln["words"]:
                if w["x1"] < lay["ref_x1"] and re.match(r"^\d{1,4}$", w["text"]):
                    pref = int(w["text"])
                    continue
                if w["x0"] >= AMT_X:
                    a = amount(w["text"])
                    if a is not None:
                        amts[min(COLS, key=lambda k: abs(cols[k] - w["x1"]))] = a
                        continue
                (rev if w["x0"] >= REV_X else hb).append(w)
            if pref is not None:
                hb_page = pref
            if amts and not hb and items and all(not v for v in amts.values()):
                amts = {}  # a wrapped name line printed with dashes in the amount columns
            if amts:
                x0 = (hb or rev)[0]["x0"] if (hb or rev) else None
                items.append({"pdf_page": pi + 1, "hb_page": hb_page, "x0": x0, "top": ln["top"],
                              "hb": [" ".join(w["text"] for w in hb)] if hb else [],
                              "rev": [" ".join(w["text"] for w in rev)] if rev else [],
                              "hb_x0": hb[0]["x0"] if hb else None,
                              **{k: amts.get(k) for k in COLS}})
            elif items and (hb or rev):
                it = items[-1]
                if hb:
                    it["hb"].append(" ".join(w["text"] for w in hb))
                    if it["hb_x0"] is None:
                        it["hb_x0"] = hb[0]["x0"]
                if rev:
                    it["rev"].append(" ".join(w["text"] for w in rev))
    # Foreign-assisted projects print the project as a heading and its money as fund rows (GOP, Loan
    # Proceeds) below it: mark those rows as funds of the heading, and the heading as the project.
    FUND = ("GOP", "GOP Counterpart", "Loan Proceeds", "Grant Proceeds")
    for i, it in enumerate(items):
        it["fund_of"] = None
        if join(it["hb"]) in FUND:
            j = i - 1
            while j >= 0 and join(items[j]["hb"]) in FUND:
                j -= 1
            head = items[j]
            hx = head["hb_x0"] if head["hb_x0"] is not None else head["x0"]
            if j >= 0 and hx is not None and hx < PROJECT_X and not re.search(r"office$", join(head["hb"]), re.I):
                it["fund_of"] = j
                head["fap_project"] = True
            else:
                it["fund_total"] = True  # all foreign-assisted projects' GOP / loan money, under the office
    # Context: headings form a stack by indent; projects take the stack as their path.
    stack = []
    out = []
    section = None if layout != "cr" else "OPERATIONS"   # the committee report's annex lists projects only
    for it in items:
        name = join(it["hb"])
        if layout != "cr" and name.upper() in SECTIONS:
            section = name.upper()
            stack = []
        rev = join(it["rev"])
        x0 = it["hb_x0"] if it["hb_x0"] is not None else it["x0"]
        is_project = (x0 is not None and x0 >= PROJECT_X or not it["hb"]) and it["fund_of"] is None \
            and not it.get("fund_total") \
            or it.get("fap_project")
        coords = [c for c in it["hb"] + it["rev"] if COORD.match(c)]
        rec = {
            "pdf_page": it["pdf_page"], "hb_page": it["hb_page"], "x0": round(x0, 1) if x0 is not None else None,
            "hb_title": strip_coords(it["hb"]), "senate_title": strip_coords(it["rev"]),
            "hb_coords": [c for c in it["hb"] if COORD.match(c)], "senate_coords": [c for c in it["rev"] if COORD.match(c)],
            **{k: it[k] for k in COLS},
        }
        if layout != "cr":
            rec["section"] = section
        if section != "OPERATIONS":
            rec["kind"] = "support"
            rec["path"] = []
        elif it.get("fund_total"):
            rec["kind"] = "fund_total"
            rec["path"] = [s["name"] for s in stack]
        elif it["fund_of"] is not None:
            rec["kind"] = "fund"
            rec["path"] = [s["name"] for s in stack]
        elif is_project:
            rec["kind"] = "project"
            if it.get("fap_project"):
                rec["hb_title"] = re.sub(r"^[a-z]\.\s*", "", rec["hb_title"])
                while stack and stack[-1]["x0"] >= x0 - 0.5:
                    stack.pop()
            rec["path"] = [s["name"] for s in stack]
            rec["office"] = next((s["name"] for s in reversed(stack) if s["kind"] == "office"), None)
            rec["region"] = next((s["name"] for s in reversed(stack) if s["kind"] == "region"), None)
        else:
            while stack and stack[-1]["x0"] >= x0 - 0.5:
                stack.pop()
            kind = heading_kind(name, x0)
            stack.append({"x0": x0, "name": name, "kind": kind})
            rec["kind"] = kind
            rec["path"] = [s["name"] for s in stack[:-1]]
        out.append(rec)
    json.dump(out, open(out_path, "w"), indent=1, ensure_ascii=False)
    print(f"{len(out)} rows ({sum(r['kind'] == 'project' for r in out)} projects) -> {out_path}", file=sys.stderr)


def join(lines):
    return re.sub(r"\s+", " ", " ".join(lines)).strip()


def strip_coords(lines):
    return join([l for l in lines if not COORD.match(l)])


if __name__ == "__main__":
    main(*sys.argv[1:4])
