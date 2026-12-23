#!/usr/bin/env python3
"""Adds the "not yet itemized" lines (scripts/bicam/unitemized-2027.json) to the built bicam department files.

The bicameral conference's matrix gives some rows only as totals (DPWH's programs, 2026-12-14): neither the House's nor
the Senate's projects, and no list of its own yet. Each such row gets one line of its own, first under its heading, with
no amount in any version (`o: "bicam"`, `m`: the matrix row). The encoders set it to the row's total less what the lines
under the heading come to, so the department's total is the conference's while the projects wait for its list.

Run by scripts/bicam/run.sh after build_bicam.py; safe to run again (a line already there is left alone).
  python3 scripts/bicam/add_unitemized.py --out data/bicam/2027
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LABEL = "Bicam change, not yet itemized"


def count_items(nodes: list[dict]) -> int:
    return sum(len(n.get("x") or []) + count_items(n.get("c") or []) for n in nodes)


def find(nodes: list[dict], label: str) -> dict:
    hits = [n for n in nodes if n["l"] == label] or [n for n in nodes if n["l"].startswith(label)]
    if len(hits) != 1:
        sys.exit(f"add_unitemized: {len(hits)} headings match {label!r} (need exactly one)")
    return hits[0]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/bicam/2027")
    ap.add_argument("--config", default=os.path.join(HERE, "unitemized-2027.json"))
    args = ap.parse_args()
    config = json.load(open(args.config))
    ov_path = os.path.join(args.out, "overview.json")
    overview = json.load(open(ov_path))

    for did, rows in config.items():
        if did.startswith("_"):
            continue
        path = os.path.join(args.out, "d", f"{did}.json")
        dept = json.load(open(path))
        added = 0
        for row in rows:
            agency = next(a for a in dept["agencies"] if a["id"] == row["agency"]) if row.get("agency") else dept["agencies"][0]
            node: dict = {"c": agency["tree"]}
            for label in row["under"]:
                node = find(node.get("c") or [], label)
            kids = node.setdefault("c", [])
            if any(x["id"] == row["id"] for k in kids for x in k.get("x") or []):
                continue
            kids.insert(0, {"k": "bicam", "l": LABEL, "n": 0, "h": 0, "s": 0,
                            "x": [{"id": row["id"], "e": "0", "n": 0, "h": 0, "s": 0, "o": "bicam", "m": row["m"]}]})
            added += 1
        dept["lines"] = sum(count_items(a["tree"]) for a in dept["agencies"])
        body = json.dumps(dept, ensure_ascii=False, separators=(",", ":"))
        with open(path, "w") as f:
            f.write(body)
        r = next(d for d in overview["depts"] if d["id"] == did)
        r["lines"], r["bytes"] = dept["lines"], len(body.encode())
        print(f"{did}: {added} not-yet-itemized lines added ({len(rows) - added} already there); {dept['lines']:,} lines")

    with open(ov_path, "w") as f:
        json.dump(overview, f, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
