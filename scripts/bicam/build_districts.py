"""The bicam district pages' data (/bicam/2027/districts): data/bicam/2027/districts.json.

Jason, 2026-12-23: "Let's add the districts pages". The pages mirror the Senate's (scripts/senate-cr/build_districts.py)
and the House bill's district pages: they read the House district index (data/hgab/2027/districts.json: offices,
districts, representatives, tiers) beside this file, which adds the bicameral conference committee report for each DPWH
office:

- Each office's projects are the bicam DPWH rows (programs/dpwh/projects.parquet, build_programs.py) under the label the
  House bill lists for it (the office's 2027 hgab3 `matched_label`), as the Senate's and the bicam leaderboards join them.
  A row's House bill id comes through the Senate list (`senate_id` → the Senate list's `house_id`). The lines the House
  pages hold out of every district (office changed between the NEP and the House bill; no office) are held out here too,
  so each office's House figure equals the House index's `fy2027.hgab3_php` to the peso (checked).
- Per office: House bill, Senate and bicam amounts; what the bicam did with each project, against the House bill
  (`STATUSES`: unchanged, restored from House (put_back: the Senate removed it, the bicam restores it), raised, reduced,
  left out (the Senate removed it, the bicam doesn't restore it), removed by the bicam (bicam_removed: the Senate kept it);
  and the projects the House bill doesn't have: Senate insertions kept or dropped, new in the report, NEP projects
  restored); the House insertions (the House index's rule: comparison traces house_only_candidate, fuzzy_candidate,
  ambiguous) kept and not kept; its largest projects restored, left out, removed by the bicam and new.
- `residual`: the budget on no district card, as the House index splits it (Central Office, regional offices, offices we
  could not place, office change, no office); it ties out to the program and the program to report.json.
- `regions`: each region's offices counted once. `placed`: the bicam report's projects placed in a legislative district.
  A House bill project sits where the House bill's cards place it (data/hgab/2027/locations.json: the place its title
  names, or an office that serves only that district); a project the House bill doesn't have (Senate-added, new in the
  report, NEP restored, and the Senate's dropped insertions) is placed when its office serves only one district. A House
  bill project its cards hold back for a review (its title names a district its office doesn't serve) is placed there
  when the bicam report lists it under an office that serves that district (relink-2027.json `office`, e.g. the Guimbal
  building the House bill printed under the Capiz 2nd office and the report under Iloilo 1st's); it is split by its House
  office like the office cards, and left out of the check against the House split, which holds it back. Each
  district splits as the House bill's cards split it: by the office that lists the project (`by_office`: own, other_deo,
  central, regional) and by how it was placed (`by_basis`: title_psgc, deo_to_leg); each adds up to the district's
  figures, and the House bill amounts match the House split's.

Integer pesos; the build stops on any check that fails.

Usage: build_districts.py [--out data/bicam/2027] [--hgab data/hgab/2027] [--senate data/senate/2027]
"""
import argparse
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

import duckdb

HELD_TRACES = ("house_only_candidate", "fuzzy_candidate", "ambiguous")
# Against the House bill: its projects (unchanged, put_back, raised, reduced, left_out, bicam_removed), then the projects it
# doesn't have. Jason, 2026-12-24: "Let's change "put back" to "restored from house" if it was restored from house", and
# left out is "cut by Senate from House, not restored in Bicam"; the House bill projects the Senate kept and the bicam
# removes are their own status (bicam_removed).
STATUSES = ("unchanged", "put_back", "raised", "reduced", "left_out", "bicam_removed", "senate_kept", "report_only", "nep_put_back",
            "senate_dropped")
# The House bill's own projects (locations.json places them); the rest are the projects the House bill doesn't have.
HOUSE_STATUSES = STATUSES[:6]
ADDED_STATUSES = ("senate_kept", "report_only", "nep_put_back")
TOP = 8


def ensure(ok, msg):
    if not ok:
        raise SystemExit(f"build_districts: {msg}")


def tally():
    return {"rows": 0, "house_php": 0, "senate_php": 0, "bicam_php": 0}


def add(t, r):
    t["rows"] += 1
    for k in ("house_php", "senate_php", "bicam_php"):
        t[k] += int(r[k])


def status_of(r):
    """What the bicam did with a project, against the House bill."""
    if r["has_house"]:
        if not r["has_bicam"]:
            # Left out: the Senate removed it and the bicam doesn't restore it; bicam_removed: the Senate kept it.
            return {"stays_removed": "left_out", "removed": "bicam_removed"}.get(r["move"])
        if r["move"] == "put_back":
            return "put_back"
        return "raised" if r["bicam_php"] > r["house_php"] else "reduced" if r["bicam_php"] < r["house_php"] else "unchanged"
    return {"kept_insertion": "senate_kept", "insertion_new_amount": "senate_kept", "added": "report_only",
            "put_back_nep": "nep_put_back", "removed": "senate_dropped"}.get(r["move"])


def office_block():
    return {
        "rows": 0, "house_php": 0, "senate_php": 0, "bicam_php": 0,
        "status": {s: tally() for s in STATUSES},
        # House insertions: not kept (left out or removed by the bicam, at House amounts) and kept (at the bicam's).
        "inserted": {"rows": 0, "house_php": 0, "left_rows": 0, "left_php": 0, "kept_rows": 0, "kept_php": 0},
        "top_put_back": [], "top_left_out": [], "top_bicam_removed": [], "top_new": [],
    }


def put(b, r, inserted):
    add(b, r)
    add(b["status"][r["st"]], r)
    if inserted:
        i = b["inserted"]
        i["rows"] += 1
        i["house_php"] += int(r["house_php"])
        if r["st"] in ("left_out", "bicam_removed"):
            i["left_rows"] += 1
            i["left_php"] += int(r["house_php"])
        else:
            i["kept_rows"] += 1
            i["kept_php"] += int(r["bicam_php"])


def top(rows, key):
    return [[r["id"], r["title"], int(r[key])] for r in sorted(rows, key=lambda r: (-r[key], r["id"]))[:TOP]]


# A placed project's office, as the House bill's Legislative Districts cards split them (scripts/build-hgab-locations.ts):
# the district's own office (its office group), another district office, the Central Office, a regional office.
PLACED_OFFICES = ("own", "other_deo", "central", "regional")
# How it was placed: the place its title names, or an office that serves only that district.
PLACED_BASES = ("title_psgc", "deo_to_leg")


def office_components(D):
    """Offices and districts joined by who serves whom (the House build's office groups): one id per group."""
    ledger = [o for o in D["offices"].values() if o.get("kind") != "regional_group"]
    cards = {d["id"] for d in D["districts"]}
    parent = {}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    for o in ledger:
        parent["o:" + o["id"]] = "o:" + o["id"]
    for d in D["districts"]:
        parent["d:" + d["id"]] = "d:" + d["id"]
    for o in ledger:
        for i in o.get("district_ids") or []:
            if i in cards:
                union("o:" + o["id"], "d:" + i)
    for d in D["districts"]:
        for i in d.get("office_ids") or []:
            if "o:" + i in parent:
                union("d:" + d["id"], "o:" + i)
    of_label = {}
    for o in ledger:
        if not o.get("fy2027"):
            continue
        lab = next((y.get("matched_label") for y in o.get("years", []) if y.get("fy") == 2027 and y.get("stage") == "hgab3" and y.get("matched_label")), None)
        if lab:
            of_label[lab] = find("o:" + o["id"])
    return of_label, {d: find("d:" + d) for d in cards}


NOT_PLACED = ("house", "added_shared", "added_central", "added_regional", "added_other")


def load_rows(data, hgab, senate):
    """The bicam DPWH rows (no NEP-only lines), each with its House bill line, that line's office, and a status against the
    House bill (`st`). Shared with build_leaderboard.py, whose legislative-district boards rank the same placed rows."""
    senate_key = json.load(open(f"{senate}/versions.json"))["current"]
    rows = duckdb.sql(f"""
        SELECT b.id, b.move, b.office, coalesce(b.hb_title, b.title) title,
               b.house_php IS NOT NULL has_house, b.bicam_php IS NOT NULL has_bicam,
               coalesce(b.house_php, 0) house_php, coalesce(b.senate_php, 0) senate_php, coalesce(b.bicam_php, 0) bicam_php,
               s.house_id, h.trace, h.office house_office, h.office_kind house_office_kind
        FROM '{data}/programs/dpwh/projects.parquet' b
        LEFT JOIN '{senate}/{senate_key}/dpwh/projects.parquet' s ON s.id = b.senate_id
        LEFT JOIN '{hgab}/dpwh/projects.parquet' h ON h.id = s.house_id
        WHERE b.move != 'nep_only'""").df()
    rows["st"] = [status_of(r) for r in rows.to_dict("records")]
    # The office the bicam report lists a relinked House or Senate project under, where it differs (relink-2027.json `office`).
    relinks = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "relink-2027.json")))["lines"]
    report_office = {x["item"]: x["office"] for x in relinks if x.get("office")}
    ensure(set(report_office) <= set(rows.id), f"relink offices on projects not in the program: {sorted(set(report_office) - set(rows.id))[:3]}")
    rows["report_office"] = rows.id.map(report_office)
    ensure(rows.st.notna().all(), f"rows with no status: {rows[rows.st.isna()].move.unique().tolist()}")
    ensure((rows.has_house == rows.house_id.notna()).all(), "a row with a House bill amount has no House bill id, or the reverse")
    ensure(rows[rows.has_house].trace.notna().all(), "a House bill row is not in the House bill's project list")
    return rows


def placement_context(D, L):
    """What placing needs: the House bill's placed lines (locations.json), the office groups and their districts, and the
    lines held out of every office group (changed office, no office)."""
    group_of_label, group_of_district = office_components(D)
    districts_of_group = {}
    for d, g in group_of_district.items():
        districts_of_group.setdefault(g, []).append(d)
    return {
        "line_of": {x["id"]: x for x in L["lines"] if x.get("district")},
        # Lines the House bill's cards hold back though their title names a district (`target`), and the rows `place` puts
        # there because the bicam report lists them under an office that serves it.
        "held_of": {x["id"]: x for x in L["lines"] if not x.get("district") and x.get("target")},
        "by_report": set(),
        "group_of_label": group_of_label, "group_of_district": group_of_district, "districts_of_group": districts_of_group,
        "out_of_groups": set(D["office_change"]["row_ids"]) | set(D["no_office"]["row_ids"]),
    }


def place(rows, ctx):
    """Each row's legislative district, as the Legislative Districts list places it.

    A House bill project sits where the House bill's cards place it (locations.json: by the place its title names, whoever
    carries it out, or by an office that serves only that district; the lines the House holds back for a review stay off
    the cards). A project the House bill doesn't have is placed by its office when that office serves only one district
    (its office group has one district); one under a shared office, a regional office or the Central Office is not placed
    (we don't read its title). The slot is the office that lists it, by the House build's rule (its own office group unless
    the line changed office or has none, else the Central Office, a regional office or another district office).

    A House bill project the cards hold back is placed where its title names when the bicam report lists it under an office
    that serves that district (`report_office`, from relink-2027.json); its id goes in ctx["by_report"].

    Returns ({row id: (district, basis, slot)}, {row id: why not placed}), `why` one of NOT_PLACED."""
    line_of, gl, gd, dg = ctx["line_of"], ctx["group_of_label"], ctx["group_of_district"], ctx["districts_of_group"]
    where, why = {}, {}
    for r in rows.to_dict("records"):
        house_id = r["house_id"] if isinstance(r["house_id"], str) else None
        if house_id:
            x = line_of.get(house_id)
            if not x:
                y, ro = ctx["held_of"].get(house_id), r.get("report_office")
                if (isinstance(ro, str) and y and y.get("basis") == "title_psgc" and y["target"] in gd
                        and gl.get(ro) is not None and gl.get(ro) == gd[y["target"]]):
                    x = {"district": y["target"], "basis": "title_psgc"}
                    ctx["by_report"].add(r["id"])
                else:
                    why[r["id"]] = "house"
                    continue
            d, basis = x["district"], x["basis"]
            ho = r["house_office"]
            group = None if (house_id in ctx["out_of_groups"] or not isinstance(ho, str) or not ho) else gl.get(ho)
            slot = ("own" if group is not None and group == gd[d]
                    else "central" if r["house_office_kind"] == "Central Office"
                    else "regional" if r["house_office_kind"] == "Regional offices" else "other_deo")
            ensure(basis in PLACED_BASES, f"{house_id}: placed by {basis}")
        else:
            ensure(r["st"] in ADDED_STATUSES + ("senate_dropped",), f"{r['id']}: no House bill line but status {r['st']}")
            group = gl.get(r["office"] or "")
            lone = dg.get(group, []) if group is not None else []
            if len(lone) != 1:
                why[r["id"]] = ("added_central" if r["office"] == "Central Office" else "added_regional" if r["office"] and "Regional Office" in r["office"]
                                else "added_shared" if group is not None else "added_other")
                continue
            d, basis, slot = lone[0], "deo_to_leg", "own"
        where[r["id"]] = (d, basis, slot)
    return where, why


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/bicam/2027")
    ap.add_argument("--hgab", default="data/hgab/2027")
    ap.add_argument("--senate", default="data/senate/2027")
    args = ap.parse_args()
    data, hgab = args.out, args.hgab
    D = json.load(open(f"{hgab}/districts.json"))
    offices = D["offices"]
    label_of = {oid: next((y.get("matched_label") for y in o.get("years", []) if y.get("stage") == "hgab3" and y.get("fy") == 2027), None)
                for oid, o in offices.items()}
    office_of_label = {}
    for oid, lab in label_of.items():
        if lab:
            ensure(lab not in office_of_label, f"office label {lab} on two offices")
            office_of_label[lab] = oid
    held = {"office_change": set(D["office_change"]["row_ids"]), "no_office": set(D["no_office"]["row_ids"])}

    rows = load_rows(data, hgab, args.senate)

    by_office = {oid: office_block() for oid in offices}
    kept = {oid: {"put_back": [], "left_out": [], "bicam_removed": [], "new": []} for oid in offices}
    residual = {k: tally() for k in ("central_office", "regional_offices", "unmatched", "office_change", "no_office")}
    unmatched_labels = set()
    for r in rows.to_dict("records"):
        hid = r["house_id"]
        if hid in held["office_change"]:
            add(residual["office_change"], r)
            continue
        if hid in held["no_office"]:
            add(residual["no_office"], r)
            continue
        oid = office_of_label.get(r["office"] or "")
        if oid:
            put(by_office[oid], r, r["trace"] in HELD_TRACES)
            if r["st"] in ("put_back", "left_out", "bicam_removed"):
                kept[oid][r["st"]].append(r)
            elif r["st"] in ("senate_kept", "report_only", "nep_put_back"):
                kept[oid]["new"].append(r)
        elif r["office"] == "Central Office":
            add(residual["central_office"], r)
        elif r["office"] and "Regional Office" in r["office"]:
            add(residual["regional_offices"], r)
        else:
            add(residual["unmatched"], r)
            unmatched_labels.add(r["office"] or "")
    for oid, k in kept.items():
        b = by_office[oid]
        b["top_put_back"] = top(k["put_back"], "bicam_php")
        b["top_left_out"] = top(k["left_out"], "house_php")
        b["top_bicam_removed"] = top(k["bicam_removed"], "house_php")
        b["top_new"] = top(k["new"], "bicam_php")

    # Each office's House figure is the House index's, to the peso.
    off = [oid for oid, o in offices.items() if by_office[oid]["house_php"] != (o.get("fy2027") or {}).get("hgab3_php", 0)]
    ensure(not off, f"{len(off)} offices' House figure differs from districts.json: {off[:3]}")
    h27 = next(x for x in D["residual"] if x["fy"] == 2027 and x["stage"] == "hgab3")
    deo = {k: sum(b[k] for b in by_office.values()) for k in ("rows", "house_php", "senate_php", "bicam_php")}
    for k in ("central_office", "regional_offices", "unmatched", "office_change", "no_office"):
        ensure(residual[k]["house_php"] == h27[f"{k}_php"], f"residual {k}: House {residual[k]['house_php']} != districts.json {h27[f'{k}_php']}")
    ensure(deo["house_php"] == h27["deo_php"], f"offices' House {deo['house_php']} != districts.json deo {h27['deo_php']}")
    total = {k: deo[k] + sum(x[k] for x in residual.values()) for k in ("rows", "house_php", "senate_php", "bicam_php")}
    rep = json.load(open(f"{data}/report.json"))["programs"]["dpwh"]
    ensure(total["house_php"] == h27["total_php"] == rep["house"] and total["bicam_php"] == rep["bicam"],
           f"offices + residual ({total['house_php']:,}, {total['bicam_php']:,}) != the program ({rep['house']:,}, {rep['bicam']:,})")

    # Regions: each office once, in its region (the House page's region table).
    regions = {}
    for oid, o in offices.items():
        reg = regions.setdefault(o["region"], {"offices": 0, "districts": set(), "rows": 0, "house_php": 0, "senate_php": 0, "bicam_php": 0,
                                               "put_back_rows": 0, "put_back_php": 0, "left_out_rows": 0, "left_out_php": 0,
                                               "bicam_removed_rows": 0, "bicam_removed_php": 0})
        b = by_office[oid]
        reg["offices"] += 1
        reg["districts"].update(o.get("district_ids", []))
        for k in ("rows", "house_php", "senate_php", "bicam_php"):
            reg[k] += b[k]
        reg["put_back_rows"] += b["status"]["put_back"]["rows"]
        reg["put_back_php"] += b["status"]["put_back"]["bicam_php"]
        reg["left_out_rows"] += b["status"]["left_out"]["rows"]
        reg["left_out_php"] += b["status"]["left_out"]["house_php"]
        reg["bicam_removed_rows"] += b["status"]["bicam_removed"]["rows"]
        reg["bicam_removed_php"] += b["status"]["bicam_removed"]["house_php"]
    regions = {k: {**v, "districts": len(v["districts"])} for k, v in regions.items()}
    ensure(sum(v["house_php"] for v in regions.values()) == deo["house_php"], "regions do not add up to the offices")
    ensure(sum(v["bicam_php"] for v in regions.values()) == deo["bicam_php"], "regions do not add up to the offices (bicam)")

    # The bicam report's projects placed in a legislative district, for the Legislative Districts view (`place`), each
    # district split by office and by basis. The House bill amounts are checked against the House split, to the peso.
    L = json.load(open(f"{hgab}/locations.json"))
    ctx = placement_context(D, L)
    line_of, group_of_label, districts_of_group, out_of_groups = ctx["line_of"], ctx["group_of_label"], ctx["districts_of_group"], ctx["out_of_groups"]
    where, why = place(rows, ctx)
    placed = {}
    not_placed = {k: tally() for k in NOT_PLACED}
    for r in rows.to_dict("records"):
        if r["id"] not in where:
            add(not_placed[why[r["id"]]], r)
            continue
        d, basis, slot = where[r["id"]]
        p = placed.setdefault(d, {"rows": 0, "house_php": 0, "senate_php": 0, "bicam_php": 0, "put_back_rows": 0, "put_back_php": 0,
                                  "left_out_rows": 0, "left_out_php": 0, "bicam_removed_rows": 0, "bicam_removed_php": 0,
                                  "added_rows": 0, "added_php": 0,
                                  "status": {s: tally() for s in STATUSES},
                                  "by_office": {k: tally() for k in PLACED_OFFICES}, "by_basis": {k: tally() for k in PLACED_BASES}})
        add(p, r)
        add(p["status"][r["st"]], r)
        add(p["by_office"][slot], r)
        add(p["by_basis"][basis], r)
        if r["st"] == "put_back":
            p["put_back_rows"] += 1
            p["put_back_php"] += int(r["bicam_php"])
        elif r["st"] == "left_out":
            p["left_out_rows"] += 1
            p["left_out_php"] += int(r["house_php"])
        elif r["st"] == "bicam_removed":
            p["bicam_removed_rows"] += 1
            p["bicam_removed_php"] += int(r["house_php"])
        elif r["st"] in ADDED_STATUSES:
            p["added_rows"] += 1
            p["added_php"] += int(r["bicam_php"])
    known = {d["id"] for d in D["districts"]}
    ensure(set(placed) <= known, f"placed districts not in districts.json: {sorted(set(placed) - known)[:3]}")
    for d, p in placed.items():
        for k in ("rows", "house_php", "senate_php", "bicam_php"):
            ensure(sum(t[k] for t in p["status"].values()) == p[k], f"{d}: placed statuses do not add up ({k})")
            ensure(sum(t[k] for t in p["by_office"].values()) == p[k], f"{d}: placed offices do not add up ({k})")
            ensure(sum(t[k] for t in p["by_basis"].values()) == p[k], f"{d}: placed bases do not add up ({k})")
    # Every project is placed once or counted as not placed: together they are the program.
    for k in ("rows", "house_php", "senate_php", "bicam_php"):
        ensure(sum(p[k] for p in placed.values()) + sum(t[k] for t in not_placed.values()) == total[k],
               f"placed + not placed ({k}) != the program")
    # A district whose office serves only it has that office's whole bicam amount under "own", less the office's House bill
    # projects the House bill's cards place in another district or hold back for a review (a line that changed office or
    # has none is on no office card). Checked, to the peso.
    house_elsewhere = {}
    for r in rows.to_dict("records"):
        house_id = r["house_id"] if isinstance(r["house_id"], str) else None
        oid = office_of_label.get(r["office"] or "")
        if house_id and oid and house_id not in out_of_groups and (house_id not in line_of or line_of[house_id]["district"] not in districts_of_group.get(group_of_label.get(r["office"]), [])):
            house_elsewhere[oid] = house_elsewhere.get(oid, 0) + int(r["bicam_php"])
    lone_checked = 0
    for oid, o in offices.items():
        g = group_of_label.get(label_of.get(oid) or "")
        ds = districts_of_group.get(g, []) if g is not None else []
        if len(ds) != 1 or sum(1 for x in offices if group_of_label.get(label_of.get(x) or "") == g) != 1:
            continue
        own = placed.get(ds[0], {}).get("by_office", {}).get("own", {}).get("bicam_php", 0)
        ensure(own == by_office[oid]["bicam_php"] - house_elsewhere.get(oid, 0),
               f"{ds[0]}: own office {own:,} != {oid} {by_office[oid]['bicam_php']:,} less placed elsewhere {house_elsewhere.get(oid, 0):,}")
        lone_checked += 1
    # The House bill amounts split exactly as the House bill's cards split them (its rows also count NEP-only lines), less
    # the projects placed by the bicam report's office, which the House bill's cards hold back.
    by_report = {}
    for r in rows.to_dict("records"):
        if r["id"] in ctx["by_report"]:
            d, basis, slot = where[r["id"]]
            a = by_report.setdefault(d, {})
            a[slot] = a.get(slot, 0) + int(r["house_php"])
            a[basis] = a.get(basis, 0) + int(r["house_php"])
    house_split = {x["district"]: x for x in L["districts"]}
    for d, p in placed.items():
        h = house_split.get(d)
        ensure(h is not None, f"{d}: placed here but not in the House split")
        a = by_report.get(d, {})
        for k in PLACED_OFFICES:
            ensure(p["by_office"][k]["house_php"] - a.get(k, 0) == h["by_office"][k]["house_php"], f"{d}: {k} House {p['by_office'][k]['house_php']:,} != the House split {h['by_office'][k]['house_php']:,}")
        for k in PLACED_BASES:
            ensure(p["by_basis"][k]["house_php"] - a.get(k, 0) == h["by_basis"][k]["house_php"], f"{d}: placed by {k} House {p['by_basis'][k]['house_php']:,} != the House split {h['by_basis'][k]['house_php']:,}")

    try:
        commit = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    except Exception:
        commit = None
    out = {
        "schema": 1,
        "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source_commit": commit,
        "house_districts_built_at": D.get("built_at"),
        "statuses": list(STATUSES),
        "offices": by_office,
        "deo": deo,
        "residual": residual,
        "unmatched_labels": sorted(unmatched_labels),
        "total": total,
        "regions": regions,
        "placed": placed,
        "not_placed": not_placed,
        "checks": [
            "Each office's House bill figure equals the House district index's (fy2027.hgab3_php), to the peso.",
            "The budget on no card splits as the House index splits it for the House bill: Central Office, regional offices, offices not placed, office change, no office.",
            "Offices plus the budget on no card equal the DPWH program in the House bill and in the bicam report (report.json).",
            "Every project has one status against the House bill.",
            "Placed plus not placed equal the program; the House bill amounts placed in each district equal the House split's (less the House bill projects the bicam report lists under an office serving the district their title names, which the House split holds back).",
            "A district whose office serves only it has that office's bicam amount under its own office, less the office's House bill projects placed in another district or held back.",
        ],
    }
    with open(f"{data}/districts.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    b = lambda v: f"₱{v / 1e9:.1f}B"  # noqa: E731
    print(f"districts: {len(by_office)} offices, House {b(deo['house_php'])} → bicam {b(deo['bicam_php'])} on cards; "
          f"on no card House {b(total['house_php'] - deo['house_php'])} → bicam {b(total['bicam_php'] - deo['bicam_php'])}; "
          f"{len(placed)} districts with placed projects ("
          + ", ".join(f"{k} {sum(p['by_office'][k]['rows'] for p in placed.values()):,} projects ₱{sum(p['by_office'][k]['bicam_php'] for p in placed.values()) / 1e9:.1f}B bicam"
                      for k in PLACED_OFFICES) + "); "
          + f"added and placed {sum(p['added_rows'] for p in placed.values()):,} projects {b(sum(p['added_php'] for p in placed.values()))}; "
          + "not placed: " + ", ".join(f"{k} {t['rows']:,} {b(t['bicam_php'])}" for k, t in not_placed.items())
          + f"; {len(ctx['by_report'])} held-back House bill projects placed by the report's office"
          + f"; {lone_checked} lone offices checked", file=sys.stderr)


if __name__ == "__main__":
    main()
