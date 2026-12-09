"""Foreign-assisted projects in every Senate version: data/senate/2027/compare/fap.json and fap.csv, for
/senate/2027/foreign-assisted (Jason, 2026-12-09: "Let's add the foreign assisted page on the senate as well. We used to
have it in hgab before now I want a senate version of that").

The House bill's page (/hgab/2027/foreign-assisted, scripts/build-hgab-fap.ts) groups the bill's lines under
"Foreign-Assisted Project(s)" into projects, each with its loan-proceeds and GOP-counterpart parts. This takes the same
lines (the line-by-line dataset) and gives each version's amount for every one of them from its explorer file
(<key>/explorer/<dept>.json: a changed line's Senate amount, else the House bill's), so a project reads NEP → House bill →
committee report → second reading. The House page's own data (hgab/2027/fap.json) gives each project its key, lenders,
short department name and DPWH record.

Unprogrammed appropriations: the House bill keeps the NEP's lump "Support to Foreign-Assisted Projects"
(₱42,553,494,000). Each Senate version takes the lump out and lists the projects one by one as unprogrammed purposes;
each listed purpose is matched to its programmed project by loan number (or name), as the project's standby.

Checks (the build stops on a failure): every House line accounted for; the projects' House and NEP sides equal the House
page's totals (the NEP side is the House page's, which fills one DPWH line's from the DBM NEP extract); DPWH's foreign-assisted projects equal the DPWH project data's (zone fap) in every version; each version's
listed standby equals its own total line where it prints one.

Usage: build_fap.py <site dir (data/senate/2027)> <data/hgab/2027>
"""
import csv
import json
import os
import re
import sys
from collections import defaultdict
from datetime import datetime, timezone

import duckdb
from rapidfuzz import fuzz

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from versions import BY_KEY  # noqa: E402

DOC = {"I-A": "hb10858-3r-vol-ia", "I-B": "hb10858-3r-vol-ib"}
LUMP = "SUPPORT TO FOREIGN-ASSISTED PROJECTS"
# The unprogrammed purposes name departments their own way; the House page's short names.
UNPROG_DEPT = {"BFAR": "DA", "DEPED": "DepEd", "DOTR": "DOTr", "TESDA": "DOLE"}
# Departments a purpose names that have no programmed foreign-assisted line: the name and explorer page of their row.
NO_PROGRAM_DEPT = {"DILG": ("DEPARTMENT OF THE INTERIOR AND LOCAL GOVERNMENT", "department-of-the-interior-and-local-government")}


def ensure(ok, msg):
    if not ok:
        raise SystemExit(f"build_fap: {msg}")


def fold(s):
    return re.sub(r"[^A-Z0-9]+", "", (s or "").upper())


def loans(t):
    """The loan numbers a title names: "ADB Loan No. 4432-PHI" → 4432, "JICA Loan Nos. PH-P267, PH-P275" → P267, P275."""
    t = (t or "").upper().replace(" ", "")
    return set(re.findall(r"P\d{3}", t)) | set(re.findall(r"(?<!\d)(\d{4,5})-?PH", t)) | set(re.findall(r"PHL-?(\d{2})", t))


def main(site, hgab):
    vs = json.load(open(f"{site}/versions.json"))
    keys = [v["key"] for v in vs["versions"]]
    con = duckdb.connect()
    lines = con.execute(f"""
        select department, agency, activity, fund_source, volume, pdf_page, line, expense_class_code, nep_php, house_bill_php
        from '{hgab}/explorer/downloads/house-bill-2027-lines-vs-nep.parquet' where project_kind ilike 'Foreign%'""").fetchall()
    # Each version's Senate amount by explorer line key; a line under a changed heading with no split given: unknown.
    amount = {}
    for k in keys:
        amount[k] = {}
        for fn in os.listdir(f"{site}/{k}/explorer"):
            d = json.load(open(f"{site}/{k}/explorer/{fn}"))
            amount[k].update(d["lines"])
            for x in d["above"]:
                amount[k][x] = None
    house_fap = json.load(open(f"{hgab}/fap.json"))
    meta = {(fold(p["department"]), fold(p["title"])): p for p in house_fap["projects"]}

    projects = {}
    unknown = 0
    for dept, agency, act, fund, vol, pg, ln, e, nep, house in lines:
        title = re.sub(r"\s+", " ", act or "").strip()
        k = (fold(dept), fold(title))
        p = projects.setdefault(k, {"department": dept, "agency": agency, "title": title,
                                     "nep": 0, "house": 0, "loan": defaultdict(int), "gop": defaultdict(int),
                                     **{f"{v}": 0 for v in keys}, "_page": (vol, pg)})
        part = "loan" if fund == "Loan Proceeds" else "gop"
        key = f"{DOC[vol]}:{pg}:{ln}:{e}"
        p["nep"] += nep or 0
        p["house"] += house or 0
        p[part]["nep"] += nep or 0
        p[part]["house"] += house or 0
        for v in keys:
            x = amount[v].get(key, house or 0)
            if x is None:
                unknown += 1
                x = house or 0
            p[v] += x
            p[part][v] += x
    ensure(unknown == 0, f"{unknown} foreign-assisted lines sit under a heading the Senate changes without the split")
    ensure(len(projects) == len(house_fap["projects"]), f"{len(projects)} projects here, {len(house_fap['projects'])} on the House page")
    ensure(sum(p["house"] for p in projects.values()) == house_fap["totals"]["all"]["house_php"], "House total differs from the House page's")
    # The NEP side is the House page's: it takes one DPWH line the line-by-line matcher left without an NEP side (the
    # Accelerated Bridge Construction Project) from the DBM NEP extract by name.
    for p in projects.values():
        m = meta.get((fold(p["department"]), fold(p["title"])))
        ensure(m, f"no House page project for {p['title'][:60]}")
        p["nep"], p["loan"]["nep"], p["gop"]["nep"] = m["nep_php"] or 0, m["loan_nep_php"] or 0, m["gop_nep_php"] or 0
    ensure(sum(p["nep"] for p in projects.values()) == house_fap["totals"]["all"]["nep_php"], "NEP total differs from the House page's")

    # Unprogrammed: the House bill's purpose "3. Support to Foreign-Assisted Projects" (a lump) and what each version
    # puts in its place, "1. SUPPORT TO FOREIGN-ASSISTED PROJECTS" with lettered items "A. DAR — ...". The committee
    # report prints no total for the heading (the parser folds it into item A's context); the second reading does.
    standby, lump, heading = {}, {}, {}
    for v in keys:
        f = json.load(open(f"{site}/{v}/lines/unprogrammed-appropriations.json"))
        tot = [r for r in f["rows"] if r["kind"] == "class" and r["label"].upper() == "TOTAL"]
        hb = next(r for r in tot if LUMP in (r.get("hb_path") or "").upper())
        lump[v] = {"house": hb["house"], "senate": hb["senate"]}
        ctx = lambda r: re.sub(r"^\d+\.\s*" + LUMP + r"\s*>\s*", "", re.sub(r"\s+", " ", r.get("context") or "").strip().upper())  # noqa: E731
        heading[v] = next((r["senate"] for r in tot if r["status"] == "new" and re.fullmatch(r"\d+\.\s*" + LUMP, ctx(r))), None)
        items = [r for r in tot if r["status"] == "new" and re.match(r"[A-Z]{1,2}\. ", ctx(r))]
        standby[v] = []
        for r in items:
            m = re.match(r"([A-Z]{1,2})\. (\w+) — (.*)", re.sub(r"\s*>\s*", " ", ctx(r)))
            ensure(m, f"{v}: unprogrammed item without a department: {ctx(r)[:80]}")
            standby[v].append({"letter": m[1], "dept": m[2], "title": m[3], "php": r["senate"], "page": r["senate_page"]})
        listed = sum(x["php"] for x in standby[v])
        ensure(heading[v] is None or heading[v] == listed, f"{v}: listed standby {listed:,} differs from its total line {heading[v]}")
    house_lump = lump[keys[0]]["house"]
    ensure(all(x["house"] == house_lump for x in lump.values()), "the House bill's foreign-assisted standby differs between versions")

    # Match each listed purpose to its programmed project in the same department: a shared loan number (and the same
    # "Output n" when the title names one), else a near name (>= 85). A purpose with no programmed project (DILG's
    # AWSPSA, TESDA's Boosting Employability) stays on its own.
    plist = list(projects.values())
    for p in plist:
        p["short"] = (meta.get((fold(p["department"]), fold(p["title"]))) or {}).get("dept_short") or p["department"]
    ratio = lambda a, b: fuzz.token_set_ratio(fold(a), fold(b))  # noqa: E731
    for v in keys:
        taken = {}
        for s in standby[v]:
            d = UNPROG_DEPT.get(s["dept"], s["dept"]).upper()
            cand = [p for p in plist if p["short"].upper() == d]
            ln = loans(s["title"])
            hit = [p for p in cand if ln & loans(p["title"])]
            out = re.search(r"OUTPUT (\d)", s["title"])
            if out and len(hit) > 1:
                hit = [p for p in hit if re.search(rf"Output {out[1]}", p["title"], re.I)] or hit
            best = max(hit or cand, key=lambda p: ratio(s["title"], p["title"]), default=None)
            ok = best is not None and (bool(hit) or ratio(s["title"], best["title"]) >= 85)
            s["project"] = best["title"] if ok else None
            s["dept_short"] = best["short"] if ok else (cand[0]["short"] if cand else s["dept"])
            if ok:
                ensure(best["title"] not in taken, f"{v}: {s['letter']} and {taken.get(best['title'])} both match {best['title'][:60]}")
                taken[best["title"]] = s["letter"]
                best.setdefault("standby", defaultdict(int))[v] += s["php"]

    out_projects = []
    for p in plist:
        m = meta.get((fold(p["department"]), fold(p["title"])), {})
        sb = p.get("standby", {})
        out_projects.append({
            "key": m.get("key"), "department": p["department"], "dept_short": m.get("dept_short") or p["department"],
            "dept_slug": m.get("dept_slug"), "agency": p["agency"], "title": p["title"], "lenders": m.get("lenders", []),
            "nep_php": p["nep"], "house_php": p["house"], "by": {v: p[v] for v in keys},
            "loan": {"nep_php": p["loan"]["nep"], "house_php": p["loan"]["house"], "by": {v: p["loan"][v] for v in keys}},
            "gop": {"nep_php": p["gop"]["nep"], "house_php": p["gop"]["house"], "by": {v: p["gop"][v] for v in keys}},
            "standby": {v: sb.get(v, 0) for v in keys},
            "volume": p["_page"][0], "pdf_page": p["_page"][1], "dpwh_id": m.get("dpwh_id"),
        })
    out_projects.sort(key=lambda x: (x["dept_short"], -(x["nep_php"] or 0)))

    deps = {}
    for x in out_projects:
        d = deps.setdefault(x["department"], {"department": x["department"], "dept_short": x["dept_short"], "dept_slug": x["dept_slug"],
                                              "projects": 0, "nep_php": 0, "house_php": 0, "by": defaultdict(int), "standby": defaultdict(int)})
        d["projects"] += 1
        d["nep_php"] += x["nep_php"]
        d["house_php"] += x["house_php"]
        for v in keys:
            d["by"][v] += x["by"][v]
    # A department's standby is every purpose that names it, with or without a programmed project; one with none of
    # its own (DILG) gets a row with no projects, so the departments add up to the listed total.
    for v in keys:
        for it in standby[v]:
            d = next((d for d in deps.values() if d["dept_short"] == it["dept_short"]), None)
            if d is None:
                ensure(it["dept"] in NO_PROGRAM_DEPT, f"{v}: unprogrammed purpose for {it['dept']}, a department with no foreign-assisted line and no name here")
                name, slug = NO_PROGRAM_DEPT[it["dept"]]
                d = deps.setdefault(name, {"department": name, "dept_short": it["dept_short"], "dept_slug": slug,
                                           "projects": 0, "nep_php": 0, "house_php": 0, "by": defaultdict(int), "standby": defaultdict(int)})
            d["standby"][v] += it["php"]
    for v in keys:
        ensure(sum(d["standby"][v] for d in deps.values()) == sum(it["php"] for it in standby[v]), f"{v}: the departments' standby doesn't add up")
    departments = sorted(({**d, "by": {v: d["by"][v] for v in keys}, "standby": {v: d["standby"][v] for v in keys}} for d in deps.values()),
                         key=lambda d: (-d["nep_php"], -d["standby"][keys[-1]]))

    # DPWH against the DPWH project data, every version.
    dpwh_ids = [r[0] for r in con.execute(f"select id from '{hgab}/dpwh/projects.parquet' where zone = 'fap'").fetchall()]
    dpwh_here = next((d for d in departments if d["dept_short"] == "DPWH"), None)
    checks = []
    for v in keys:
        got = con.execute(f"select sum(senate_php) from '{site}/{v}/dpwh/projects.parquet' where house_id in ({','.join(repr(i) for i in dpwh_ids)})").fetchone()[0]
        ensure(dpwh_here and int(got) == dpwh_here["by"][v], f"{v}: DPWH foreign-assisted {dpwh_here and dpwh_here['by'][v]:,} vs the DPWH project data's {int(got):,}")
        checks.append(f"{v}: DPWH's foreign-assisted projects ₱{int(got):,}, as the DPWH project data")
    checks.append(f"NEP ₱{house_fap['totals']['all']['nep_php']:,} and House bill ₱{house_fap['totals']['all']['house_php']:,} on {len(out_projects)} projects, as the House page")

    tot = lambda f: sum(f(x) for x in out_projects)  # noqa: E731
    data = {
        "schema": 1, "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "versions": keys,
        "totals": {
            "projects": len(out_projects),
            "nep_php": tot(lambda x: x["nep_php"]), "house_php": tot(lambda x: x["house_php"]),
            "by": {v: tot(lambda x, v=v: x["by"][v]) for v in keys},
            "loan": {"nep_php": tot(lambda x: x["loan"]["nep_php"]), "house_php": tot(lambda x: x["loan"]["house_php"]),
                     "by": {v: tot(lambda x, v=v: x["loan"]["by"][v]) for v in keys}},
            "gop": {"nep_php": tot(lambda x: x["gop"]["nep_php"]), "house_php": tot(lambda x: x["gop"]["house_php"]),
                    "by": {v: tot(lambda x, v=v: x["gop"]["by"][v]) for v in keys}},
            "changed": {v: sum(1 for x in out_projects if x["by"][v] != x["house_php"]) for v in keys},
        },
        "unprogrammed": {
            "house_lump_php": house_lump,
            "by": {v: {"lump_php": lump[v]["senate"], "listed_php": sum(s["php"] for s in standby[v]), "printed_total_php": heading[v], "items": standby[v],
                       "matched": sum(1 for s in standby[v] if s["project"])} for v in keys},
        },
        "departments": departments, "projects": out_projects, "checks": checks,
        "sources": {v: BY_KEY[v]["name"] for v in keys},
    }
    os.makedirs(f"{site}/compare", exist_ok=True)
    json.dump(data, open(f"{site}/compare/fap.json", "w"), ensure_ascii=False, indent=1)
    with open(f"{site}/compare/fap.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["department", "agency", "project", "lenders", "nep_php", "house_bill_php"]
                   + [f"senate_{v}_php" for v in keys] + [f"senate_{v}_unprogrammed_php" for v in keys]
                   + ["loan_nep_php", "loan_house_bill_php"] + [f"loan_senate_{v}_php" for v in keys]
                   + ["gop_nep_php", "gop_house_bill_php"] + [f"gop_senate_{v}_php" for v in keys]
                   + ["house_bill_volume", "house_bill_pdf_page"])
        for x in out_projects:
            w.writerow([x["department"], x["agency"], x["title"], "; ".join(x["lenders"]), x["nep_php"], x["house_php"]]
                       + [x["by"][v] for v in keys] + [x["standby"][v] for v in keys]
                       + [x["loan"]["nep_php"], x["loan"]["house_php"]] + [x["loan"]["by"][v] for v in keys]
                       + [x["gop"]["nep_php"], x["gop"]["house_php"]] + [x["gop"]["by"][v] for v in keys]
                       + [x["volume"], x["pdf_page"]])
    t = data["totals"]
    u = data["unprogrammed"]["by"]
    print(f"fap: {t['projects']} projects; NEP {t['nep_php']:,} → House {t['house_php']:,} → "
          + " → ".join(f"{v} {t['by'][v]:,}" for v in keys)
          + f"; unprogrammed lump {house_lump:,} → " + ", ".join(f"{v} listed {u[v]['listed_php']:,} ({len(u[v]['items'])}, {u[v]['matched']} matched)" for v in keys),
          file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:3])
