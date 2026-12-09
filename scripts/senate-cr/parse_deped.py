"""The second reading's DepEd annexes: the schools behind its Basic Education Facilities amounts.

A-2.b (School Building Program) and A-2.c (Last Mile Schools Program) list one row per school building:
region > province > legislative district headings with totals, then each project (school ID, name,
implementing modality, amount in pesos), its name wrapping over the lines above the amount. A-2.a lists the
non-implementing-unit secondary schools whose MOOE the Senate adds, under Operation of Schools, with the House
bill and Senate PS / MOOE / total and the increase.

The House bill has none of these lists (its Basic Education Facilities are lump sums by office), so every row
is the Senate's own detail. Checks: every heading equals the sum of the projects under it, the projects add up
to the printed grand total; A-2.a's rows add up to its two Operation of Schools totals.

Usage: parse_deped.py list <A-2.b or A-2.c pdf> <out.json>
       parse_deped.py niu <A-2.a pdf> <out.json>
"""
import json
import os
import re
import sys

import pdfplumber

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdfwords import amount, page_words, visual_lines  # noqa: E402

SCHOOL_ID = re.compile(r"^\d{6}$")
NAME_X = 160      # project names start right of this; headings left of it
MODALITY_X = 410  # the implementing modality column starts here
AMOUNT_X = 490    # amounts start here


def parse_list(pdf_path):
    pdf = pdfplumber.open(pdf_path)
    rows, block = [], None
    for pi, page in enumerate(pdf.pages):
        words = page_words(page)
        hdr = [w for w in words if w["text"] == "AMOUNT"]
        top = hdr[0]["bottom"] + 4 if hdr else 0
        for ln in visual_lines([w for w in words if w["top"] > top]):
            ws = ln["words"]
            if all(re.match(r"^(\d{1,3}|Page|of)$", w["text"]) for w in ws):
                continue  # the page number ("1 of 17")
            amt = next((amount(w["text"]) for w in reversed(ws) if w["x0"] > AMOUNT_X and amount(w["text"]) is not None), None)
            sid = next((w["text"] for w in ws if SCHOOL_ID.match(w["text"]) and w["x1"] < NAME_X + 40), None)
            name = " ".join(w["text"] for w in ws if NAME_X < w["x0"] < MODALITY_X and w["text"] != sid)
            mod = " ".join(w["text"] for w in ws if MODALITY_X <= w["x0"] < AMOUNT_X)
            first = next((w for w in ws if w["text"] != sid), None)
            # A heading starts at the left (region, province, district) and may run into the name column.
            if first and first["x0"] < 120 and amt is not None:
                head = " ".join(w["text"] for w in ws if w["x0"] < AMOUNT_X and w["text"] != sid)
                level = 0 if head.startswith("GRAND TOTAL") else {53: 1, 72: 2, 91: 3}.get(round(ws[0]["x0"]))
                if level is None:  # A-2.c indents a little further
                    level = 1 if ws[0]["x0"] < 66 else 2 if ws[0]["x0"] < 90 else 3
                rows.append({"kind": "heading", "level": level, "name": head, "amount": amt, "pdf_page": pi + 1})
                block = None
                continue
            if block is None:
                block = {"kind": "project", "name": [], "modality": [], "school_id": None, "pdf_page": pi + 1}
            if name:
                block["name"].append(name)
            if mod:
                block["modality"].append(mod)
            if sid:
                block["school_id"] = sid
            if amt is not None:
                block["amount"] = amt
                rows.append(block)
                block = None
    out, path = [], {}
    for r in rows:
        if r["kind"] == "heading":
            path = {k: v for k, v in path.items() if k < r["level"]}
            path[r["level"]] = r["name"]
            out.append(r)
            continue
        out.append({"kind": "project", "school_id": r["school_id"], "name": " ".join(r["name"]),
                    "modality": " ".join(r["modality"]), "amount": r["amount"], "pdf_page": r["pdf_page"],
                    "region": path.get(1), "province": path.get(2), "district": path.get(3)})
    # Checks: each heading = the projects under it (until the next heading of its level or above).
    bad = []
    for i, r in enumerate(out):
        if r["kind"] != "heading":
            continue
        s = 0
        for x in out[i + 1:]:
            if x["kind"] == "heading" and x["level"] <= r["level"]:
                break
            if x["kind"] == "project":
                s += x["amount"]
        if s != r["amount"]:
            bad.append((r["name"], r["amount"], s))
    return out, bad


def parse_niu(pdf_path):
    """A-2.a: one page; rows are House bill PS / MOOE / total, Senate PS / MOOE / total, increase PS / MOOE / total."""
    page = pdfplumber.open(pdf_path).pages[0]
    words = page_words(page)
    out, program = [], None
    for ln in visual_lines([w for w in words if w["top"] > 150]):
        ws = ln["words"]
        nums = [w for w in ws if w["x0"] > 330 and re.match(r"^[\d, ]+$", w["text"])]
        # Kerning splits a few amounts ("2 ,717,000", "3 3,393,000"): join pieces closer than a column gap.
        vals, cur = [], None
        for w in nums:
            if cur and w["x0"] - cur["x1"] < 6:
                cur = {**cur, "text": cur["text"] + w["text"], "x1": w["x1"]}
            else:
                if cur:
                    vals.append(cur)
                cur = dict(w)
            if w is nums[-1]:
                vals.append(cur)
        text = " ".join(w["text"] for w in ws if w not in nums)
        page_ref = re.match(r"^(\d{3})\s+(.*)$", text)
        ref, text = (int(page_ref.group(1)), page_ref.group(2)) if page_ref else (None, text)
        if not vals or text.startswith(("PS ", "VOLUME", "Volume")):
            continue
        inserted = text.startswith("<insert>")
        text = text.replace("<insert>", "").strip()
        amts = [amount(v["text"].replace(" ", "")) for v in vals]
        if text.startswith("Operation of Schools"):
            program = text
        out.append({"hb_page": ref, "name": text, "program": program, "inserted": inserted,
                    "increase": amts[-1], "senate_total": amts[-2] if len(amts) >= 2 else None, "amounts": amts,
                    "kind": "program" if text.startswith("Operation of Schools") else
                    "region" if text.startswith("Region") else "division" if text.startswith("Division") else "school"})
    bad = []
    for p in (r for r in out if r["kind"] == "program"):
        s = sum(r["increase"] for r in out if r["kind"] == "school" and r["program"] == p["name"])
        if s != p["increase"]:
            bad.append((p["name"], p["increase"], s))
    return out, bad


def main(kind, pdf_path, out_path):
    out, bad = (parse_list if kind == "list" else parse_niu)(pdf_path)
    json.dump(out, open(out_path, "w"), indent=1, ensure_ascii=False)
    proj = [r for r in out if r["kind"] in ("project", "school")]
    total = next((r["amount"] for r in out if r.get("level") == 0), None) if kind == "list" else \
        sum(r["increase"] for r in out if r["kind"] == "program")
    got = sum(r.get("amount") or r.get("increase") or 0 for r in proj)
    print(f"{len(proj)} rows, {got:,} vs printed {total:,}; headings that don't add up: {len(bad)} {bad[:3]}",
          file=sys.stderr)
    if bad or got != total:
        sys.exit(f"{pdf_path}: the rows don't add up to the printed totals")


if __name__ == "__main__":
    main(*sys.argv[1:4])
