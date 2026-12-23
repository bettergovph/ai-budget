#!/usr/bin/env python3
"""Freezes the bicameral amounts: the edit log's final state → scripts/bicam/final-2027.json.

Jason, 2026-12-23, once every amount followed the committee report: "instead of edit entries it can now be hardcoded
the same way with our house, senate, versions ... This makes our bicam static from now on instead of relying on
bicam_logs". The log (D1 `bicam_log`) stays as the history of how the amounts were encoded; the amounts themselves are
now static data, like the House bill's and the Senate's (`b` on every line and project, scripts/bicam/add_final.py).

An item's amount is what the public page and API showed from the log: its newest entry's amount when approved
(decided or carried over), else its starting amount (the House bill's; no department started from the Senate's); a
line its projects set (farm-to-market roads, HFEP, NIA) is where it starts moved by its projects. Only amounts that
differ from the House bill's are written; every other item's is its House amount.

  python3 scripts/bicam/freeze_final.py <copy of the log as SQLite> [--data data/bicam/2027]
      [--check <the public API's overview JSON>] [--out scripts/bicam/final-2027.json]

Checks: no draft left, no starting-version setting, every approved amount on an item the data has (or 0), and with
--check each department's total equal to the API's `bicam_php`.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sqlite3

ap = argparse.ArgumentParser()
ap.add_argument("log")
ap.add_argument("--data", default="data/bicam/2027")
ap.add_argument("--check")
ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "final-2027.json"))
args = ap.parse_args()

con = sqlite3.connect(f"file:{args.log}?mode=ro", uri=True)
top_seq, top_at = con.execute("SELECT MAX(seq), MAX(at) FROM bicam_log WHERE fy = 2027").fetchone()
latest = {}
for item, dept, value, approved, text in con.execute(
    """SELECT l.item, l.dept, l.value, l.approved, l.text FROM bicam_log l
       JOIN (SELECT item, MAX(seq) AS seq FROM bicam_log WHERE fy = 2027 GROUP BY item) m ON m.seq = l.seq"""):
    latest[item] = (dept, value, approved, text)

bases = {k: v[3] for k, v in latest.items() if k.startswith("set:base") and v[3]}
if bases:
    raise SystemExit(f"freeze_final: a starting-version setting is on ({bases}); this script assumes the House bill's")
drafts = [k for k, v in latest.items() if not k.startswith("set:") and v[1] is not None and v[2] not in (1, 2)]
if drafts:
    raise SystemExit(f"freeze_final: {len(drafts)} drafts (amounts not approved), e.g. {drafts[:5]}")


def approved_value(item_id: str):
    v = latest.get(item_id)
    return v[1] if v and v[1] is not None and v[2] in (1, 2) else None


def walk(nodes):
    for n in nodes:
        for x in n.get("x") or []:
            yield x
        yield from walk(n.get("c") or [])


amounts: dict[str, int] = {}
dept_totals: dict[str, int] = {}
seen: set[str] = set()
for path in sorted(glob.glob(os.path.join(args.data, "d", "*.json"))):
    d = json.load(open(path))
    total = 0
    for a in d["agencies"]:
        for x in walk(a["tree"]):
            seen.add(x["id"])
            if x.get("pj"):
                moved = 0
                for p in x["pj"]:
                    seen.add(p["id"])
                    pb = approved_value(p["id"])
                    pb = p["h"] if pb is None else pb
                    if pb != p["h"]:
                        amounts[p["id"]] = pb
                    moved += pb - p["h"]
                own = approved_value(x["id"])
                b = x["h"] + moved if own is None else own
                if own is not None and own != x["h"] + moved:
                    raise SystemExit(f"freeze_final: {x['id']} has its own amount {own}, its projects say {x['h'] + moved}")
            else:
                b = approved_value(x["id"])
                b = x["h"] if b is None else b
                if b != x["h"]:
                    amounts[x["id"]] = b
            total += b
    dept_totals[d["id"]] = total

orphans = {k: v for k, v in latest.items() if not k.startswith("set:") and k not in seen and v[1] not in (None, 0) and v[2] in (1, 2)}
if orphans:
    raise SystemExit(f"freeze_final: {len(orphans)} approved amounts on items the data doesn't have, e.g. {list(orphans.items())[:5]}")

if args.check:
    api = json.load(open(args.check))["data"]
    bad = {d["id"]: (dept_totals.get(d["id"]), d["bicam_php"]) for d in api["departments"] if dept_totals.get(d["id"]) != d["bicam_php"]}
    if bad:
        raise SystemExit(f"freeze_final: departments that don't match the API: {bad}")
    print(f"all {len(api['departments'])} departments equal the API's bicam totals")

out = {
    "about": "The FY2027 bicameral amounts, frozen from the edit log's final state (the bicameral conference committee "
             "report, the GAA as enrolled). Only items whose amount differs from the House bill's; every other item's "
             "is its House amount. Read by scripts/bicam/add_final.py.",
    "source": "BICAM Report (H.B. No. 10858), the General Appropriations Act as enrolled",
    "set_on": "2026-12-23",
    "log": {"seq": top_seq, "at": top_at},
    "departments": dept_totals,
    "amounts": dict(sorted(amounts.items())),
}
with open(args.out, "w") as f:
    json.dump(out, f, ensure_ascii=False, indent=0, separators=(",", ":"))
    f.write("\n")
print(f"wrote {args.out}: {len(amounts)} amounts that differ from the House bill's, {len(dept_totals)} departments, "
      f"total {sum(dept_totals.values()):,}; log to seq {top_seq} ({top_at})")
