"""The project reviewer's Senate labels, from every Senate version: data/hgab/2027/documents/senate-versions.json.

Jason, 2026-12-09: "In our reviewer, under the "Senate" filter dropdown we need to add the latest labels". The reviewer
lists House bill DPWH projects by their bill row id (HB10858-3-…); this gives each its label in the newest Senate version
and what that version did against the one before, from compare/dpwh/projects.parquet (build_compare.py):

  rows[<bill row id>] = [status, change, page, reinserted]
    status      removed | reduced | raised | renamed | unchanged (printed, same name and amount) | untouched (in none
                of the version's files)
    change      against the version before: same | removed (newly) | restored (put back) | raised | reduced
    page        the newest version's DPWH annex page that prints it (null when it doesn't)
    reinserted  1 when the newest version removes it and inserts the same project again as its own line (build_site.py
                `dpwh_insertions`, restored_house), else 0
  inserted      the projects the newest version inserts, which have no bill row and so aren't in the reviewer: how many,
                their budget, and how many are undocumented

The older documents/senate.json (the committee report's removals, build-hgab-review-senate.ts) stays for the reviewer
already live; the reviewer reads this file when it is there. Every reviewer row must get a label.

Usage: build_review_senate.py <site dir (data/senate/2027)> <data/hgab/2027>
  then publish with  npm run upload:hgab -- --only=documents/senate-versions.json --skip-verify
"""
import json
import os
import sys
from collections import Counter
from datetime import datetime, timezone

import duckdb

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from versions import BY_KEY  # noqa: E402

STATUS = {"cut": "removed", "reduced": "reduced", "raised": "raised", "renamed": "renamed"}


def main(site, hgab):
    vs = json.load(open(f"{site}/versions.json"))
    keys = [v["key"] for v in vs["versions"]]
    cur, prev = keys[-1], (keys[-2] if len(keys) > 1 else None)
    con = duckdb.connect()
    rows = con.execute(f"""select house_id, {cur}_status, {cur}_listed, change, {cur}_page
                           from '{site}/compare/dpwh/projects.parquet' where house_id is not null""").fetchall()
    reinserted = {r[0] for r in con.execute(f"""select check_id from '{site}/compare/dpwh/projects.parquet'
                                                where matched_by = 'restored_house' and status != 'dropped'""").fetchall()}
    ins = con.execute(f"""select count(*), sum({cur}_php), count(*) filter (where undocumented)
                          from '{site}/compare/dpwh/projects.parquet'
                          where house_id is null and {cur}_status in ('added', 'restored')""").fetchone()
    ix = json.load(open(f"{hgab}/documents/review.json"))
    # The comparison row id (house-reading:N) → the reviewer's bill row ids (a few comparison rows hold two bill rows).
    bill_rows = {}
    for r in ix["rows"]:
        bill_rows.setdefault(r[1], []).append(r[0])
    out, seen = {}, set()
    for hid, st, listed, ch, page in rows:
        status = STATUS.get(st) or ("unchanged" if listed else "untouched")
        for b in bill_rows.get(hid, []):
            out[b] = [status, ch or "same", page, int(hid in reinserted)]
            seen.add(hid)
    missing = [r[0] for r in ix["rows"] if r[0] not in out]
    if missing:
        raise SystemExit(f"build_review_senate: {len(missing)} reviewer rows have no Senate row, e.g. {missing[:3]}")
    v = BY_KEY[cur]
    dpwh = next(d for d in v["docs"] if d["role"] == "dpwh")
    doc = {
        "schema": 1, "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "current": {"key": cur, "slug": v["slug"], "label": v["label"], "short": v["short"], "name": v["name"],
                    "annex": dpwh["title"].split(":")[0], "doc": dpwh["key"]},
        "previous": ({k: BY_KEY[prev][k] for k in ("key", "slug", "label", "short", "name")} if prev else None),
        "rows": out,
        "inserted": {"n": ins[0], "budget": int(ins[1] or 0), "undocumented": ins[2]},
    }
    path = f"{hgab}/documents/senate-versions.json"
    json.dump(doc, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
    c = Counter(x[0] for x in out.values())
    ch = Counter(x[1] for x in out.values())
    print(f"review senate: {len(out):,} reviewer rows; {dict(c)}; since {prev}: {dict(ch)}; reinserted {sum(x[3] for x in out.values())}; "
          f"inserted (not in the reviewer) {ins[0]:,}", file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:3])
