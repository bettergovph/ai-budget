"""The bicam leaderboards' data (/bicam/2027/leaderboard): data/bicam/2027/leaderboard.json.

Jason, 2026-12-23: "Merge 162. Then let's work on the leaderboards". The boards follow the Senate leaderboards
(scripts/senate-cr/build_leaderboard.py) with the bicameral conference committee report (ratified 2026-12-23) as the
last version:

- DPWH boards rank the House leaderboard's groups of district engineering offices and the legislative districts they
  serve (one district = Lone, several = Shared; a shared office is never split), with the same people. Each office's
  projects are the bicam DPWH rows (programs/dpwh/projects.parquet, build_programs.py) under the label the House bill
  lists for it (districts.json, the office's 2027 hgab3 `matched_label`). Rows under no ranked office (Central Office,
  regional offices) are carried as `outside`, never ranked.
- Whole-bill boards rank departments and agencies (overview.json, the General Summary) and budget items (activities:
  a line's amounts added up across its places, as the executive report does, so a move from the Central Office to the
  regions reads as the small net change it is) by the bicam's change: the committee report's amount minus the House
  bill's. DPWH has its own boards and is left out of the items. No offices, districts or people.

Every row carries its NEP, House bill, Senate and bicam amounts (the share images print all four). The file has
LeaderboardData's shape (entries, regions, totals, whole_bill) so the House board pieces can draw it; each entry and
region also carries a `bicam` block. Integer pesos; null is "no figure".

Usage: build_leaderboard.py [--out data/bicam/2027] [--hgab data/hgab/2027]
"""
import argparse
import glob
import json
import os
import re
import subprocess
import sys
from collections import OrderedDict
from datetime import datetime, timezone
from urllib.parse import quote

import duckdb
import pandas as pd

ROOT = "/bicam/2027"
DPWH = "department-of-public-works-and-highways"
UNPROG = "unprogrammed-appropriations"
# The NEP proposes ₱111,984,494,000 in unprogrammed appropriations; the NEP data has no unprogrammed lines (as in the
# Senate build), so without this the department would read as "NEP ₱0".
UNPROGRAMMED_NEP = 111_984_494_000

SMALL = {"of", "the", "and", "for", "in", "on", "to", "a", "an", "at", "by", "or"}
ACRONYM = {"DPWH", "DSWD", "DOH", "DA", "DOTR", "DEPED", "DILG", "SUCS", "AFP", "NEDA", "DICT", "DOST", "DTI", "DOE", "DENR",
           "DOLE", "DFA", "DOF", "DBM", "DOJ", "DND", "DAR", "DHSUD", "DMW", "DOT", "PCO", "OVP", "COA", "CSC", "CHR", "LGUS", "II"}


def title(s):
    """The General Summary's capitals in title case, keeping acronyms."""
    if not s or s != s.upper():
        return s
    out = []
    for i, w in enumerate(s.lower().split()):
        bare = w.strip(",.()").upper()
        out.append(w.upper() if bare in ACRONYM else w if i and w in SMALL else w[:1].upper() + w[1:])
    return " ".join(out)


def pct(delta, base):
    return round(delta / base * 100, 2) if base else None


# ---------------------------------------------------------------------------------------------------------------------
# DPWH offices
# ---------------------------------------------------------------------------------------------------------------------

def block(rows):
    """The bicam figures of a set of DPWH project rows (the program list's moves, build_programs.py):

    - in the bicam: rows with a bicam amount (`projects`, `bicam_php`); change = bicam − House bill.
    - put_back: projects the Senate removed (or only the NEP had) that the bicam puts back, at the bicam's amount.
    - left_out: House bill projects with no bicam amount (the Senate removed them and the bicam kept them out, or the
      bicam removed them), at the House bill's amount.
    - senate_kept / senate_dropped: projects the Senate inserted (no House bill line), kept at the bicam's amount or
      dropped (at the Senate's).
    - report_only: projects only the committee report lists.
    - inserted_*: House bill projects with no NEP line (candidate House insertions), kept or left out.
    - raised / reduced: projects in both the House bill and the bicam at a higher or lower amount (the difference).
    """
    h = rows[rows.house_php.notna()]
    b = rows[rows.bicam_php.notna()]
    house, bicam = int(h.house_php.sum()), int(b.bicam_php.sum())
    pb = rows[rows.move.isin(["put_back", "put_back_nep"])]
    left = h[h.bicam_php.isna()]
    sk = rows[rows.house_php.isna() & rows.senate_php.notna() & rows.bicam_php.notna()]
    sd = rows[rows.house_php.isna() & rows.senate_php.notna() & rows.bicam_php.isna()]
    rep = rows[rows.move == "added"]
    ins = h[h.nep_php.isna()]
    ins_kept, ins_left = ins[ins.bicam_php.notna()], ins[ins.bicam_php.isna()]
    both = h[h.bicam_php.notna()]
    up, down = both[both.bicam_php > both.house_php], both[both.bicam_php < both.house_php]
    return {
        "projects": len(b), "house_rows": len(h),
        "nep_php": int(rows.nep_php.fillna(0).sum()) if rows.nep_php.notna().any() else None,
        "house_php": house, "senate_php": int(rows.senate_php.fillna(0).sum()), "bicam_php": bicam,
        "change_php": bicam - house, "change_pct": pct(bicam - house, house),
        "put_back_php": int(pb.bicam_php.sum()), "put_back_rows": len(pb),
        "left_out_php": int(left.house_php.sum()), "left_out_rows": len(left),
        "senate_kept_php": int(sk.bicam_php.sum()), "senate_kept_rows": len(sk),
        "senate_dropped_php": int(sd.senate_php.sum()), "senate_dropped_rows": len(sd),
        "report_only_php": int(rep.bicam_php.sum()), "report_only_rows": len(rep),
        "inserted_php": int(ins.house_php.sum()), "inserted_rows": len(ins),
        "inserted_kept_php": int(ins_kept.bicam_php.sum()), "inserted_kept_rows": len(ins_kept),
        "inserted_left_php": int(ins_left.house_php.sum()), "inserted_left_rows": len(ins_left),
        "raised_php": int((up.bicam_php - up.house_php).sum()), "raised_rows": len(up),
        "reduced_php": int((down.bicam_php - down.house_php).sum()), "reduced_rows": len(down),
    }


def bicam_href(href):
    """A House bill district page's address, on the bicam's district pages (/bicam/2027/districts/<id>)."""
    return href.replace("/hgab/2027/districts/", f"{ROOT}/districts/", 1) if href and href.startswith("/hgab/2027/districts/") else href


# ---------------------------------------------------------------------------------------------------------------------
# Whole bill: budget items
# ---------------------------------------------------------------------------------------------------------------------
# A line's name, from its headings (scripts/bicam/report-2027/build_report.py, line_name/split_path): the most specific
# heading (not the generic "REGULAR PROGRAMS › Operations"), with its fund source and expense class; the program above it
# and the place (region › office) apart.
GENERIC = {'REGULAR PROGRAMS', 'A. REGULAR PROGRAMS', 'Operations', 'General Administration and Support', 'Support to Operations',
           'Locally-Funded Project(s)', 'Locally - Funded Project(s)', 'PROJECT(S)', 'B. PROJECT(S)', 'PROJECTS',
           'Foreign-Assisted Project(s)', 'PURPOSE(S)'}
FUNDS = {'Loan Proceeds', 'GOP Counterpart', 'Grant Proceeds'}
PLACE = re.compile(r'^(National Capital Region|Cordillera Administrative Region|Region\b|Bangsamoro|Negros Island Region|Nationwide|Central Office$)|\((NCR|CAR|BARMM|NIR)\)')
CLASS = {'1': 'PS', '2': 'MOOE', '3': 'FinEx', '6': 'CO'}


def split_path(labels, e):
    """(the headings above the place, the place, fund source, expense class) of a line."""
    labs = list(labels)
    fund = labs.pop() if labs and labs[-1] in FUNDS else None
    k = next((i for i, x in enumerate(labs) if PLACE.search(x)), len(labs))
    cls = None if labels[:1] == ['PURPOSE(S)'] else CLASS.get(str(e))
    return labs[:k], labs[k:], fund, cls


def line_name(labels, e):
    above, where, fund, cls = split_path(labels, e)
    prog = [x for x in above if x not in GENERIC]
    name = title(re.sub(r'^\d+\.\s*', '', prog[-1]) if prog else (above or where or ['(no heading)'])[-1])
    extra = [x for x in (fund, cls) if x]
    return name + (f' ({", ".join(extra)})' if extra else ''), title(prog[-2]) if len(prog) > 1 else ''


def items(data):
    """Every budget line outside DPWH (department files d/*.json): its headings and four amounts. Projects ('t' items,
    DPWH) and the encoder's placeholders (u:, r:) are not lines."""
    out = []
    for f in sorted(glob.glob(f"{data}/d/*.json")):
        d = json.load(open(f))
        if d["id"] == DPWH:
            continue

        def walk(nodes, path, ag):
            for nd in nodes:
                p = path + [nd["l"]]
                for x in nd.get("x") or []:
                    if "t" in x or str(x.get("id", "")).startswith(("u:", "r:")):
                        continue
                    out.append({"dept": d["id"], "agency": ag, "labels": p, "e": x.get("e"), "id": x["id"],
                                "nep": x.get("n") or 0, "house": x.get("h") or 0, "senate": x.get("s") or 0, "bicam": x.get("b") or 0,
                                "gp": x.get("gp")})
                walk(nd.get("c") or [], p, ag)
        for ag in d["agencies"]:
            walk(ag.get("tree") or [], [], ag["name"])
    return out


def activities(lines):
    """Lines added up across their places: one budget item per (department, agency, headings above the place, fund, class)."""
    acts = OrderedDict()
    for it in lines:
        above, where, fund, cls = split_path(it["labels"], it["e"])
        # The Senate lists its support to foreign-assisted projects purpose by purpose ("A. DAR — …"); the House bill and
        # the report have one purpose, "3. Support to Foreign-Assisted Projects" (as build_report.py groups them).
        if it["dept"] == UNPROG and len(above) == 2 and re.match(r'^[A-Z]{1,2}\. [A-Z]+ — ', above[1]):
            above = ['PURPOSE(S)', '3. Support to Foreign-Assisted Projects']
        k = (it["dept"], it["agency"].lower(), tuple(above), fund, cls)
        a = acts.setdefault(k, {"lines": [], "places": set()})
        a["lines"].append(it)
        a["places"].add(" › ".join(where))
    return list(acts.values())


# ---------------------------------------------------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/bicam/2027")
    ap.add_argument("--hgab", default="data/hgab/2027")
    args = ap.parse_args()
    data, hgab = args.out, args.hgab

    house_lb = json.load(open(f"{hgab}/leaderboard.json"))
    districts = json.load(open(f"{hgab}/districts.json"))
    offices = districts["offices"].values() if isinstance(districts["offices"], dict) else districts["offices"]
    label_of = {o["id"]: next((y.get("matched_label") for y in o.get("years", []) if y.get("stage") == "hgab3" and y.get("fy") == 2027), None)
                for o in offices}
    rows = duckdb.sql(f"select id, move, office, region, nep_php, house_php, senate_php, bicam_php from '{data}/programs/dpwh/projects.parquet'").df()
    by_label = {lab: g for lab, g in rows.groupby(rows.office.fillna(""))}

    entries, subs, used = [], {}, set()
    for e in house_lb["entries"]:
        labels = [x for x in (label_of.get(o["id"]) for o in e["offices"]) if x]
        for x in labels:
            if x in used:
                raise SystemExit(f"office label {x} in two entries")
            used.add(x)
        sub = pd.concat([by_label[x] for x in labels if x in by_label]) if any(x in by_label for x in labels) else rows.iloc[0:0]
        subs[e["key"]] = sub
        # The office and its people link to the bicam district pages (/bicam/2027/districts/<id>), as the Senate's do.
        entries.append({**e, "href": bicam_href(e.get("href")), "people": [{**p, "href": bicam_href(p.get("href"))} for p in e.get("people", [])],
                        "bicam": block(sub)})

    inside = rows.office.fillna("").isin(used)
    outside = rows[~inside]
    central, other = outside[outside.office == "Central Office"], outside[outside.office != "Central Office"]
    all_block, out_block = block(rows), block(outside)
    # Every row is in one ranked entry or outside: the figures tie out to the whole program.
    for k in ("nep_php", "house_php", "senate_php", "bicam_php", "put_back_php", "left_out_php", "senate_kept_php", "report_only_php", "projects"):
        tie = sum(x["bicam"][k] or 0 for x in entries) + (out_block[k] or 0)
        if tie != (all_block[k] or 0):
            raise SystemExit(f"{k}: entries + outside {tie:,} != all {all_block[k]:,}")
    # And the program to the committee report's DPWH totals (report.json, from the enrolled bill).
    rep = json.load(open(f"{data}/report.json"))["programs"]["dpwh"]
    for k in ("house", "bicam", "nep"):
        if all_block[f"{k}_php"] != rep[k]:
            raise SystemExit(f"DPWH {k}: projects {all_block[f'{k}_php']:,} != report {rep[k]:,}")

    regions = []
    for reg in house_lb["regions"]:
        es = [x for x in house_lb["entries"] if x["region"] == reg["region"]]
        regions.append({**reg, "bicam": block(pd.concat([subs[x["key"]] for x in es])) if es else None})

    # ---- whole bill ----
    ov = json.load(open(f"{data}/overview.json"))
    dep_rows, agency_rows = [], []
    for d in ov["depts"]:
        href = f"{ROOT}/d/{d['id']}"
        nep, house, senate, bicam = d.get("nep"), d.get("house") or 0, d.get("senate") or 0, d.get("bicam") or 0
        if d["id"] == UNPROG and not nep:
            assert house == UNPROGRAMMED_NEP, f"unprogrammed appropriations: House bill {house:,}, NEP {UNPROGRAMMED_NEP:,}"
            nep = UNPROGRAMMED_NEP
        dep_rows.append({"label": title(d["name"]), "sub": f"General Summary, {d['roman']}", "nep_php": nep, "hgab3_php": house,
                         "senate_php": senate, "bicam_php": bicam, "delta_php": bicam - house, "delta_pct": pct(bicam - house, house), "href": href})
        ags = d.get("agencies") or []
        if sum(a["bicam"] for a in ags) != bicam or sum(a["house"] for a in ags) != house:
            raise SystemExit(f"{d['id']}: agencies do not add up to the department")
        for a in ags:
            ah, ab = a.get("house") or 0, a.get("bicam") or 0
            if not ah and not ab:
                continue  # nothing in either (the encoder's leftovers: a misspelt duplicate, "the rest of the Senate's change")
            anep = a.get("nep")
            if d["id"] == UNPROG and not anep:
                anep = UNPROGRAMMED_NEP
            agency_rows.append({"label": title(a["name"]), "sub": title(d["name"]), "nep_php": anep, "hgab3_php": ah,
                                "senate_php": a.get("senate") or 0, "bicam_php": ab, "delta_php": ab - ah, "delta_pct": pct(ab - ah, ah), "href": href})

    lines = items(data)
    acts = activities(lines)
    line_rows = []
    for a in acts:
        ls = a["lines"]
        h, s, b, n = (sum(x[k] for x in ls) for k in ("house", "senate", "bicam", "nep"))
        if b == h:
            continue
        top = max(ls, key=lambda x: abs(x["bicam"] - x["house"]))
        name, ctx = line_name(top["labels"], top["e"])
        dept = next(d for d in ov["depts"] if d["id"] == top["dept"])
        sub = [title(dept["name"])]
        if title(top["agency"]) != sub[0]:
            sub.append(title(top["agency"]))
        if ctx and ctx not in sub:
            sub.append(ctx)
        gp = top.get("gp")
        line_rows.append({"label": name, "sub": " · ".join(sub), "nep_php": n or None, "hgab3_php": h, "senate_php": s, "bicam_php": b,
                          "delta_php": b - h, "delta_pct": pct(b - h, h),
                          "href": f"{ROOT}/d/{top['dept']}?item={quote(top['id'], safe='')}",
                          "status": "bicam_new" if not h else None, "lines": len(ls),
                          "page": gp[1] if gp else None, "doc": gp[0] if gp else None})
    # The lines' changes add up to each department's (outside DPWH).
    chg = {}
    for it in lines:
        chg[it["dept"]] = chg.get(it["dept"], 0) + it["bicam"] - it["house"]
    bad = [d["id"] for d in ov["depts"] if d["id"] != DPWH and chg.get(d["id"], 0) != d["bicam"] - d["house"]]
    if bad:
        raise SystemExit(f"lines do not add up to the department's change: {bad}")

    try:
        commit = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
    except Exception:
        commit = ""
    out = {
        "schema": house_lb["schema"], "fiscal_year": 2027, "dataset": "dpwh", "version": "bicam",
        "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "source_commit": commit,
        "totals": {**house_lb["totals"], "bicam": {"all": all_block, "deo": block(rows[inside]), "central": block(central), "other": block(other)}},
        "entries": entries, "regions": regions,
        "credits": house_lb["credits"],
        "notes": [
            "Amounts belong to DPWH offices, not to people. The representative shown holds the legislative district’s seat in the 20th Congress.",
            "The bicam report changes amounts; it does not say why it puts back, removes or changes a project, or who asked for it.",
            "The NEP, the House bill, the Senate’s version and the bicam report are versions of one budget: compare them, never add them.",
            "Congress ratified the bicam report on 23 December 2026. It is not law until the President signs it, and the President may veto items.",
            "Under citizen review: confirm a figure on its page of the bicam report before you cite it.",
        ],
        "whole_bill": {"schema": 1, "built_at": ov.get("built_at"),
                       "scope": {"hgab3_php": sum(r["hgab3_php"] for r in dep_rows), "nep_php": sum(r["nep_php"] or 0 for r in dep_rows),
                                 "unprogrammed_php": 0, "line_groups": len(line_rows)},
                       "departments": dep_rows, "agencies": agency_rows, "lines": line_rows},
    }
    with open(f"{data}/leaderboard.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    t = all_block
    print(f"leaderboard: {len(entries)} office groups, {len(regions)} regions, {len(dep_rows)} departments, {len(agency_rows)} agencies, "
          f"{len(line_rows)} changed items (of {len(acts)}); DPWH bicam {t['bicam_php']:,} vs House {t['house_php']:,}; "
          f"put back {t['put_back_rows']:,} ({t['put_back_php']:,}), left out {t['left_out_rows']:,} ({t['left_out_php']:,}); "
          f"outside bicam {out_block['bicam_php']:,}", file=sys.stderr)


if __name__ == "__main__":
    main()
