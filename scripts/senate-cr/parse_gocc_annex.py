"""Adds the lines of the Senate's government-corporation annexes to the parsed Annex A.

Where the Senate gives a corporation budget the House bill doesn't have, Annex A prints only the agency and its total
("A.3. National Tobacco Administration ... 300,000 / SEE ANNEX A-6 FOR THE DETAILS") and a separate annex prints the
agency as the GAA would: the National Tobacco Administration (Annex A-6 on second and third reading) and the Tourism
Infrastructure and Enterprise Zone Authority and Tourism Promotions Board (Annex A-7; Annex A-5 of the committee
report). Without their lines the Senate's own projects there (a ₱300M NTA building, the Pink Mosque, TPB's marketing
program) showed up nowhere, and the bicam counted them as its own insertions.

Each annex agency's "New Appropriations, by Program/Activities/Projects" table becomes Annex A `class` records, an
expense class row and a TOTAL row per line (amounts in thousands, like Annex A), placed right after that agency's
`agency_total` record in Annex A. `pdf_page` is that Annex A page (where the agency, its total and the pointer to the
annex are printed); `source_doc` and `source_page` say where the lines themselves are. The expense class is the one
class the agency's "by Object of Expenditures" table has (each of these is all MOOE); the build stops if there are
several, if an agency isn't in Annex A, or if its lines don't add up to its Annex A total and the annex's own total.

Needs poppler-utils (pdftotext), as the bicam build does.
Usage: parse_gocc_annex.py <annex_a.json> <annex pdf> [<annex pdf> ...]   (rewrites annex_a.json; safe to run again)
"""
from __future__ import annotations

import json
import os
import re
import sys

import subprocess

AGENCY = re.compile(r"^([A-Z]{1,2}\.\d+)\.\s+(.+)$")
INSTR = re.compile(r"^On page (\d+),\s*(.+?insert the following:)\s*$", re.I)
AMOUNT = re.compile(r"^[P₱]?\d[\d,]*$")
CLASSES = {"Personal Services": "PS", "Personnel Services": "PS",
           "Maintenance and Other Operating Expenses": "MOOE", "Capital Outlays": "CO", "Financial Expenses": "FinEx"}


def norm(s: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower().replace("ñ", "n"))


def lines_of(pdf_path: str) -> list[dict]:
    """Every text line, in reading order (poppler's pdftotext -layout; pdfplumber splits these letter-spaced pages into
    single characters): its words left of the amounts, its amounts (pesos), its indent (in characters) and page."""
    text = subprocess.run(["pdftotext", "-layout", pdf_path, "-"], check=True, capture_output=True, text=True).stdout
    out = []
    for pi, page in enumerate(text.split("\f"), 1):
        for raw in page.splitlines():
            if not raw.strip():
                continue
            words, amts = [], []
            for m in re.finditer(r"\S+", raw):
                t = m.group(0)
                if t in ("P", "₱"):
                    continue
                if AMOUNT.match(t) and (amts or m.start() > 45):
                    amts.append(int(t.lstrip("P₱").replace(",", "")))
                else:
                    words.append(t)
            out.append({"text": " ".join(words), "amts": amts, "x0": len(raw) - len(raw.lstrip()), "page": pi})
    return out


SECTION = re.compile(r"^(PROJECT\(S\)|PROJECTS|REGULAR PROGRAMS?|REGULAR PROGRAM\(S\))$")


def parse_annex(pdf_path: str) -> list[dict]:
    """The annex's agencies: number, name, the House bill page and instruction, total (pesos), classes (thousands), lines.

    In the by-program/activities/projects table, lines without amounts are headings or the first lines of a title that
    wraps: when an amount line comes, the lines just above it at its indent are its title and the others are headings
    (a heading replaces those at its indent or deeper)."""
    ls = lines_of(pdf_path)
    agencies, cur, instr, mode = [], None, None, None
    stack: list[dict] = []
    pending: list[dict] = []
    for l in ls:
        t = l["text"]
        m = INSTR.match(t)
        if m:
            instr = (int(m.group(1)), m.group(2)[0].upper() + m.group(2)[1:])
            continue
        m = AGENCY.match(t)
        if m and not l["amts"] and t.upper() == t:
            cur = {"no": m.group(1), "name": m.group(2).strip(), "instr": instr, "lines": [], "classes": {}, "total": None}
            agencies.append(cur)
            mode = None
            continue
        if cur is None:
            continue
        if t.startswith("New Appropriations, by Program/Activities/Projects"):
            mode, stack, pending = "paps-head", [], []
            continue
        if t.startswith("New Appropriations, by Object"):
            mode = "objects"
            continue
        if mode == "paps-head":
            if SECTION.match(t):
                mode, stack = "paps", [l]
            continue
        if mode == "paps":
            if t.startswith("TOTAL NEW APPROPRIATIONS"):
                cur["total"] = l["amts"][-1] if l["amts"] else None
                mode = None
            elif t.startswith(("Sub-total", "Total,")):
                pending = []
            elif not l["amts"]:
                pending.append(l)
            else:
                k = len(pending)
                while k and pending[k - 1]["x0"] == l["x0"]:
                    k -= 1
                for h in pending[:k]:
                    while stack and stack[-1]["x0"] >= h["x0"]:
                        stack.pop()
                    stack.append(h)
                title = " ".join(x["text"] for x in pending[k:] + [l] if x["text"])
                cur["lines"].append({"context": [h["text"] for h in stack] + [title], "amount": l["amts"][-1],
                                     "page": l["page"]})
                pending = []
            continue
        if mode == "objects":
            m = re.match(r"^Total (.+)$", t)
            if m and m.group(1) in CLASSES and l["amts"]:
                k = CLASSES[m.group(1)]
                cur["classes"][k] = cur["classes"].get(k, 0) + l["amts"][-1]
            elif t.startswith("TOTAL NEW APPROPRIATIONS"):
                mode = None
    return agencies


def main() -> None:
    annex_a_path, pdfs = sys.argv[1], sys.argv[2:]
    recs = json.load(open(annex_a_path))
    recs = [r for r in recs if not r.get("source_doc")]  # safe to run again
    for pdf_path in pdfs:
        doc = os.path.basename(pdf_path)
        for ag in parse_annex(pdf_path):
            at = [i for i, r in enumerate(recs) if r["kind"] == "agency_total" and r["agency_no"] == ag["no"]
                  and norm(r["agency"]) == norm(ag["name"])]
            if len(at) != 1:
                sys.exit(f"{doc}: {ag['no']} {ag['name']} is in Annex A {len(at)} times (want once)")
            head = recs[at[0]]
            classes = {k: v for k, v in ag["classes"].items() if v}
            if len(classes) != 1:
                sys.exit(f"{doc}: {ag['no']} {ag['name']}: expense classes {classes}, want exactly one")
            cls = next(iter(classes))
            total = sum(x["amount"] for x in ag["lines"])
            if not ag["lines"] or total != ag["total"] or total != classes[cls] * 1000 or total != (head["inc"] or 0) * 1000:
                sys.exit(f"{doc}: {ag['no']} {ag['name']}: lines add up to {total:,}, annex total {ag['total']}, "
                         f"{cls} {classes[cls]:,} thousand, Annex A increase {head['inc']} thousand")
            hb_page, instruction = ag["instr"] or (head["hb_page"], None)
            new = []
            for x in ag["lines"]:
                amt = x["amount"] // 1000
                for label in (cls, "TOTAL"):
                    new.append({
                        "kind": "class", "subtotal": False, "dept_no": head["dept_no"], "dept": head["dept"],
                        "agency_no": head["agency_no"], "agency": head["agency"], "volume": head["volume"],
                        "hb_page": hb_page, "hb_line": None, "context": x["context"], "label": label,
                        "gab": 0, "inc": amt, "dec": 0, "net": amt, "sv": amt, "deleted": False,
                        "instruction": instruction, "pdf_page": head["pdf_page"], "page_label": head.get("page_label"),
                        "source_doc": doc, "source_page": x["page"],
                    })
            recs[at[0] + 1:at[0] + 1] = new
            print(f"{doc}: {ag['no']} {ag['name']}: {len(ag['lines'])} line(s), {total:,} ({cls})")
    json.dump(recs, open(annex_a_path, "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
