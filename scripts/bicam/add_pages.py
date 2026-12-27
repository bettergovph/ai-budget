#!/usr/bin/env python3
"""The committee report's page on every line and project we matched to it (scripts/bicam/report-pages-2027.json).

Writes `gp`: [GAA document, PDF page] on each item the file names (lines in Volumes I-A and I-B; farm-to-market roads,
HFEP, NIA and DepEd's schools list in Volume I-B; DPWH projects in Volume I-C). Items only the report has (`o: "gaa"`)
keep the page add_gaa.py gave them from gaa-2027.json. The PDFs are on R2 at bicam/2027/pdf/<document>.pdf.
A project a relinked report line is (scripts/bicam/relink-2027.json: the report prints it in other words, or as several
lines) gets that line's page when the file has none for it, and `gt`: the report's wording of it (one per relinked
line, with " — under <activity>" when the report prints it under another activity), with `gs`, the number of lines the
report prints it as, when it is split. relink-2027.json's `printed` sets `gs` on projects whose lines matched another way,
and its `titles` set the name (`t`) where ours is wrong and the report prints it right.
Checks that every id in the file is on an item the data has. Safe to run again.

Run by scripts/bicam/run.sh after add_final.py.
  python3 scripts/bicam/add_pages.py --out data/bicam/2027
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))


def same_words(a: str | None, b: str | None) -> bool | None:
    """Whether two wordings are the same but for case, punctuation and ñ; None when one is missing."""
    if not a or not b:
        return None
    n = lambda t: re.sub(r"[^a-z0-9]", "", t.lower().replace("ñ", "n"))
    return n(a) == n(b)


ap = argparse.ArgumentParser()
ap.add_argument("--out", default="data/bicam/2027")
ap.add_argument("--pages", default=os.path.join(HERE, "report-pages-2027.json"))
ap.add_argument("--relink", default=os.path.join(HERE, "relink-2027.json"))
args = ap.parse_args()
relink: dict[str, list[dict]] = {}
RL = json.load(open(args.relink)) if os.path.exists(args.relink) else {"lines": []}
for r in RL["lines"]:
    relink.setdefault(r["item"], []).append(r)
printed: dict[str, int] = {r["item"]: r["gs"] for r in RL.get("printed", [])}
retitle: dict[str, str] = {r["item"]: r["t"] for r in RL.get("titles", [])}  # the report's name where ours is wrong

P = json.load(open(args.pages))
page: dict[str, list] = {}
for doc, m in P.items():
    if doc == "_":
        continue
    for i, p in m.items():
        page[i] = [doc, p]
used: set[str] = set()
added = kept = dropped = 0
seen_relink: set[str] = set()
seen_printed: set[str] = set()
seen_retitle: set[str] = set()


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
            if x.get("o") == "gaa":
                kept += 1
            elif x["id"] in page:
                x["gp"] = page[x["id"]]
                added += 1
            elif x["id"] in relink:
                x["gp"] = relink[x["id"]][0]["gp"]
                added += 1
            elif x.pop("gp", None):
                dropped += 1  # taken out of the file since an earlier run
            if x["id"] in relink:
                rs = relink[x["id"]]
                seen_relink.add(x["id"])
                # The report's wording, when it is other words than the line's own (a Senate annex line the report
                # prints the same way gets none).
                # " — under" the activity (`pap`) and/or the office (`office`) the report prints it under, where they differ.
                under = lambda r: ", ".join(v for v in (r.get("pap"), r.get("office")) if v)
                gt = [r["t"] + (f" — under {under(r)}" if under(r) else "") for r in rs
                      if under(r) or same_words(r["t"], r.get("item_t")) is False]
                if gt:
                    x["gt"] = gt
                else:
                    x.pop("gt", None)
                if any(r["kind"] == "split" for r in rs):
                    x["gs"] = len(rs) + 1
                else:
                    x.pop("gs", None)
            else:
                x.pop("gt", None)
                x.pop("gs", None)
            if x["id"] in printed:
                seen_printed.add(x["id"])
                x["gs"] = printed[x["id"]]
            if x["id"] in retitle:
                seen_retitle.add(x["id"])
                x["t"] = retitle[x["id"]]
                if x.get("ht") == x["t"]:
                    x.pop("ht")
    with open(path, "w") as f:
        f.write(json.dumps(d, ensure_ascii=False, separators=(",", ":")))

lost = sorted((set(relink) - seen_relink) | (set(printed) - seen_printed) | (set(retitle) - seen_retitle))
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
print(f"add_pages: the report's page on {added:,} items ({kept:,} only in the report keep add_gaa.py's"
      f"{f', {dropped} taken off' if dropped else ''}); the report's wording on {len(seen_relink)} relinked projects")
