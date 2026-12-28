#!/usr/bin/env python3
"""Fits the built bicam department files to the bicameral conference committee report (the GAA as enrolled, FY 2027).

Two things, both safe to run again:

1. Unique ids. A few House bill lines share a PDF page and line number, and every line of DepEd's non-implementing
   schools list is printed without one (`ib:<page>:0:<class>`), so ~300 ids stood for ~20,700 lines and an amount
   set on one showed on all of them. Every id a department file holds more than once gets `:` and six hex digits of
   its place (agency id + heading labels) appended: `ib:729:0:1` → `ib:729:0:1:3fa2c1`. Ids used once are untouched.

2. What the report itemizes and no version here has a line for (scripts/bicam/gaa-2027.json): agencies, lines and
   DPWH projects, each under its headings (matched by label from the agency's tree down, created when missing), and
   annex projects (farm-to-market roads, HFEP, NIA) in the project list of the line they belong to; all with
   no NEP, House or Senate amount, `o: "gaa"`, and `gp`: its [GAA document, PDF page] (rewritten on every run, so a
   corrected page in the config reaches lines added before).
   Their amounts are log entries, like every other bicameral amount.

3. Report lines that are a project a version already has, printed in other words or as several lines
   (scripts/bicam/relink-2027.json, checked 2026-12-23): not added as lines of their own (and taken out again where an
   earlier run added them); add_final.py and add_pages.py give their amount, page and wording to the original.

Run by scripts/bicam/run.sh after add_unitemized.py.
  python3 scripts/bicam/add_gaa.py --out data/bicam/2027
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))


def norm(s: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower().replace("ñ", "n"))


def place_id(old: str, agency: str, labels: list[str]) -> str:
    return f"{old}:{hashlib.sha1(chr(31).join([agency, *labels]).encode()).hexdigest()[:6]}"


def walk(nodes: list[dict], labels: list[str]):
    for n in nodes:
        here = labels + [n["l"]]
        for x in n.get("x") or []:
            yield here, x
        yield from walk(n.get("c") or [], here)


def count_items(nodes: list[dict]) -> int:
    return sum(len(n.get("x") or []) + count_items(n.get("c") or []) for n in nodes)


def unique_ids(dept: dict) -> int:
    seen = Counter(x["id"] for a in dept["agencies"] for _, x in walk(a["tree"], []))
    changed = 0
    for a in dept["agencies"]:
        for labels, x in walk(a["tree"], []):
            if seen[x["id"]] > 1:
                x["id"] = place_id(x["id"], a["id"], labels)
                changed += 1
    after = Counter(x["id"] for a in dept["agencies"] for _, x in walk(a["tree"], []))
    dup = [i for i, c in after.items() if c > 1]
    if dup:
        raise SystemExit(f"add_gaa: ids still shared in {dept['id']}: {dup[:5]}")
    return changed


def child(node_list: list[dict], label: str, kind: str) -> dict:
    for n in node_list:
        if n["l"] == label:
            return n
    for n in node_list:
        if norm(n["l"]) == norm(label):
            return n
    n = {"k": kind if kind != "?" else "unit", "l": label, "n": 0, "h": 0, "s": 0}
    node_list.append(n)
    return n


def drop_relinked(nodes: list[dict], ids: set[str]) -> int:
    """Takes the relinked report lines out of a tree, and the headings only they filled; returns how many."""
    n = 0
    keep = []
    for nd in nodes:
        had = bool(nd.get("x") or nd.get("c"))
        k = 0
        xs = nd.get("x") or []
        if any(x["id"] in ids for x in xs):
            nd["x"] = [x for x in xs if x["id"] not in ids]
            k += len(xs) - len(nd["x"])
            if not nd["x"]:
                del nd["x"]
        if nd.get("c"):
            k += drop_relinked(nd["c"], ids)
            if not nd["c"]:
                del nd["c"]
        n += k
        if nd.get("x") or nd.get("c") or not (had and k):
            keep.append(nd)
    nodes[:] = keep
    return n


def set_page(x: dict, row: dict) -> int:
    """A report line or project added on an earlier run takes the page gaa-2027.json gives now; 1 if it changed."""
    gp = row["gp"] if row.get("gp") and row["gp"][1] else None
    if x.get("gp") == gp:
        return 0
    if gp:
        x["gp"] = gp
    else:
        x.pop("gp", None)
    return 1


def no_key(no: str | None) -> tuple:
    return tuple(int(p) if p.isdigit() else p for p in re.split(r"[.]", no or "~"))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/bicam/2027")
    ap.add_argument("--config", default=os.path.join(HERE, "gaa-2027.json"))
    ap.add_argument("--relink", default=os.path.join(HERE, "relink-2027.json"))
    args = ap.parse_args()
    config = json.load(open(args.config))
    relinked = {r["line"] for r in json.load(open(args.relink))["lines"]} if os.path.exists(args.relink) else set()
    # A relinked report line is a line here, or an annex project (HFEP's Senate lines, 2026-12-28).
    missing = relinked - {r["id"] for r in config["lines"]} - {r["id"] for r in config.get("projects", [])}
    if missing:
        raise SystemExit(f"add_gaa: relinked lines that aren't report lines here: {sorted(missing)[:5]}")
    ov_path = os.path.join(args.out, "overview.json")
    overview = json.load(open(ov_path))
    lines_by_dept: dict[str, list[dict]] = {}
    for row in config["lines"]:
        lines_by_dept.setdefault(row["dept"], []).append(row)
    moves_by_dept: dict[str, list[dict]] = {}
    for row in config.get("moves", []):
        moves_by_dept.setdefault(row["dept"], []).append(row)
    projects_by_dept: dict[str, list[dict]] = {}
    for row in config.get("projects", []):
        projects_by_dept.setdefault(row["dept"], []).append(row)
    agencies_by_dept: dict[str, list[dict]] = {}
    for row in config.get("agencies", []):
        agencies_by_dept.setdefault(row["dept"], []).append(row)

    for d in overview["depts"]:
        path = os.path.join(args.out, "d", f"{d['id']}.json")
        dept = json.load(open(path))
        reid = unique_ids(dept)
        new_ag = 0
        for row in agencies_by_dept.get(d["id"], []):
            if any(a["id"] == row["id"] for a in dept["agencies"]):
                continue
            ag = {"id": row["id"], "no": row["no"], "name": row["name"], "nep": 0, "house": 0, "senate": 0, "tree": []}
            # after the last agency of the same group (H.1 → H.2), else at the end
            group = (row["no"] or "").split(".")[0]
            at = len(dept["agencies"])
            for i, a in enumerate(dept["agencies"]):
                if (a.get("no") or "").split(".")[0] == group and no_key(a.get("no")) < no_key(row["no"]):
                    at = i + 1
            dept["agencies"].insert(at, ag)
            ov_ag = {k: ag[k] for k in ("id", "no", "name", "nep", "house", "senate")}
            ov_list = d.setdefault("agencies", [])
            ids = [a["id"] for a in dept["agencies"]]
            ov_list.insert(min(len(ov_list), ids.index(row["id"])), ov_ag)
            new_ag += 1
        removed = sum(drop_relinked(a["tree"], relinked) for a in dept["agencies"]) if relinked else 0
        have = {x["id"]: x for a in dept["agencies"] for _, x in walk(a["tree"], [])}
        added = repaged = 0
        for row in lines_by_dept.get(d["id"], []):
            if row["id"] in relinked:
                continue
            if row["id"] in have:
                repaged += set_page(have[row["id"]], row)
                continue
            agency = next(a for a in dept["agencies"] if a["id"] == row["agency"])
            nodes = agency["tree"]
            node = None
            for kind, label in row["path"]:
                node = child(nodes, label, kind)
                nodes = node.setdefault("c", [])
            if not node.get("c"):
                node.pop("c", None)
            if "t" in row:
                x = {"id": row["id"], "t": row["t"], "n": 0, "h": 0, "s": 0, "o": "gaa", "r": row.get("r"), "of": row.get("of")}
            else:
                x = {"id": row["id"], "e": row["e"], "n": 0, "h": 0, "s": 0, "o": "gaa"}
                if row.get("a"):
                    x["a"] = 1
            if row.get("gp") and row["gp"][1]:
                x["gp"] = row["gp"]
            node.setdefault("x", []).append(x)
            added += 1
        # annex projects (farm-to-market roads, HFEP, NIA) go into their line's project list; NIA's projects move to
        # their own sub-program's line (the House build filed them under three), so each line adds up to the report's
        lines_here = {x["id"]: x for a in dept["agencies"] for _, x in walk(a["tree"], [])}
        for row in moves_by_dept.get(d["id"], []):
            src, dst = lines_here[row["from"]], lines_here[row["to"]]
            hit = [p for p in src.get("pj") or [] if p["id"] == row["id"]]
            if not hit:
                continue  # moved already
            src["pj"] = [p for p in src["pj"] if p["id"] != row["id"]]
            if not src["pj"]:
                del src["pj"]
            dst.setdefault("pj", []).append(hit[0])
            added += 1
        for x in lines_here.values():
            if relinked and any(p["id"] in relinked for p in x.get("pj") or []):
                removed += sum(1 for p in x["pj"] if p["id"] in relinked)
                x["pj"] = [p for p in x["pj"] if p["id"] not in relinked]
        have_pj = {p["id"]: p for x in lines_here.values() for p in x.get("pj") or []}
        for row in projects_by_dept.get(d["id"], []):
            if row["id"] in relinked:
                continue
            if row["id"] in have_pj:
                repaged += set_page(have_pj[row["id"]], row)
                continue
            line = lines_here[row["line"]]
            p = {"id": row["id"], "t": row["t"], "n": 0, "h": 0, "s": 0, "o": "gaa"}
            for k in ("r", "of"):
                if row.get(k):
                    p[k] = row[k]
            if row.get("gp") and row["gp"][1]:
                p["gp"] = row["gp"]
            line.setdefault("pj", []).append(p)
            added += 1
        if not (reid or new_ag or added or removed or repaged):
            continue
        dept["lines"] = sum(count_items(a["tree"]) for a in dept["agencies"])
        body = json.dumps(dept, ensure_ascii=False, separators=(",", ":"))
        with open(path, "w") as f:
            f.write(body)
        d["lines"], d["bytes"] = dept["lines"], len(body.encode())
        print(f"{d['id']}: {reid} ids made unique, {new_ag} agencies and {added} lines from the bicam report added"
              f"{f', {removed} relinked lines taken out' if removed else ''}"
              f"{f', {repaged} pages corrected' if repaged else ''}; {dept['lines']:,} lines")

    with open(ov_path, "w") as f:
        json.dump(overview, f, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
