"""Double appropriations in DPWH: data/senate/2027/compare/double-appropriations.json and .csv, for
/senate/2027/double-appropriations (Jason, 2026-12-14: "give me perhaps a page of those 50 pairs and mark the ones doubled
and the ones that were resolved and their state so the public will see the explanation. We also need to indicate at what
stage it became a duplicate if it's NEP, House, Senate so we know who caused it").

The pairs are the Center for National Budget's list "Double Appropriations - NEP 2027, GAB 2" (DPWH, pp. 53-56), mapped by
hand to our rows in double_appropriations_pairs.json. For every pair this reads each line's amount at each stage from the
latest Senate version's DPWH projects (<key>/dpwh/projects.parquet: NEP, House bill and Senate amounts and pages), then:

  origin  the first stage where two of the pair's lines both carry budget: nep, house or senate (who made it double)
  status  where it ends in the latest Senate version:
            still          two or more lines still carry budget
            named_apart    both still carry budget, but the Senate reworded them to name different sites (set by hand)
            senate_cut_one the House had two, the Senate cut all but one
            senate_merged  the House had two, the Senate left one line carrying (more than) their budget, or inserted one
            senate_cut_all the House had two or more, the Senate cut every line
            house_merged   the NEP had two, the House kept one line carrying their combined amount (whatever the Senate did next)
            house_dropped  the NEP had two, the House kept one, or none (whatever the Senate did next)

A line that the Senate's DPWH annex doesn't print keeps its House amount (the annex lists only amended lines; its printed
subtotals carry the rest at House amounts), so `listed` false means kept as is.

Pages: the parquet's are PDF pages. The CNB list cites printed pages: NEP Vol. II-B prints PDF page - 4, the House bill's
Vol. I-C (3rd reading) PDF page - 8; Senate Annex A-5 pages are PDF pages. The JSON carries PDF pages and the offsets.

Checks (the build stops on a failure): every row exists and is a DPWH row; every pair is double at some stage; the lines'
totals equal the totals the CNB list prints for its NEP (₱586,000,000), House (₱1,669,133,000) and Senate
(₱204,000,000) columns, over the pairs it lists in each.

Usage: build_double_appropriations.py <site dir (data/senate/2027)>
"""
import csv
import json
import math
import os
import re
import sys
from datetime import datetime, timezone

import pyarrow.parquet as pq

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from versions import BY_KEY  # noqa: E402

NEP_DOC, NEP_OFFSET = "nep2027-vol-iib", 4
HOUSE_DOC, HOUSE_OFFSET = "hb10858-3r-vol-ic", 8
# The CNB list's columns: which of its pairs each column lists, and the total it prints.
LIST_COLUMNS = {"nep": (range(1, 16), 586_000_000), "house": (range(13, 45), 1_669_133_000), "senate": (range(45, 51), 204_000_000)}


def ensure(ok, msg):
    if not ok:
        raise SystemExit(f"build_double_appropriations: {msg}")


COORD = re.compile(r'(\d{1,3}\.\d{4,})\s*°?\s*[NnEe]?\s*,?\s*(\d{1,3}\.\d{4,})')


def coords(t):
    """The first latitude/longitude a title prints, either order, within the Philippines."""
    for a, b in COORD.findall(t or ""):
        a, b = float(a), float(b)
        lat, lon = (a, b) if a < 25 else (b, a)
        if 4 < lat < 22 and 115 < lon < 128:
            return lat, lon
    return None


def metres(p, q):
    x = math.radians(q[1] - p[1]) * math.cos(math.radians((p[0] + q[0]) / 2))
    return 6371000 * math.hypot(x, math.radians(q[0] - p[0]))


def pos(v):
    return v is not None and v > 0


def main(site):
    vs = json.load(open(f"{site}/versions.json"))
    key = vs["current"]
    ver = BY_KEY[key]
    a5 = next(d["key"] for d in ver["docs"] if d["role"] == "dpwh")
    rows = {r["id"]: r for r in pq.read_table(f"{site}/{key}/dpwh/projects.parquet").to_pylist()}
    cfg = json.load(open(os.path.join(here, "double_appropriations_pairs.json")))
    checks = []

    pairs = []
    for p in cfg["pairs"]:
        lines = []
        for spec in p["lines"]:
            r = rows.get(spec["id"])
            ensure(r is not None, f"pair {p['n']}: no row {spec['id']} in {key}/dpwh/projects.parquet")
            own = "house_php" in spec  # one of two House lines our project list merges into one row
            status = spec["status"] if own else r["status"]
            line = {
                "id": r["id"],
                "record": r["status"] != "nep_only",
                "title": spec["title"] if own else (r["hb_title"] or r["title"]),
                "senate_title": None if own or not r["renamed"] else r["title"],
                "office": r["office"],
                "nep_php": spec["nep_php"] if own else r["nep_php"],
                "nep_page": spec.get("nep_pdf_page") if own else r["nep_page"],
                "house_php": spec["house_php"] if own else r["house_php"],
                "house_page": spec["house_pdf_page"] if own else r["house_page"],
                "senate_php": None if status == "nep_only" else (spec["senate_php"] if own else r["senate_php"]),
                "senate_page": spec["senate_pdf_page"] if own else (r["senate_page"] if r["listed"] else None),
                "senate_status": status,
                "listed": bool(spec["senate_pdf_page"]) if own else bool(r["listed"]),
                "merged_row": own,
            }
            lines.append(line)

        stage = {}
        for s in ("nep", "house", "senate"):
            on = [l for l in lines if pos(l[f"{s}_php"])]
            stage[s] = {"n": len(on), "php": sum(l[f"{s}_php"] for l in on)}
        origin = next((s for s in ("nep", "house", "senate") if stage[s]["n"] >= 2), None)
        ensure(origin, f"pair {p['n']} ({p['name']}) is never double: {stage}")

        sn, hn = stage["senate"]["n"], stage["house"]["n"]
        # Where it stopped being double: the House (a NEP pair it left with one line, whatever the Senate did next) or the Senate.
        if sn >= 2:
            status = "named_apart" if p.get("named_apart") else "still"
        elif hn <= 1 and origin == "nep":
            kept = [l for l in lines if pos(l["house_php"])]
            status = "house_merged" if kept and kept[0]["house_php"] == sum(l["nep_php"] or 0 for l in lines) else "house_dropped"
        elif sn == 0:
            status = "senate_cut_all"
        else:
            left = next(l for l in lines if pos(l["senate_php"]))
            merged = left["senate_status"] == "added" or left["senate_php"] > (left["house_php"] or 0)
            status = "senate_merged" if merged else "senate_cut_one"
        ensure(not p.get("named_apart") or sn >= 2, f"pair {p['n']}: named_apart but not funded twice")

        # How far apart the lines' printed coordinates are (the Senate's wording first), when two or more lines print them.
        pts = [(coords(l["senate_title"]) or coords(l["title"]), bool(coords(l["senate_title"]))) for l in lines if l["senate_status"] != "nep_only"]
        pts = [(c, fs) for c, fs in pts if c]
        gap = round(max(metres(a[0], b[0]) for i, a in enumerate(pts) for b in pts[i + 1:])) if len(pts) >= 2 else None
        pair_lines = [l for l in lines if l["senate_status"] != "added" or origin == "senate"]
        smaller = min(l["senate_php"] for l in lines if pos(l["senate_php"])) if status in ("still", "named_apart") else 0
        pairs.append({
            "n": p["n"], "source": p.get("source", "cnb"), "match": p.get("match"), "poster_page": p["poster_page"], "name": p["name"], "note": p.get("note"),
            "origin": origin, "status": status, "stages": stage, "smaller_php": smaller,
            "coords_m": gap, "coords_from_senate": any(fs for _, fs in pts) if gap is not None else None,
            "lines": lines, "pair_lines": len(pair_lines),
        })

    # The CNB list's printed column totals, over the pairs it lists in each column (the poster's two lines of each pair).
    for col, (ns, total) in LIST_COLUMNS.items():
        got = 0
        for pr in pairs:
            if pr["source"] != "cnb" or pr["n"] not in ns:
                continue
            for l in pr["lines"]:
                if col != "senate" and l["senate_status"] == "added":
                    continue
                got += l[f"{col}_php"] or 0
        ensure(got == total, f"the {col} column adds up to {got:,}, the CNB list prints {total:,}")
        checks.append(f"The {col.upper() if col == 'nep' else col.capitalize()} column of the CNB list adds up to its printed total, ₱{total:,}.")

    still = [p for p in pairs if p["status"] == "still"]
    by_status = {}
    for p in pairs:
        by_status[p["status"]] = by_status.get(p["status"], 0) + 1
    by_origin = {o: {"n": sum(1 for p in pairs if p["origin"] == o), "still": sum(1 for p in still if p["origin"] == o),
                     **{src: sum(1 for p in pairs if p["origin"] == o and p["source"] == src) for src in ("cnb", "bettergov")}} for o in ("nep", "house", "senate")}
    by_source = {src: {"n": sum(1 for p in pairs if p["source"] == src), "still": sum(1 for p in still if p["source"] == src)} for src in ("cnb", "bettergov")}
    checks.append(f"{len(pairs)} pairs, every one funded twice at some stage.")
    ensure(by_source["cnb"]["n"] == 50, f"{by_source['cnb']['n']} CNB pairs, expected 50")

    data = {
        "version": key, "built": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": cfg["source"],
        "docs": {"nep": {"key": NEP_DOC, "offset": NEP_OFFSET}, "house": {"key": HOUSE_DOC, "offset": HOUSE_OFFSET}, "senate": {"key": a5, "offset": 0}},
        "summary": {
            "pairs": len(pairs), "by_status": by_status, "by_origin": by_origin, "by_source": by_source,
            "still": {"n": len(still), "php": sum(p["stages"]["senate"]["php"] for p in still), "smaller_php": sum(p["smaller_php"] for p in still)},
        },
        "pairs": pairs, "checks": checks,
    }
    os.makedirs(f"{site}/compare", exist_ok=True)
    json.dump(data, open(f"{site}/compare/double-appropriations.json", "w"), ensure_ascii=False, indent=1)
    with open(f"{site}/compare/double-appropriations.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["pair", "source", "match", "cnb_page", "pair_name", "started_in", "senate_result", "line_id", "office", "title", "senate_title",
                    "nep_php", "nep_printed_page", "nep_pdf_page", "house_php", "house_printed_page", "house_pdf_page",
                    f"{key}_php", f"{key}_status", f"{key}_annex_a5_page"])
        for p in pairs:
            for l in p["lines"]:
                w.writerow([p["n"], p["source"], "; ".join(p["match"] or []), p["poster_page"] or "", p["name"], p["origin"], p["status"], l["id"], l["office"], l["title"], l["senate_title"] or "",
                            l["nep_php"] or "", (l["nep_page"] - NEP_OFFSET) if l["nep_page"] else "", l["nep_page"] or "",
                            l["house_php"] or "", (l["house_page"] - HOUSE_OFFSET) if l["house_page"] else "", l["house_page"] or "",
                            "" if l["senate_php"] is None else l["senate_php"], l["senate_status"], l["senate_page"] or ""])
    print(f"double appropriations ({key}): {by_status}; origin {by_origin}; still {data['summary']['still']}")


if __name__ == "__main__":
    main(sys.argv[1])
