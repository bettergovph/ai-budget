"""The Senate version ($SENATE_VERSION: committee report, second reading, ...) of every House bill project in our
four program datasets.

For each program (dpwh, fmr, nia, hfep) writes <out>/<program>_senate.csv: one row per House bill project
in data/hgab/2027/<program>/projects.parquet (keyed by our `id`), plus one row per Senate insertion.
A House project the Senate annex does not list is unchanged (the annexes list every changed or renamed row).

  status       unchanged | renamed | cut (to zero) | reduced | raised | added (Senate-only row) | folded (HFEP: a
               placeholder keeping a published row's place, hfep-row-order-2027.json; build_site.py skips it)
  hb_php       House bill (3rd reading) amount, from our data
  senate_php   committee report amount
  senate_title the committee report's name (its "Revised Project Name" / description), else the House name
  replaces_id  for a Senate insertion that revises a cut House row (FMR), that row's id

Each file's Senate total is checked against the annex's printed committee-report total.
Usage: build_versions.py <senate-cr out dir> <data/hgab/2027> <out dir>
"""
import csv
import json
import os
import sys

import duckdb

sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from pairs import rename_pairs  # noqa: E402
from regions import canon_region  # noqa: E402

from versions import get as version  # noqa: E402

# Printed totals of the four annexes (pesos), House bill and Senate, for the version being built ($SENATE_VERSION).
EXPECT = version()["expect"]
# The HFEP rows' published order (their ids are their places): hfep-row-order-2027.json.
HFEP_ORDER = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hfep-row-order-2027.json"))).get(version()["key"])


def hfep_key(e):
    return f"{e['senate_pdf_page']}|{e['senate_title']}|{e['pap']}|{e['senate_php']}"


def pin_hfep(extra):
    """The Senate's own HFEP rows in their published order: one now read as a House row's change leaves a `folded`
    placeholder in its place; one no longer read as a House row's comes after them, in the annex's order."""
    if not HFEP_ORDER:
        return extra
    by = {hfep_key(e): e for e in extra}
    out = []
    for k in HFEP_ORDER:
        if k in by:
            out.append(by.pop(k))
        else:
            page, title, pap, php = k.split("|")
            out.append({"id": "", "hb_title": "", "senate_title": title, "region": "", "office": "", "program": "",
                        "pap": pap, "hb_php": 0, "senate_php": 0, "replaces_id": "", "senate_pdf_page": page,
                        "match": "folded", "_folded": True})
    late = [e for e in extra if hfep_key(e) in by]
    print(f"  hfep: {sum(1 for e in out if e.get('_folded'))} published rows folded into House rows (placeholders); "
          f"{len(late)} rows after them: {[e['senate_title'] for e in late]}", file=sys.stderr)
    return out + late


def status(hb, sv, renamed):
    if hb is None or hb == 0:
        return "added"
    if sv == 0:
        return "cut"
    if sv < hb:
        return "reduced"
    if sv > hb:
        return "raised"
    return "renamed" if renamed else "unchanged"


def main(src, hgab, out):
    con = duckdb.connect()
    summary = {}
    for prog, mapped in (("dpwh", "annex_a4_mapped.csv"), ("fmr", "annex_a1_fmr_mapped.csv"),
                         ("nia", "annex_a3_nia_mapped.csv"), ("hfep", "annex_a2_hfep_mapped.csv")):
        hb = con.execute(f"""select id, title, region, office, program, pap, hgab3_php
                             from '{hgab}/{prog}/projects.parquet' where hgab3_php is not null""").fetchall()
        rows = {h[0]: {"id": h[0], "hb_title": h[1], "region": h[2] or "", "office": h[3] or "", "program": h[4] or "",
                       "pap": h[5] or "", "hb_php": h[6], "senate_php": h[6], "senate_title": h[1],
                       "status": "unchanged", "replaces_id": "", "senate_pdf_page": "", "match": ""} for h in hb}
        extra = []
        sen = list(csv.DictReader(open(f"{src}/{mapped}")))
        if prog == "hfep":
            for r in sen:
                i = r["hgab_id"]
                if i:
                    x = rows[i]
                    x["senate_php"] += int(r["senate_change_php"])
                    x["senate_pdf_page"], x["match"] = r["senate_pdf_page"], r["match"]
                else:
                    extra.append({"id": "", "hb_title": "", "region": r["region"], "office": r["province"],
                                  "program": r["category"], "pap": r["component"], "hb_php": 0,
                                  "senate_php": int(r["senate_change_php"]), "senate_title": r["facility"],
                                  "replaces_id": "", "senate_pdf_page": r["senate_pdf_page"], "match": "new"})
        else:
            split = {}
            for r in sen:
                i = r["hgab_id"]
                if i and r["match"] == "house_row_split":
                    split.setdefault(i, []).append(r)
                    continue
                if i:
                    x = rows[i]
                    x["senate_php"] = int(r["senate_php"] or 0)
                    # Matched only by a unique amount: the annex prints this title twice over itself, so it reads as
                    # garbage; the House name stands (the report doesn't rename it legibly).
                    x["senate_title"] = x["hb_title"] if r["match"] == "amount_unique" else (r["senate_title"] or x["hb_title"])
                    x["senate_pdf_page"], x["match"] = r["senate_pdf_page"], r["match"]
                    # NIA's House rows carry no region (the House bill lists them by sub-program); the annex prints
                    # each under its region.
                    if not x["region"] and r.get("region"):
                        x["region"] = r["region"]
                    x["_renamed"] = r.get("renamed") == "1" and r["match"] != "amount_unique"
                elif r["match"] in ("new",) or not int(r.get("hb_php") or 0):
                    extra.append({"id": "", "hb_title": "", "region": r.get("region", ""), "office": r.get("office", "") or r.get("province", ""),
                                  "program": "", "pap": "", "hb_php": 0, "senate_php": int(r["senate_php"] or 0),
                                  "senate_title": r["senate_title"], "replaces_id": r.get("replaces_hgab_id", ""),
                                  "senate_pdf_page": r["senate_pdf_page"], "match": "new"})
                else:
                    print(f"  {prog}: unmatched Senate row left out: {r['hb_title'][:80]}", file=sys.stderr)
            for i, parts in split.items():  # one House row of ours = several printed lines
                x = rows[i]
                x["senate_php"] = sum(int(p["senate_php"] or 0) for p in parts)
                x["senate_pdf_page"], x["match"] = parts[0]["senate_pdf_page"], "house_row_split"
        for x in rows.values():
            x["status"] = status(x["hb_php"], x["senate_php"], x.pop("_renamed", False))
        if prog in ("fmr", "nia"):
            # The annex prints a corrected House project as a removal plus an insertion: pair them back, so the
            # project reads as renamed (or raised / reduced) under the Senate's name, not removed and inserted.
            removed = [x for x in rows.values() if x["status"] == "cut"]
            at = {x["id"]: j for j, x in enumerate(removed)}
            pairs = rename_pairs(extra, removed, region=lambda r: canon_region(r["region"]),
                                 title_a=lambda r: r["senate_title"], title_b=lambda r: r["hb_title"],
                                 amount_a=lambda r: r["senate_php"], amount_b=lambda r: r["hb_php"],
                                 linked=lambda i: at.get(extra[i]["replaces_id"]))
            for i, j, sc in pairs:
                e, x = extra[i], removed[j]
                x.update(senate_php=e["senate_php"], senate_title=e["senate_title"], senate_pdf_page=e["senate_pdf_page"],
                         match="rename_pair")
                x["status"] = status(x["hb_php"], x["senate_php"], True)
            gone = {i for i, _, _ in pairs}
            extra = [e for i, e in enumerate(extra) if i not in gone]
            print(f"  {prog}: {len(pairs)} insertions paired with the removed House project they rename", file=sys.stderr)
        if prog == "hfep":
            extra = pin_hfep(extra)
        for x in extra:
            x["status"] = "folded" if x.pop("_folded", False) else "added"
        allrows = list(rows.values()) + extra
        hb_total = sum(x["hb_php"] or 0 for x in allrows)
        sv_total = sum(x["senate_php"] or 0 for x in allrows)
        want_hb, want_sv = EXPECT[prog]
        ok = hb_total == want_hb and sv_total == want_sv
        counts = {}
        for x in allrows:
            if x["status"] != "folded":
                counts[x["status"]] = counts.get(x["status"], 0) + 1
        summary[prog] = {"house_php": hb_total, "senate_php": sv_total, "rows": sum(counts.values()), "status": counts,
                         "matches_annex_totals": ok}
        print(f"{prog}: House {hb_total:,} (annex {want_hb:,}), Senate {sv_total:,} (annex {want_sv:,}) "
              f"{'OK' if ok else 'MISMATCH'}; {counts}", file=sys.stderr)
        cols = ["id", "status", "hb_title", "senate_title", "region", "office", "program", "pap", "hb_php",
                "senate_php", "replaces_id", "match", "senate_pdf_page"]
        with open(f"{out}/{prog}_senate.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
            w.writeheader()
            w.writerows(allrows)
    json.dump(summary, open(f"{out}/programs_summary.json", "w"), indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:4])
