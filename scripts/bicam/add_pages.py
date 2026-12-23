#!/usr/bin/env python3
"""The committee report's page on every line and project we matched to it (scripts/bicam/report-pages-2027.json).

Writes `gp`: [GAA document, PDF page] on each item the file names (lines in Volumes I-A and I-B; farm-to-market roads,
HFEP, NIA and DepEd's schools list in Volume I-B; DPWH projects in Volume I-C). An item that already has one (those
only the report has, from add_gaa.py) keeps it. The PDFs are on R2 at bicam/2027/pdf/<document>.pdf.
A project a relinked report line is (scripts/bicam/relink-2027.json: the report prints it in other words, or as several
lines) gets that line's page when it has none, and `gt`: the report's wording of it (one per relinked line, with
" — under <activity>" when the report prints it under another activity), with `gs`, the number of lines the report
prints it as, when it is split.
Checks that every id in the file is on an item the data has. Safe to run again.

Run by scripts/bicam/run.sh after add_final.py.
  python3 scripts/bicam/add_pages.py --out data/bicam/2027
"""
from __future__ import annotations

import argparse
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="data/bicam/2027")
ap.add_argument("--pages", default=os.path.join(HERE, "report-pages-2027.json"))
ap.add_argument("--relink", default=os.path.join(HERE, "relink-2027.json"))
args = ap.parse_args()
relink: dict[str, list[dict]] = {}
for r in (json.load(open(args.relink))["lines"] if os.path.exists(args.relink) else []):
    relink.setdefault(r["item"], []).append(r)

P = json.load(open(args.pages))
page: dict[str, list] = {}
for doc, m in P.items():
    if doc == "_":
        continue
    for i, p in m.items():
        page[i] = [doc, p]
used: set[str] = set()
added = kept = 0
seen_relink: set[str] = set()


def walk(nodes: list[dict]):
    for n in nodes:
        for x in n.get("x") or []:
            yield x
            yield from x.get("pj") or []
        yield from walk(n.get("c") or [])


for path in sorted(glob.glob(os.path.join(args.out, "d", "*.json"))):
    d = json.load(open(path))
    for a in d["agencies"]:
        for x in walk(a["tree"]):
            if x["id"] in page:
                used.add(x["id"])
                if x.get("gp"):
                    kept += 1
                else:
                    x["gp"] = page[x["id"]]
                    added += 1
            if x["id"] in relink:
                rs = relink[x["id"]]
                seen_relink.add(x["id"])
                if not x.get("gp"):
                    x["gp"] = rs[0]["gp"]
                    added += 1
                x["gt"] = [r["t"] + (f" — under {r['pap']}" if r.get("pap") else "") for r in rs]
                if any(r["kind"] == "split" for r in rs):
                    x["gs"] = len(rs) + 1
                else:
                    x.pop("gs", None)
    with open(path, "w") as f:
        f.write(json.dumps(d, ensure_ascii=False, separators=(",", ":")))

lost = sorted(set(relink) - seen_relink)
if lost:
    raise SystemExit(f"add_pages: relinked projects the data doesn't have: {lost[:5]}")
missing = sorted(set(page) - used)
if missing:
    raise SystemExit(f"add_pages: {len(missing)} pages for items the data doesn't have, e.g. {missing[:5]}")
# overview.json's department sizes
ov_path = os.path.join(args.out, "overview.json")
ov = json.load(open(ov_path))
for r in ov["depts"]:
    p = os.path.join(args.out, "d", f"{r['id']}.json")
    if os.path.exists(p):
        r["bytes"] = os.path.getsize(p)
with open(ov_path, "w") as f:
    json.dump(ov, f, ensure_ascii=False, separators=(",", ":"))
print(f"add_pages: the report's page on {added:,} items ({kept:,} already had one); the report's wording on {len(seen_relink)} relinked projects")
