"""Every Senate version side by side: <site>/versions.json and <site>/compare/<program>/projects.parquet.

Each version (versions.py) is built on its own into <site>/<key>/ (run.sh). This joins them:

  versions.json   the versions, oldest first, with their documents, whole-bill and program totals and status counts;
                  `current` is the newest; `changes[<key>]` counts what that version changed from the one before it
  compare/<program>/projects.parquet
                  one row per project in any version: the House bill and NEP amounts, then for each version <k>
                  <k>_id (its row id there), <k>_status, <k>_php, <k>_title, <k>_listed (its annex prints the row),
                  <k>_doc / <k>_page (the page that prints it); `status` and `senate_php` are the newest version's;
                  `change` is what the newest did to the row against the version before it:
                    same       the same amount in both
                    restored   the earlier version removed it (₱0), this one funds it again
                    removed    funded in the earlier version, removed (₱0) in this one
                    raised / reduced   funded in both, more / less
                    added      not in the earlier version at all: a new Senate project
                    restored_house  a new insertion that is a House bill line the newest removes (build_site.py)
                    restored_nep    a new insertion that is an NEP project the House dropped
                    dropped    an earlier version's insertion this one doesn't have
                  `untouched`: in none of any version's files (every version leaves it at its House bill amount)
                  and the columns of one version's projects.parquet (change_php, senate_doc, senate_page, check_note,
                  ...), the newest version's, so the lists read this file as they read one version's
  compare/<program>/summary.json   counts and amounts by `change`, and by each version's status

Rows are matched across versions by their House bill id; NEP projects (restored, NEP only) by their NEP id; Senate
insertions, which have no id, by the same name, region and office, then a near-identical name (>= 92) in the same
region and office, one to one. Every version's rows must be in the table once, and each version's totals must equal
its own projects.parquet (the build stops otherwise).

Usage: build_compare.py <site dir (data/senate/2027)> <data/hgab/2027>
"""
import json
import os
import re
import sys
from collections import defaultdict
from datetime import datetime, timezone

import duckdb
from rapidfuzz import fuzz

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from versions import VERSIONS, public  # noqa: E402

PROGRAMS = ("dpwh", "fmr", "hfep", "nia")
CHANGE_ORDER = ("removed", "reduced", "restored", "raised", "added", "restored_house", "restored_nep", "dropped", "same")


ABBREV = [(r"\bshc\b", "super health center"), (r"\brhu\b", "rural health unit"), (r"\bbhs\b", "barangay health station"),
          (r"\bpcf\b", "primary care facility"), (r"\bmt\b", "mountain"), (r"\bmr\b", "mountain")]


def norm(t):
    """A name for matching: lower case, letters and digits, the HFEP annexes' abbreviations spelled out (one version
    writes "Lagawe, Ifugao SHC", the next "Lagawe, Ifugao Super Health Center")."""
    t = re.sub(r"[^a-z0-9]+", " ", (t or "").lower())
    for a, b in ABBREV:
        t = re.sub(a, b, t)
    return re.sub(r"\s+", " ", t).strip()


def ensure(ok, msg):
    if not ok:
        raise SystemExit(f"build_compare: {msg}")


def key_of(r):
    """The cross-version key of a row: House id, else NEP id, else None (an insertion: matched by name)."""
    if r["house_id"]:
        return f"h:{r['house_id']}"
    if r["status"] == "restored" and r["check_id"]:
        return f"n:{r['check_id']}"
    if r["status"] == "nep_only":
        return f"n:{r['id']}"
    return None


def change(prev, cur):
    """What the newer version did to a row against the older one (amounts None when the row isn't there)."""
    if prev is None and cur is None:
        return None
    if prev is None:
        return "added" if cur else "same"
    if cur is None:
        return "dropped" if prev else "same"
    if prev == cur:
        return "same"
    if cur == 0:
        return "removed"
    if prev == 0:
        return "restored"
    return "raised" if cur > prev else "reduced"


LINE_FIELDS = ("senate", "net", "increase", "decrease", "deleted", "status", "instruction", "senate_page")


def merge_lines(site, keys):
    """Every version's Annex A rows for a department in one list, compare/lines/<dept>.json (Jason, 2026-12-09: "instead
    of separate second reading and committee report tabs, just combine them in the same list"). A row is the same line
    in two versions when it amends the same House bill node (or, unplaced, prints under the same heading) with the same
    class or object. Each row keeps its place and words from the newest version that has it, and `by[<key>]` each
    version's own amounts, status and page (absent: that version leaves the line at its House bill amount, or doesn't
    have it). Order: the newest version's, a row only earlier versions have after the row before it there."""
    os.makedirs(f"{site}/compare/lines", exist_ok=True)
    depts = sorted({fn for k in keys for fn in os.listdir(f"{site}/{k}/lines")})
    n_rows = 0
    for fn in depts:
        rows, order, head = {}, [], None
        for k in reversed(keys):  # the newest first: its order and words win
            path = f"{site}/{k}/lines/{fn}"
            if not os.path.exists(path):
                continue
            f = json.load(open(path))
            head = head or {x: f[x] for x in ("id", "roman", "name")}
            seen, last = defaultdict(int), -1
            for r in f["rows"]:
                # Case and punctuation aside: the second reading prints in title case what the committee report
                # printed in capitals ("Regional Field Unit - I", "REGIONAL FIELD UNIT - I").
                kk = norm(f"{r.get('hb_path') or (r.get('agency'), r.get('context'))}|{r['kind']}|{r['label']}")
                seen[kk] += 1
                kk = f"{kk}#{seen[kk]}"
                if kk not in rows:
                    rows[kk] = {x: v for x, v in r.items() if x not in LINE_FIELDS} | {"by": {}}
                    order.insert(last + 1, kk)
                rows[kk]["by"][k] = {x: r.get(x) for x in LINE_FIELDS}
                last = order.index(kk)
        # A line only an earlier version has and one only the newer has are one line when the agency, class and amount
        # are the same and the headings above them read alike: the Senate wraps an inserted line's heading differently
        # from one version to the next. One to one, the most alike first.
        newest = keys[-1]
        older = [kk for kk in order if newest not in rows[kk]["by"]]
        newer = [kk for kk in order if list(rows[kk]["by"]) == [newest]]
        cands = []
        for a in older:
            ra = rows[a]
            ka = next(k for k in reversed(keys) if k in ra["by"])
            for b in newer:
                rb = rows[b]
                if (ra.get("agency"), ra["kind"], ra["label"], ra["by"][ka]["senate"]) != \
                        (rb.get("agency"), rb["kind"], rb["label"], rb["by"][newest]["senate"]):
                    continue
                sc = fuzz.token_set_ratio(norm(ra.get("hb_path") or ra.get("context")), norm(rb.get("hb_path") or rb.get("context")))
                if sc >= 70:
                    cands.append((sc, a, b))
        taken = set()
        for sc, a, b in sorted(cands, key=lambda c: -c[0]):
            if a in taken or b in taken:
                continue
            taken.update((a, b))
            rows[b]["by"] = {**rows[a]["by"], **rows[b]["by"]}
            order.remove(a)
        out = {**head, "versions": keys, "rows": [rows[kk] for kk in order]}
        n_rows += len(order)
        json.dump(out, open(f"{site}/compare/lines/{fn}", "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"lines: {len(depts)} departments, {n_rows:,} Annex A rows across versions", file=sys.stderr)


def main(site, hgab):
    built = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    have = [v for v in VERSIONS if os.path.exists(f"{site}/{v['key']}/overview.json")]
    ensure(have, "no version built")
    keys = [v["key"] for v in have]
    con = duckdb.connect()
    out_versions, changes = [], {}
    for v in have:
        ov = json.load(open(f"{site}/{v['key']}/overview.json"))
        out_versions.append({**public(v), "built_at": ov["built_at"], "totals": ov["totals"],
                             "programs": [{k: p.get(k) for k in ("key", "label", "nep_php", "house_php", "senate_php", "status")}
                                          for p in ov["programs"]],
                             "departments_changed": ov["departments_changed"], "provisions": ov["provisions"]})
    programs_out = {}
    for prog in PROGRAMS:
        os.makedirs(f"{site}/compare/{prog}", exist_ok=True)
        rows = {}       # cross-version key -> merged row
        order = []
        for v in have:
            k = v["key"]
            recs = con.execute(f"select * from '{site}/{k}/{prog}/projects.parquet'").df().to_dict("records")
            recs = [{c: (None if isinstance(x, float) and x != x else x) for c, x in r.items()} for r in recs]
            pending = []
            for r in recs:
                ck = key_of(r)
                if ck is None:
                    pending.append(r)
                    continue
                if ck not in rows:
                    rows[ck] = {"_key": ck, "_base": r}
                    order.append(ck)
                ensure(k not in rows[ck], f"{prog} {k}: two rows for {ck}")
                rows[ck][k] = r
            # Insertions: the same name, region and office as an earlier version's insertion, then >= 92 similar.
            # HFEP: and the same component; a facility's infrastructure and equipment rows share a name, and without it
            # they paired by row order, which put the committee report's infrastructure row beside the second
            # reading's equipment row for Quezon Provincial Hospital Network (until 2026-12-28).
            same_part = (lambda r: r["pap"] or "") if prog == "hfep" else (lambda r: "")
            open_ins = [ck for ck in order if ck.startswith("s:") and k not in rows[ck]]
            by_exact = defaultdict(list)
            for ck in open_ins:
                b = rows[ck]["_base"]
                by_exact[(norm(b["title"]), b["region"] or "", norm(b["office"]), same_part(b))].append(ck)
            unmatched = []
            for r in pending:
                c = by_exact.get((norm(r["title"]), r["region"] or "", norm(r["office"]), same_part(r)))
                if c:
                    ck = c.pop(0)
                    rows[ck][k] = r
                else:
                    unmatched.append(r)
            # Then the best near-identical name in the same region (the same component, for HFEP), one to one: >= 92
            # in the same office, >= 95 in another (the HFEP annexes spell a province two ways, "Mr. Province").
            cands = []
            for i, r in enumerate(unmatched):
                for ck in open_ins:
                    if k in rows[ck]:
                        continue
                    b = rows[ck]["_base"]
                    if (b["region"] or "") != (r["region"] or "") or (prog == "hfep" and b["pap"] != r["pap"]):
                        continue
                    sc = fuzz.token_set_ratio(norm(b["title"]), norm(r["title"]))
                    if sc >= (92 if norm(b["office"]) == norm(r["office"]) else 95):
                        cands.append((sc, i, ck))
            taken_i, taken_ck = set(), set()
            for sc, i, ck in sorted(cands, key=lambda c: -c[0]):
                if i in taken_i or ck in taken_ck:
                    continue
                taken_i.add(i)
                taken_ck.add(ck)
                rows[ck][k] = unmatched[i]
            still = [r for i, r in enumerate(unmatched) if i not in taken_i]
            for r in still:
                ck = f"s:{r['id']}"
                rows[ck] = {"_key": ck, "_base": r, k: r}
                order.append(ck)
        # Flatten.
        out = []
        for ck in order:
            m = rows[ck]
            base = m["_base"]
            last = next(m[k] for k in reversed(keys) if k in m)
            first = next(m[k] for k in keys if k in m)
            house_row = next((m[k] for k in keys if k in m and m[k]["house_php"] is not None), None)
            x = {
                "id": first["id"], "house_id": base["house_id"],
                "title": last["title"], "hb_title": (house_row or base)["hb_title"],
                "region": last["region"] or base["region"], "office": last["office"] or base["office"],
                "program": last["program"] or base["program"], "pap": last["pap"] or base["pap"],
                "nep_php": next((m[k]["nep_php"] for k in keys if k in m and m[k]["nep_php"] is not None), None),
                "house_php": house_row["house_php"] if house_row else None,
                "house_doc": (house_row or {}).get("house_doc"), "house_page": (house_row or {}).get("house_page"),
                "nep_doc": next((m[k]["nep_doc"] for k in keys if k in m and m[k]["nep_doc"]), None),
                "nep_page": next((m[k]["nep_page"] for k in keys if k in m and m[k]["nep_page"]), None),
            }
            amounts = []
            for k in keys:
                r = m.get(k)
                x[f"{k}_id"] = r["id"] if r else None
                x[f"{k}_status"] = r["status"] if r else None
                x[f"{k}_php"] = (r["senate_php"] if r["status"] != "nep_only" else 0) if r else None
                x[f"{k}_title"] = r["title"] if r else None
                x[f"{k}_listed"] = bool(r["listed"]) if r else False
                x[f"{k}_doc"] = r["senate_doc"] if r else None
                x[f"{k}_page"] = r["senate_page"] if r else None
                x[f"{k}_check_note"] = r["check_note"] if r else None
                amounts.append(None if not r or r["status"] == "nep_only" else r["senate_php"])
            x["status"] = last["status"] if keys[-1] in m else "dropped"
            x["senate_php"] = x[f"{keys[-1]}_php"] or 0
            # The per-version tables' columns, the newest version's (a dropped insertion keeps its last version's
            # page and notes, at ₱0): the lists read this file as they read one version's.
            x["change_php"] = x["senate_php"] - (x["house_php"] or 0) if x["status"] != "nep_only" else 0
            x["listed"] = x[f"{keys[-1]}_listed"]
            for c in ("renamed", "replaces_id", "senate_doc", "senate_page", "matched_by", "check_id", "check_note", "undocumented"):
                x[c] = last.get(c)
            x["change"] = change(amounts[-2], amounts[-1]) if len(keys) > 1 else None
            if x["change"] == "added" and last.get("matched_by") == "restored_house":
                x["change"] = "restored_house"  # a House bill line the newest removes and inserts again
            elif x["change"] == "added" and last["status"] == "restored":
                x["change"] = "restored_nep"  # an NEP project the House dropped
            x["untouched"] = x["house_php"] is not None and not any(x[f"{k}_listed"] for k in keys)
            x["search_text"] = " ".join(sorted({t for t in [base.get("search_text")] + [m[k]["search_text"] for k in keys if k in m] if t}))
            out.append(x)
        # Checks: each version's rows once, and its totals as its own parquet.
        for k in keys:
            got = con.execute(f"select count(*), sum(senate_php), sum(house_php) from '{site}/{k}/{prog}/projects.parquet'").fetchone()
            mine = [x for x in out if x[f"{k}_id"] is not None]
            ensure(len(mine) == got[0], f"{prog} {k}: {len(mine)} rows in the comparison, {got[0]} in the version")
            ensure(sum(x[f"{k}_php"] or 0 for x in mine) == (got[1] or 0), f"{prog} {k}: Senate total differs")
        tmp = f"{site}/compare/{prog}/_rows.json"
        with open(tmp, "w") as f:
            for x in out:
                f.write(json.dumps(x, ensure_ascii=False, default=str) + "\n")
        cols = ", ".join(
            ["id", "house_id", "status", "change::varchar change", "untouched::boolean untouched", "listed::boolean listed",
             "title", "hb_title", "renamed::boolean renamed", "region", "office",
             "program", "pap", "nep_php::bigint nep_php", "house_php::bigint house_php", "senate_php::bigint senate_php",
             "change_php::bigint change_php", "replaces_id::varchar replaces_id",
             "house_doc::varchar house_doc", "house_page::integer house_page", "nep_doc::varchar nep_doc",
             "nep_page::integer nep_page", "senate_doc::varchar senate_doc", "senate_page::integer senate_page",
             "matched_by::varchar matched_by", "check_id::varchar check_id", "check_note::varchar check_note",
             "undocumented::boolean undocumented"]
            + [c for k in keys for c in (f"{k}_id::varchar {k}_id", f"{k}_status::varchar {k}_status",
                                         f"{k}_php::bigint {k}_php", f"{k}_title::varchar {k}_title",
                                         f"{k}_listed::boolean {k}_listed", f"{k}_doc::varchar {k}_doc",
                                         f"{k}_page::integer {k}_page", f"{k}_check_note::varchar {k}_check_note")]
            + ["search_text"])
        con.execute(f"""copy (select {cols} from read_json_auto('{tmp}', format='newline_delimited',
                                                          sample_size=-1) order by senate_php desc)
                        to '{site}/compare/{prog}/projects.parquet' (format parquet, compression zstd)""")
        os.remove(tmp)
        by_change = defaultdict(lambda: {"count": 0, "house_php": 0, "from_php": 0, "to_php": 0})
        for x in out:
            if x["change"] and len(keys) > 1:
                s = by_change[x["change"]]
                s["count"] += 1
                s["house_php"] += x["house_php"] or 0
                s["from_php"] += x[f"{keys[-2]}_php"] or 0
                s["to_php"] += x[f"{keys[-1]}_php"] or 0
        summary = {"built_at": built, "versions": keys, "rows": len(out),
                   "untouched": {"count": sum(1 for x in out if x["untouched"]),
                                 "house_php": sum(x["house_php"] or 0 for x in out if x["untouched"])},
                   "change": {c: by_change[c] for c in CHANGE_ORDER if c in by_change},
                   "from": keys[-2] if len(keys) > 1 else None, "to": keys[-1]}
        json.dump(summary, open(f"{site}/compare/{prog}/summary.json", "w"), indent=1)
        programs_out[prog] = summary
        print(f"compare {prog}: {len(out)} rows; untouched {summary['untouched']['count']}; "
              + ", ".join(f"{c} {s['count']}" for c, s in summary["change"].items()), file=sys.stderr)
    if len(keys) > 1:
        changes[keys[-1]] = {"from": keys[-2], "programs": {p: programs_out[p]["change"] for p in PROGRAMS}}
    merge_lines(site, keys)
    json.dump({"fiscal_year": 2027, "built_at": built, "current": keys[-1], "versions": out_versions,
               "changes": changes}, open(f"{site}/versions.json", "w"), indent=1, ensure_ascii=False)
    print(f"versions.json: {', '.join(keys)} (current {keys[-1]})", file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:3])
