#!/usr/bin/env python3
"""The bicameral amounts as static data, like the House bill's and the Senate's (scripts/bicam/final-2027.json).

Since 2026-12-23 the bicam is final: every amount is the committee report's (the GAA as enrolled), frozen from the edit
log by freeze_final.py. This writes them into the built files:
  - `b` on every line and project: its amount in the report (the House bill's unless final-2027.json says otherwise; a
    line its projects set, where it starts moved by its projects);
  - `b` on every heading (its items' total), `bicam` on every agency, department and annex, `totals.*.bicam`;
  - on each department row of overview.json, `decided` (items whose amount differs from the House bill's) and
    `carried` (the rest), counted on lines and projects (a line its projects set counts through them);
  - `final` in overview.json: the source and when it was set.
A report line that is a project a version already has, in other words or as one of several lines
(scripts/bicam/relink-2027.json): its amount is added to that project's, not set on a line of its own (add_gaa.py
leaves those out).
Checks: every department equals final-2027.json's total (the report's General Summary), and every amount there is on
an item the data has (a relinked line's, through its project). Safe to run again.

Run by scripts/bicam/run.sh after add_gaa.py.
  python3 scripts/bicam/add_final.py --out data/bicam/2027
"""
from __future__ import annotations

import argparse
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="data/bicam/2027")
ap.add_argument("--final", default=os.path.join(HERE, "final-2027.json"))
ap.add_argument("--relink", default=os.path.join(HERE, "relink-2027.json"))
args = ap.parse_args()

F = json.load(open(args.final))
amounts: dict[str, int] = F["amounts"]
used: set[str] = set()
# Relinked report lines: their amount goes to the project they are (add_gaa.py doesn't add them as lines).
extra: dict[str, int] = {}
via: dict[str, list[str]] = {}
for r in (json.load(open(args.relink))["lines"] if os.path.exists(args.relink) else []):
    if amounts.get(r["line"]) != r["b"]:
        raise SystemExit(f"add_final: relinked line {r['line']} is {amounts.get(r['line'])} in final-2027.json, not {r['b']}")
    extra[r["item"]] = extra.get(r["item"], 0) + r["b"]
    via.setdefault(r["item"], []).append(r["line"])


def amount(x: dict) -> int:
    v = x["h"]
    if x["id"] in amounts:
        used.add(x["id"])
        v = amounts[x["id"]]
    if x["id"] in extra:
        used.update(via[x["id"]])
        v += extra[x["id"]]
    return v


def fill(nodes: list[dict], c: dict) -> int:
    """`b` on a list of headings and their items; returns their total. `c` counts decided / carried items."""
    total = 0
    for n in nodes:
        t = 0
        for x in n.get("x") or []:
            if x.get("pj"):
                moved = 0
                for p in x["pj"]:
                    p["b"] = amount(p)
                    moved += p["b"] - p["h"]
                    c["decided" if p["b"] != p["h"] else "carried"] += 1
                x["b"] = x["h"] + moved
            else:
                x["b"] = amount(x)
                c["decided" if x["b"] != x["h"] else "carried"] += 1
            t += x["b"]
        t += fill(n.get("c") or [], c)
        n["b"] = t
        total += t
    return total


ov_path = os.path.join(args.out, "overview.json")
ov = json.load(open(ov_path))
rows = {d["id"]: d for d in ov["depts"]}
annex_b = {a["key"]: 0 for a in ov["annexes"]}
bad = []
for path in sorted(glob.glob(os.path.join(args.out, "d", "*.json"))):
    d = json.load(open(path))
    c = {"decided": 0, "carried": 0}
    agency_b = {}
    for a in d["agencies"]:
        a["bicam"] = fill(a["tree"], c)
        agency_b[a["id"]] = a["bicam"]
    d["bicam"] = sum(agency_b.values())
    d["decided"], d["carried"] = c["decided"], c["carried"]
    if d["bicam"] != F["departments"].get(d["id"]):
        bad.append((d["id"], d["bicam"], F["departments"].get(d["id"])))

    def projects(nodes):
        for n in nodes:
            for x in n.get("x") or []:
                if "t" in x:
                    yield x
                for p in x.get("pj") or []:
                    yield p
            yield from projects(n.get("c") or [])
    for a in d["agencies"]:
        for p in projects(a["tree"]):
            k = p["id"].split(":", 1)[0]
            if k in annex_b:
                annex_b[k] += p["b"]
    body = json.dumps(d, ensure_ascii=False, separators=(",", ":"))
    with open(path, "w") as f:
        f.write(body)
    r = rows[d["id"]]
    r["bicam"], r["decided"], r["carried"], r["bytes"] = d["bicam"], d["decided"], d["carried"], len(body.encode())
    for ra in r.get("agencies") or []:
        ra["bicam"] = agency_b.get(ra["id"], 0)

if bad:
    raise SystemExit(f"add_final: departments that don't equal final-2027.json: {bad}")
lost = sorted(set(extra) - {i for i in extra if set(via[i]) <= used})
if lost:
    raise SystemExit(f"add_final: relinked projects the data doesn't have: {lost[:5]}")
missing = sorted(set(amounts) - used)
if missing:
    raise SystemExit(f"add_final: {len(missing)} amounts for items the data doesn't have, e.g. {missing[:5]}")

for a in ov["annexes"]:
    a["bicam"] = annex_b[a["key"]]
UA = "unprogrammed-appropriations"
ov["totals"]["programmed"]["bicam"] = sum(r["bicam"] for r in ov["depts"] if r["id"] != UA)
ov["totals"]["unprogrammed"]["bicam"] = rows[UA]["bicam"] if UA in rows else 0
ov["final"] = {"source": F["source"], "set_on": F["set_on"], "log": F["log"]}
with open(ov_path, "w") as f:
    json.dump(ov, f, ensure_ascii=False, separators=(",", ":"))
print(f"add_final: {len(ov['depts'])} departments equal the report's totals; programmed {ov['totals']['programmed']['bicam']:,} "
      f"(ceiling {ov['cap']:,}), unprogrammed {ov['totals']['unprogrammed']['bicam']:,}; "
      f"decided {sum(r['decided'] for r in ov['depts']):,}, carried over {sum(r['carried'] for r in ov['depts']):,}; "
      f"{sum(len(v) for v in via.values())} relinked report lines on {len(via)} projects")
