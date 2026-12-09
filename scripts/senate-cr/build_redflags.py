"""PBC's red-flag basket through every Senate version: data/senate/2027/compare/redflags.json and redflags.csv, for
/senate/2027/red-flags (Jason, 2026-12-09: "let's make our own red flags page for senate and see how close we get",
after a claim that the Senate had addressed almost 70% of the red flags).

The basket is the People's Budget Coalition's (src/lib/hgab-redflags.ts, the House bill page /hgab/2027/1T-redflags):
23 budget lines in three groups, plus unprogrammed appropriations. That module says where each line stands in our House
bill data, and this reads the same place in each Senate version:
  line       one or more explorer lines (a department, an agency, or every top-most line whose name matches): each House
             bill line's amount in the version (<v>/explorer/<dept>.json, else the House bill's), plus any line the
             version inserts under the same heading (<v>/lines/<dept>.json, its heading path names the line);
  change     as `line`, but PBC's level is its own: the version's level is PBC's House figure moved by our change;
  dpwh       DPWH programs: the House projects' amounts in the version (compare/dpwh/projects.parquet) plus the
             projects the version inserts, by the program their annex heading names (<work>/<v>/annex_a4.json;
             the project files leave most insertions without a program);
  TUPAD      its special provision's amount (the NEP's and House bill's from the module; a version's from its
             Annex B when it rewrites the provision, else the House bill's);
  pbc        PBC's own tally (confidential and intelligence funds): no Senate figure, left out of the totals.

Measures, per version: how much of what the House added to the lines it raised the version takes back (capped at the
House's own increase, so a cut below the NEP doesn't count twice), and line by line where each ends against the NEP
and the House bill; the same for each group. And for DPWH projects, the share of the House projects carrying a red
flag in the project reviewer (documents/review.json) that the version removes, and the version's own insertions.

Checks (the build stops on a failure): every House amount equals the module's (so the House bill page's); each DPWH
program's projects add up to the module's House amount, and every version's DPWH programs plus insertions to its DPWH
total; a line under a heading the version amends without its split matches the heading's printed total.

Usage: build_redflags.py <site dir (data/senate/2027)> <data/hgab/2027> <work dir (data/senate-build/2027)> <basket.json>
"""
import csv
import json
import os
import re
import sys
from datetime import datetime, timezone

import duckdb

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from versions import BY_KEY  # noqa: E402


def ensure(ok, msg):
    if not ok:
        raise SystemExit(f"build_redflags: {msg}")


def segs(r):
    return [s.strip() for s in re.split(r"\s*>\s*", re.sub(r"\s+", " ", r.get("context") or "")) if s.strip()]


def leaves(node, out):
    for x in node.get("x") or []:
        out.append((f"{x['p'][0]}:{x['p'][1]}:{x['p'][3]}:{x['e']}" if x.get("p") else None, x["h"]))
    for c in node.get("c") or []:
        leaves(c, out)


def doc_of(v, role):
    return next(d["key"] for d in v["documents"] if d["role"] == role)


def dpwh_program(path):
    """The DPWH program an inserted project's annex heading names."""
    if len(path) > 1 and path[1].upper().startswith("CONVERGENCE"):
        return "Convergence and Special Support Program"
    if len(path) > 1 and path[1].upper().startswith("ORGANIZATIONAL OUTCOME 2"):
        return "Flood Management Program"
    if len(path) > 2 and (path[1].upper().startswith("ORGANIZATIONAL OUTCOME 1") or path[1].upper().startswith("LOCALLY-FUNDED")):
        return path[2]
    return None


def main(site, hgab, work, basket_path):
    B = json.load(open(basket_path))
    vs = json.load(open(f"{site}/versions.json"))["versions"]
    keys = [v["key"] for v in vs]
    V = {v["key"]: v for v in vs}
    con = duckdb.connect()
    checks, lines_out = [], []

    # The DPWH projects each version inserts, by the program their heading names.
    inserted, inserted_n = {}, {}
    for k in keys:
        a4 = json.load(open(f"{work}/{k}/annex_a4.json"))
        rows = [r for r in a4 if r["kind"] == "project" and not r.get("gab") and (r.get("sv") or 0) > 0]
        by, nn = {}, {}
        for r in rows:
            p = dpwh_program(r["path"])
            ensure(p, f"{k}: an inserted DPWH project under {' > '.join(r['path'][:3])} names no program")
            by[p] = by.get(p, 0) + r["sv"]
            nn[p] = nn.get(p, 0) + 1
        inserted_n[k] = nn
        got = con.execute(f"select coalesce(sum({k}_php), 0) from '{site}/compare/dpwh/projects.parquet' where house_id is null").fetchone()[0]
        ensure(int(got) == sum(by.values()), f"{k}: inserted DPWH projects ₱{sum(by.values()):,} by heading vs ₱{int(got):,} in the project data")
        inserted[k] = by
    dpwh_total = {k: int(con.execute(f"select sum(coalesce({k}_php, 0)) from '{site}/compare/dpwh/projects.parquet'").fetchone()[0]) for k in keys}
    dpwh_seen = {k: 0 for k in keys}
    dpwh_all_programs = {r[0] for r in con.execute(f"select distinct program from '{site}/compare/dpwh/projects.parquet' where program is not null").fetchall()}

    for ln in B["lines"]:
        bill = ln["bill"]
        out = {"key": ln["key"], "group": ln["group"], "kind": bill["kind"], "pages": {}, "new_rows": {}, "doc": {}}
        if ln.get("provision"):
            # TUPAD: the special provision that sets its amount. The NEP's and the House bill's provision covers TUPAD and
            # the Government Internship Program together; a version that gives each its own provision (the second
            # reading) is counted as their sum, like for like, with the parts kept.
            out["kind"] = "provision"
            out["nep"], out["house"] = ln["provision"]["nep"]["php"], ln["provision"]["house"]["php"]
            out["by"], out["parts"] = {}, {}

            def amount(rows, pattern, what):
                hit = [r for r in rows if re.search(pattern, (r.get("amended_text") or "") + " " + (r.get("instruction") or ""), re.I)]
                ensure(len(hit) <= 1, f"{k}: {len(hit)} provisions for {what}")
                if not hit:
                    return None, None
                m = re.search(pattern + r".*?\(P\s*([\d,]+)\)", (hit[0].get("amended_text") or "") + " " + (hit[0].get("instruction") or ""), re.I | re.S)
                ensure(m, f"{k}: the amount in the provision for {what}")
                return int(m[1].replace(",", "")), hit[0]["senate_pdf_page"]
            for k in keys:
                b = json.load(open(f"{work}/{k}/annex_b.json"))
                tupad, tp = amount(b, r"\(TUPAD\)\. The amount of", "TUPAD")
                gip, gp = amount(b, r"GOVERNMENT INTERNSHIP PROGRAM\. THE AMOUNT OF", "the Government Internship Program")
                ensure((tupad is None) == (gip is None), f"{k}: TUPAD and the internship program rewritten one without the other")
                if tupad is None:
                    out["by"][k] = out["house"]
                    continue
                out["by"][k] = tupad + gip
                out["parts"][k] = {"tupad": tupad, "gip": gip}
                out["pages"][k] = sorted({tp, gp})
                out["doc"][k] = doc_of(V[k], "annex_b")
        elif bill["kind"] in ("line", "change"):
            ref = bill["ref"]
            hd = json.load(open(f"{hgab}/explorer/d/{ref['dept']}.json"))
            out["dept"] = ref["dept"]
            sc = ref["scope"]
            by = {}
            for k in keys:
                sd = json.load(open(f"{site}/{k}/explorer/{ref['dept']}.json"))
                lf = json.load(open(f"{site}/{k}/lines/{ref['dept']}.json"))["rows"]
                changed = [r for r in lf if r["label"].upper() == "TOTAL" and (r["status"] in ("new", "new_class") or r["house"] != r["senate"])]
                if sc == "department":
                    house, by[k] = hd["house"], sd["senate"]
                    pages = [r["senate_page"] for r in changed]
                elif "agency" in sc:
                    rx = re.compile(sc["agency"])
                    ids = [a["id"] for a in hd["agencies"] if rx.search(a["name"])]
                    names = [a["name"] for a in hd["agencies"] if rx.search(a["name"])]
                    house, by[k] = sum(a["house"] for a in hd["agencies"] if a["id"] in ids), sum(sd["agencies"][i]["senate"] for i in ids)
                    pages = [r["senate_page"] for r in changed if (r.get("agency") or "").upper() in {n.upper() for n in names}]
                else:
                    rx = re.compile(sc["label"])
                    lrx = re.compile(sc["label"].strip("^$"), re.I)
                    hits = []

                    def walk(ns):
                        for n in ns:
                            (hits.append(n) if rx.search(n["l"]) else walk(n.get("c") or []))
                    for a in hd["agencies"]:
                        walk(a["tree"])
                    lv = []
                    for n in hits:
                        leaves(n, lv)
                    house = sum(h for _, h in lv)
                    above = set(sd["above"])
                    amt = sum(sd["lines"].get(kk, h) if kk else h for kk, h in lv)
                    mine = [r for r in changed if any(lrx.search(s) for s in segs(r)) or lrx.search(r.get("hb_path") or "")]
                    new = [r for r in mine if r["status"] == "new"]
                    amt += sum(r["senate"] or 0 for r in new)
                    if any(kk in above for kk, _ in lv):
                        printed = [r["senate"] for r in mine if segs(r) and lrx.search(segs(r)[-1])]
                        ensure(amt in printed, f"{k} {ln['key']}: ₱{amt:,} under an amended heading, printed {printed}")
                        checks.append(f"{k}: {ln['short']} ₱{amt:,}, the heading's printed total")
                    by[k] = amt
                    pages = [r["senate_page"] for r in mine]
                    out["new_rows"][k] = [{"title": " > ".join(segs(r)), "php": r["senate"], "page": r["senate_page"]} for r in new]
                ensure(house == ref["house"], f"{ln['key']}: House ₱{house:,} here, ₱{ref['house']:,} in the module")
                out["pages"][k] = sorted({p for p in pages if p})
                out["doc"][k] = doc_of(V[k], "annex_a")
            if bill["kind"] == "line":
                out["nep"], out["house"], out["by"] = ref["nep"], ref["house"], by
            else:
                # PBC's level is its own; ours moves it by our change.
                out["nep"], out["house"] = ln["nep"], ln["house"]
                out["by"] = {k: ln["house"] + by[k] - ref["house"] for k in keys}
                out["ours"] = {"nep": ref["nep"], "house": ref["house"], "by": by}
        elif bill["kind"] == "dpwh":
            ref = bill["ref"]
            progs = ref["programs"]
            ensure(set(progs) <= dpwh_all_programs, f"{ln['key']}: unknown program in {progs}")
            pl = ",".join("'" + p.replace("'", "''") + "'" for p in progs)
            row = con.execute(f"""select sum(house_php) filter (where house_id is not null), {", ".join(f"sum(coalesce({k}_php, 0)) filter (where house_id is not null)" for k in keys)}
                                  from '{site}/compare/dpwh/projects.parquet' where program in ({pl})""").fetchone()
            ensure(int(row[0]) == ref["house"], f"{ln['key']}: House ₱{int(row[0]):,} here, ₱{ref['house']:,} in the module")
            out["nep"], out["house"] = ref["nep"], ref["house"]
            out["by"], out["inserted"], out["inserted_n"] = {}, {}, {}
            for i, k in enumerate(keys):
                ins = sum(inserted[k].get(p, 0) for p in progs)
                out["inserted_n"][k] = sum(inserted_n[k].get(p, 0) for p in progs)
                out["by"][k] = int(row[1 + i]) + ins
                out["inserted"][k] = ins
                dpwh_seen[k] += out["by"][k]
                out["doc"][k] = doc_of(V[k], "dpwh")
            out["programs"] = progs
        else:
            out["nep"], out["house"], out["by"] = ln["nep"], ln["house"], None
        lines_out.append(out)

    # The six DPWH lines cover every program but the rest of DPWH (support, other programs): what's left must be the
    # same projects in every version, so programs + insertions add up.
    for k in keys:
        rest = dpwh_total[k] - dpwh_seen[k]
        unplaced = sum(v for p, v in inserted[k].items() if not any(p in l.get("programs", []) for l in lines_out))
        checks.append(f"{k}: DPWH ₱{dpwh_total[k]:,} = PBC's six programs ₱{dpwh_seen[k]:,} + other programs ₱{rest:,} (insertions outside the six: ₱{unplaced:,})")
        ensure(rest >= 0, f"{k}: the six DPWH programs exceed DPWH's total")

    ua = {"nep": B["unprogrammed"]["exact"], "house": B["unprogrammed"]["exact"],
          "by": {k: json.load(open(f"{site}/{k}/explorer/unprogrammed-appropriations.json"))["senate"] for k in keys}}

    known = [l for l in lines_out if l["by"] is not None]

    def total(ls):
        return {"nep": sum(l["nep"] for l in ls), "house": sum(l["house"] for l in ls), "by": {k: sum(l["by"][k] for l in ls) for k in keys}}

    def taken_back(ls):
        """What the House added to the lines it raised, and how much each version takes back (at most the increase)."""
        up = [l for l in ls if l["house"] > l["nep"]]
        added = sum(l["house"] - l["nep"] for l in up)
        out = {"lines": len(up), "added": added, "by": {}}
        for k in keys:
            back = sum(min(max(l["house"] - l["by"][k], 0), l["house"] - l["nep"]) for l in up)
            out["by"][k] = {"back": back, "share": round(back / added, 4) if added else None,
                            "to_nep": sum(1 for l in up if l["by"][k] <= l["nep"]),
                            "partly": sum(1 for l in up if l["nep"] < l["by"][k] < l["house"]),
                            "kept": sum(1 for l in up if l["by"][k] == l["house"]),
                            "higher": sum(1 for l in up if l["by"][k] > l["house"])}
        return out

    groups = []
    for g in B["groups"]:
        gl = [l for l in known if l["group"] == g["key"]]
        groups.append({**g, **total(gl), "lines": len(gl), "taken_back": taken_back(gl),
                       "left_out": [l["key"] for l in lines_out if l["group"] == g["key"] and l["by"] is None]})
    programmed = total(known)
    data_all = {"nep": programmed["nep"] + ua["nep"], "house": programmed["house"] + ua["house"],
                "by": {k: programmed["by"][k] + ua["by"][k] for k in keys}}

    # DPWH projects with red flags in the project reviewer: the share each version removes.
    ix = json.load(open(f"{hgab}/documents/review.json"))
    fl = ix["flags"]
    ins_flag = next(i for i, f in enumerate(fl) if f["code"] == "potential-nep-insertion")
    auto = (ix.get("auto") or {}).get("rows", {})
    unchecked = set((ix.get("unchecked") or {}).get("rows") or [])
    rv = {}
    for r in ix["rows"]:
        if r[0] in unchecked or r[1] in rv:
            continue
        real = [f for f in r[7] if not fl[f].get("computed")]
        rv[r[1]] = {"ins": ins_flag in r[7], "five": len(real) >= 5, "nodocs": r[0] in auto}
    cols = ", ".join(f"{k}_status, coalesce({k}_php, 0)" for k in keys)
    proj = con.execute(f"select house_id, house_php, {cols} from '{site}/compare/dpwh/projects.parquet' where house_id is not null").fetchall()
    sets = {"all": lambda f: True, "insertion": lambda f: f["ins"], "no_key_documents": lambda f: f["nodocs"], "five_plus": lambda f: f["five"]}
    flags = {}
    for name, test in sets.items():
        rows = [p for p in proj if p[0] in rv and test(rv[p[0]])]
        g = {"n": len(rows), "house": int(sum(p[1] for p in rows)), "by": {}}
        for i, k in enumerate(keys):
            cut = [p for p in rows if p[2 + 2 * i] == "cut"]
            g["by"][k] = {"removed_n": len(cut), "removed": int(sum(p[1] for p in cut)), "senate": int(sum(p[3 + 2 * i] for p in rows))}
        flags[name] = g
    flags["checked"] = len(rv)
    flags["projects"] = len(proj)
    ins_rows = {k: con.execute(f"""select count(*), coalesce(sum({k}_php), 0), count(*) filter (where undocumented), coalesce(sum({k}_php) filter (where undocumented), 0)
                                   from '{site}/compare/dpwh/projects.parquet' where house_id is null and {k}_status in ('added', 'restored')""").fetchone() for k in keys}
    flags["inserted"] = {k: {"n": r[0], "senate": int(r[1]), "undocumented_n": r[2], "undocumented": int(r[3])} for k, r in ins_rows.items()}

    data = {
        "schema": 1, "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "versions": keys,
        "lines": lines_out, "groups": groups, "unprogrammed": ua, "programmed": programmed, "all": data_all,
        "taken_back": taken_back(known), "projects": flags, "checks": checks,
        "sources": {k: BY_KEY[k]["name"] for k in keys},
    }
    os.makedirs(f"{site}/compare", exist_ok=True)
    json.dump(data, open(f"{site}/compare/redflags.json", "w"), ensure_ascii=False, indent=1)
    names = {l["key"]: (l["name"], l["group"]) for l in B["lines"]}
    with open(f"{site}/compare/redflags.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["group", "line", "how", "nep_php", "house_bill_php"] + [f"senate_{k}_php" for k in keys])
        for l in lines_out:
            w.writerow([l["group"], names[l["key"]][0], l["kind"], l["nep"], l["house"]] + [(l["by"] or {}).get(k, "") for k in keys])
        w.writerow(["unprogrammed", B["unprogrammed"]["name"], "line", ua["nep"], ua["house"]] + [ua["by"][k] for k in keys])
    tb = data["taken_back"]
    print(f"redflags: {len(known)} of {len(lines_out)} lines; NEP {programmed['nep']:,} → House {programmed['house']:,} → "
          + " → ".join(f"{k} {programmed['by'][k]:,}" for k in keys)
          + f"; of the House's +{tb['added']:,} on {tb['lines']} lines taken back: " + ", ".join(f"{k} {tb['by'][k]['share']:.1%}" for k in keys)
          + "; groups: " + "; ".join(f"{g['key']} " + ", ".join(f"{k} {g['taken_back']['by'][k]['share']:.1%}" for k in keys if g['taken_back']['by'][k]['share'] is not None) for g in groups),
          file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:5])
