"""Join Annex A-2 (HFEP facilities in the Senate committee report) to our House bill HFEP rows.

Annex A-2 is the committee's net change to HFEP (it equals the +P5.49B net change on the HFEP line in
Annex A), listed by facility and component (infrastructure, medical equipment, motor vehicle). Each
facility-component amount is either added to a House row for the same facility and component, or is a
facility the House bill does not fund.

Usage: map_hfep.py <annex_a2_hfep.json> <hfep projects.parquet> <out.csv>
match: same_name   House row with the same facility name (letters and digits) and component; the annex's "RHU",
                   "SHC" and "BHS" spelled out, and its province dropped from a name that carries it ("Dauis, Bohol
                   Super Health Center" is the House bill's "Dauis Super Health Center")
       similar     House row in the same region, same component, same category (1. Primary Care Facilities,
                   2. LGU Hospitals, ...), distinctive name words (not "District Hospital" etc.) >= 88 similar,
                   same kind of facility (hospital / RHU / health center)
       checked     a House row named another way, paired by hand (SAME_FACILITY), each checked against the committee
                   report, whose line for the facility is the House amount plus the Senate's
       new         no House row for that facility and component

2026-12-28: the place is the region as regions.py reads it (the annex writes "National Capital Region", "Negros Island
Region", "Region IV-B"; the House data "NCR", "NIR", "MIMAROPA", so `similar` found nothing in those regions), and a
similar name must be in the same category: the annex's "Northwestern Cagayan District Hospital" (an LGU hospital) is
not the House bill's "Northwestern Cagayan General Hospital" (a DOH hospital), nor is its "Halfway House" line for
Eversley Childs Sanitarium the hospital's own. The committee report prints each of them as a line of its own.
"""
import csv
import json
import os
import re
import sys

import duckdb
from rapidfuzz import fuzz

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from regions import canon_region  # noqa: E402

COMP = {"infrastructure": "Infrastructure", "medical_equipment": "Medical equipment", "motor_vehicle": "Motor vehicle"}


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


GENERIC = re.compile(r"\b(district|provincial|general|memorial|medical|center|centre|hospital|community|municipal|"
                     r"health|unit|rural|super|barangay|station|primary|care|facility|polyclinic|infirmary|and|of|the)\b",
                     re.I)


ABBREV = [(r"\bsta\b", "santa"), (r"\bsto\b", "santo")]
SPELL = [(r"\bRHU\b", "Rural Health Unit"), (r"\bSHC\b", "Super Health Center"), (r"\bBHS\b", "Barangay Health Station")]
# Facilities the annex names another way than the House bill, paired by hand (2026-12-28): (annex name, region,
# component) -> House title. Each checked against the committee report, whose line is the House amount plus the
# Senate's: Sta. Rosa City Community Hospital, medical equipment ₱30M + ₱20M = ₱50M (Vol I-B p. 1190); Lanao del
# Norte Provincial Hospital - Baroy, infrastructure ₱1.75M + ₱50M = ₱51.75M (p. 1194).
SAME_FACILITY = {
    ("Santa Rosa Community Hospital", "Region IV-A", "Medical equipment"): "Sta. Rosa City Community Hospital",
    ("Lanao del Norte Provincial Hospital", "Region X", "Infrastructure"): "Lanao del Norte Provincial Hospital - Baroy",
}


def spelled(name, province=None):
    """The name with the annex's abbreviations spelled out and ", <province>" dropped."""
    for a, b in SPELL:
        name = re.sub(a, b, name or "")
    if province:
        name = re.sub(r",\s*" + re.escape(province) + r"\b", "", name, flags=re.I)
    return name


def distinct(s):
    t = re.sub(r"\s+", " ", GENERIC.sub(" ", re.sub(r"[^\w\s]", " ", s or ""))).strip().lower()
    for a, b in ABBREV:
        t = re.sub(a, b, t)
    return t


def category(s):
    """The category number the annex and the House data both start with ("2. LGU Hospitals", "2.a. ...")."""
    m = re.match(r"\s*(\d+)\.", s or "")
    return m.group(1) if m else None


def ftype(s):
    s = (s or "").lower()
    for t, words in (("hospital", ("hospital", "sanitarium", "medical center")), ("rhu", ("rural health", "rhu")),
                     ("health center", ("health center", "health station", "bhs", "shc", "pcf", "primary care"))):
        if any(w in s for w in words):
            return t
    return "other"


def region_key(s):
    return canon_region(s) or ""


def main(annex, parquet, out):
    rows = [r for r in json.load(open(annex)) if r["kind"] == "facility"]
    con = duckdb.connect()
    hb = [dict(zip(("id", "title", "region", "pap", "php", "program"), h)) for h in con.execute(
        f"select id, title, region, pap, hgab3_php, program from '{parquet}' where hgab3_php is not null").fetchall()]
    out_rows = []
    stats = {}
    for r in rows:
        for comp, label in COMP.items():
            amt = r[comp]
            if not amt:
                continue
            cands = [h for h in hb if h["pap"] == label]
            same = [h for h in cands if norm(h["title"]) == norm(r["name"])] or \
                [h for h in cands if norm(spelled(h["title"])) in (norm(spelled(r["name"])), norm(spelled(r["name"], r["province"])))]
            hand = SAME_FACILITY.get((r["name"], region_key(r["region"]), label))
            how, h = None, None
            if same:
                same.sort(key=lambda h: region_key(h["region"]) != region_key(r["region"]))
                how, h = "same_name", same[0]
            elif hand:
                h = next(h for h in cands if h["title"] == hand and region_key(h["region"]) == region_key(r["region"]))
                how = "checked"
            elif distinct(r["name"]):
                sc = sorted(((fuzz.ratio(distinct(r["name"]), distinct(h["title"])), h) for h in cands
                             if region_key(h["region"]) == region_key(r["region"]) and ftype(h["title"]) == ftype(r["name"])
                             and category(h["program"]) == category(r["category"])), key=lambda t: -t[0])
                if sc and sc[0][0] >= 88:
                    how, h = "similar", sc[0][1]
            how = how or "new"
            stats[how] = stats.get(how, 0) + 1
            out_rows.append({
                "senate_pdf_page": r["pdf_page"], "category": r["category"], "subcategory": r["subcategory"],
                "region": r["region"], "province": r["province"], "facility": r["name"], "component": label,
                "senate_change_php": amt, "match": how,
                "hgab_id": h["id"] if h else "", "hgab_title": h["title"] if h else "",
                "hgab_php": h["php"] if h else "", "senate_php": (h["php"] if h else 0) + amt,
            })
    with open(out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(out_rows[0]))
        w.writeheader()
        w.writerows(out_rows)
    print(stats, f"{len(out_rows)} facility-components, net {sum(r['senate_change_php'] for r in out_rows):,}",
          file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:4])
