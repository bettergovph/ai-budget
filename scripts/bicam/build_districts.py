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
  (`STATUSES`: unchanged, put back after the Senate removed it, raised, reduced, left out; and the projects the House bill
  doesn't have: Senate insertions kept or dropped, new in the report, NEP projects put back); the House insertions (the
  House index's rule: comparison traces house_only_candidate, fuzzy_candidate, ambiguous) kept and left out; its largest
  projects put back, left out and new.
- `residual`: the budget on no district card, as the House index splits it (Central Office, regional offices, offices we
  could not place, office change, no office); it ties out to the program and the program to report.json.
- `regions`: each region's offices counted once. `placed`: House bill projects placed in a legislative district
  (data/hgab/2027/locations.json), each district's split by who carries them out (`by_office`: its district office or
  the Central Office; the two add up to the district's figures).

Integer pesos; the build stops on any check that fails.

Usage: build_districts.py [--out data/bicam/2027] [--hgab data/hgab/2027] [--senate data/senate/2027]
"""
import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone

import duckdb

HELD_TRACES = ("house_only_candidate", "fuzzy_candidate", "ambiguous")
# Against the House bill: its projects (unchanged, put_back, raised, reduced, left_out), then the projects it doesn't have.
STATUSES = ("unchanged", "put_back", "raised", "reduced", "left_out", "senate_kept", "report_only", "nep_put_back", "senate_dropped")
# The House bill's own projects: the only ones placed in a legislative district (locations.json lists House bill lines).
HOUSE_STATUSES = STATUSES[:5]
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
            return "left_out"
        if r["move"] == "put_back":
            return "put_back"
        return "raised" if r["bicam_php"] > r["house_php"] else "reduced" if r["bicam_php"] < r["house_php"] else "unchanged"
    return {"kept_insertion": "senate_kept", "insertion_new_amount": "senate_kept", "added": "report_only",
            "put_back_nep": "nep_put_back", "removed": "senate_dropped"}.get(r["move"])


def office_block():
    return {
        "rows": 0, "house_php": 0, "senate_php": 0, "bicam_php": 0,
        "status": {s: tally() for s in STATUSES},
        # House insertions: left out (at House amounts) and kept (at the bicam's).
        "inserted": {"rows": 0, "house_php": 0, "left_rows": 0, "left_php": 0, "kept_rows": 0, "kept_php": 0},
        "top_put_back": [], "top_left_out": [], "top_new": [],
    }


def put(b, r, inserted):
    add(b, r)
    add(b["status"][r["st"]], r)
    if inserted:
        i = b["inserted"]
        i["rows"] += 1
        i["house_php"] += int(r["house_php"])
        if r["st"] == "left_out":
            i["left_rows"] += 1
            i["left_php"] += int(r["house_php"])
        else:
            i["kept_rows"] += 1
            i["kept_php"] += int(r["bicam_php"])


def top(rows, key):
    return [[r["id"], r["title"], int(r[key])] for r in sorted(rows, key=lambda r: (-r[key], r["id"]))[:TOP]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/bicam/2027")
    ap.add_argument("--hgab", default="data/hgab/2027")
    ap.add_argument("--senate", default="data/senate/2027")
    args = ap.parse_args()
    data, hgab = args.out, args.hgab
    senate_key = json.load(open(f"{args.senate}/versions.json"))["current"]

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

    rows = duckdb.sql(f"""
        SELECT b.id, b.move, b.office, coalesce(b.hb_title, b.title) title,
               b.house_php IS NOT NULL has_house, b.bicam_php IS NOT NULL has_bicam,
               coalesce(b.house_php, 0) house_php, coalesce(b.senate_php, 0) senate_php, coalesce(b.bicam_php, 0) bicam_php,
               s.house_id, h.trace
        FROM '{data}/programs/dpwh/projects.parquet' b
        LEFT JOIN '{args.senate}/{senate_key}/dpwh/projects.parquet' s ON s.id = b.senate_id
        LEFT JOIN '{hgab}/dpwh/projects.parquet' h ON h.id = s.house_id
        WHERE b.move != 'nep_only'""").df()
    rows["st"] = [status_of(r) for r in rows.to_dict("records")]
    ensure(rows.st.notna().all(), f"rows with no status: {rows[rows.st.isna()].move.unique().tolist()}")
    ensure((rows.has_house == rows.house_id.notna()).all(), "a row with a House bill amount has no House bill id, or the reverse")
    ensure(rows[rows.has_house].trace.notna().all(), "a House bill row is not in the House bill's project list")

    by_office = {oid: office_block() for oid in offices}
    kept = {oid: {"put_back": [], "left_out": [], "new": []} for oid in offices}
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
            if r["st"] in ("put_back", "left_out"):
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
                                               "put_back_rows": 0, "put_back_php": 0, "left_out_rows": 0, "left_out_php": 0})
        b = by_office[oid]
        reg["offices"] += 1
        reg["districts"].update(o.get("district_ids", []))
        for k in ("rows", "house_php", "senate_php", "bicam_php"):
            reg[k] += b[k]
        reg["put_back_rows"] += b["status"]["put_back"]["rows"]
        reg["put_back_php"] += b["status"]["put_back"]["bicam_php"]
        reg["left_out_rows"] += b["status"]["left_out"]["rows"]
        reg["left_out_php"] += b["status"]["left_out"]["house_php"]
    regions = {k: {**v, "districts": len(v["districts"])} for k, v in regions.items()}
    ensure(sum(v["house_php"] for v in regions.values()) == deo["house_php"], "regions do not add up to the offices")
    ensure(sum(v["bicam_php"] for v in regions.values()) == deo["bicam_php"], "regions do not add up to the offices (bicam)")

    # House bill projects placed in a legislative district (locations.json), for the Legislative Districts view. A project
    # is placed by the place its title names, whoever carries it out, so a district's projects split by office: its district
    # office (any DEO, `deo`) or the Central Office (`central`). No regional office project is placed (checked below).
    L = json.load(open(f"{hgab}/locations.json"))
    dist_of = {x["id"]: x["district"] for x in L["lines"] if x.get("district")}
    placed = {}
    for r in rows.to_dict("records"):
        d = dist_of.get(r["house_id"]) if r["house_id"] else None
        if not d:
            continue
        p = placed.setdefault(d, {"rows": 0, "house_php": 0, "senate_php": 0, "bicam_php": 0, "put_back_rows": 0, "put_back_php": 0,
                                  "left_out_rows": 0, "left_out_php": 0, "status": {s: tally() for s in HOUSE_STATUSES},
                                  "by_office": {"deo": tally(), "central": tally()}})
        ensure(not (r["office"] and "Regional Office" in r["office"]), f"a regional office project is placed in {d}: give it its own column")
        add(p, r)
        add(p["status"][r["st"]], r)
        add(p["by_office"]["central" if r["office"] == "Central Office" else "deo"], r)
        if r["st"] == "put_back":
            p["put_back_rows"] += 1
            p["put_back_php"] += int(r["bicam_php"])
        elif r["st"] == "left_out":
            p["left_out_rows"] += 1
            p["left_out_php"] += int(r["house_php"])
    known = {d["id"] for d in D["districts"]}
    ensure(set(placed) <= known, f"placed districts not in districts.json: {sorted(set(placed) - known)[:3]}")
    for d, p in placed.items():
        for k in ("rows", "house_php", "senate_php", "bicam_php"):
            ensure(sum(t[k] for t in p["status"].values()) == p[k], f"{d}: placed statuses do not add up ({k})")
            ensure(sum(t[k] for t in p["by_office"].values()) == p[k], f"{d}: placed district office + Central Office do not add up ({k})")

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
        "checks": [
            "Each office's House bill figure equals the House district index's (fy2027.hgab3_php), to the peso.",
            "The budget on no card splits as the House index splits it for the House bill: Central Office, regional offices, offices not placed, office change, no office.",
            "Offices plus the budget on no card equal the DPWH program in the House bill and in the bicam report (report.json).",
            "Every project has one status against the House bill.",
        ],
    }
    with open(f"{data}/districts.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    b = lambda v: f"₱{v / 1e9:.1f}B"  # noqa: E731
    print(f"districts: {len(by_office)} offices, House {b(deo['house_php'])} → bicam {b(deo['bicam_php'])} on cards; "
          f"on no card House {b(total['house_php'] - deo['house_php'])} → bicam {b(total['bicam_php'] - deo['bicam_php'])}; "
          f"{len(placed)} districts with placed projects ("
          + ", ".join(f"{k} {sum(p['by_office'][k]['rows'] for p in placed.values()):,} projects ₱{sum(p['by_office'][k]['bicam_php'] for p in placed.values()) / 1e9:.1f}B bicam"
                      for k in ("deo", "central")) + ")", file=sys.stderr)


if __name__ == "__main__":
    main()
