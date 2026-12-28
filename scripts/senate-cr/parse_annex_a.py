"""Annex A of the Senate committee report on HB 10858: line-by-line amendments.

Each amended row cites the House bill page and line it changes, then gives five columns in thousand
pesos: House bill (GAB), increase, decrease, net change, Senate committee report (SV).

Usage: parse_annex_a.py <Annex A pdf> <out.json>
Writes one record per amount row, in document order, with its department, agency, the text lines
above it (item name, region, operating unit), the cited HB volume/page/line, and any instruction
("Between lines 47 and 49, insert ...") in force. Bracketed rows ([MOOE]) are deletions.
"""
import json
import re
import sys

import pdfplumber

sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))

from pdfwords import amount, page_words, visual_lines

COLS = ("gab", "inc", "dec", "net", "sv")
CLASS_LABELS = {
    "PS", "MOOE", "CO", "FINEX", "TOTAL", "FAPS", "LOAN PROCEEDS", "GOP COUNTERPART",
    "SUB-TOTAL", "SUBTOTAL", "GRANT PROCEEDS",
}
ROMAN = re.compile(r"^[IVXL]+\.$")
# An agency heading: "A.3." or, where the Senate inserts an agency and renumbers the ones after it, "A.[3]4."
# (the House bill's number struck out in brackets, then the Senate's); the record keeps the Senate's number.
AGENCY = re.compile(r"^[A-Z]{1,2}(\.(\[\d+\])?\d+)?\.?$")
REF_PAGE = re.compile(r"^\d{1,4}$")
REF_LINE = re.compile(r"^\d{1,3}(\s*-\s*\d{1,3})?$")
INSTR = re.compile(
    r"^(Between|On page|On line|On lines|From line|From lines|In line|In lines|After line|Before line|Insert|Delete|"
    r"Under|Below|Above|Lines?\s+\d)", re.I)


def roman(t):
    v = {"I": 1, "V": 5, "X": 10, "L": 50}
    t = t.rstrip(".")
    return sum(-v[a] if i + 1 < len(t) and v[a] < v[t[i + 1]] else v[a] for i, a in enumerate(t))


# The table of contents ("XXV. DEPARTMENT OF TOURISM ... 179 - 180"): a department heading the line-by-line pages print
# without its numeral (the 2nd and 3rd reading's "DEPARTMENT OF TOURISM", p. 189) takes its number from here.
TOC_LINE = re.compile(r"^([IVXL]+)\.\s+(.+?)\s+\d{1,3}(\s*-\s*\d{1,3})?$")


def dept_key(name):
    return re.sub(r"[^A-Z]", "", name.upper())


# Inserted blocks. Annex A prints a line the Senate inserts with its amount at every level of its place: the project, then
# its region, then its office ("CAMIGUIN AIRPORT 100,000 / NATIONAL CAPITAL REGION (NCR) 100,000 / CENTRAL OFFICE
# 100,000"), or a region above its regional office (DepEd, pp. 33-53). Only the deepest is the line; the others are its
# totals.
PLACE_REGION = re.compile(r"^(REGION\s*[IVX\d]|NATIONAL CAPITAL REGION|CORDILLERA ADMINISTRATIVE|NEGROS ISLAND REGION|"
                          r"BANGSAMORO AUTONOMOUS|AUTONOMOUS REGION|CARAGA\b|MIMAROPA\b)", re.I)
PLACE_OFFICE = re.compile(r"^(CENTRAL OFFICE|REGIONAL OFFICE)\b", re.I)
SECTION_LINE = re.compile(r"^([A-Z]\.\s*)?(PROJECT\(S\)|PROJECTS|LOCALLY-FUNDED PROJECT\(S\)|FOREIGN-ASSISTED PROJECT\(S\))$", re.I)


def nest_inserted(recs):
    """Nest each inserted block's place rows under the row above them that they add up to: the place rows' context
    gains the project's name, and the rows above are marked subtotals (check_annex_a.py counts each line once)."""
    z = lambda v: v or 0

    def inserted(r):
        return r["kind"] == "class" and not r["subtotal"] and not r["hb_line"] and not r["gab"] and r["context"]

    # Groups: consecutive inserted class rows under one heading (CO, ..., TOTAL); anything else ends a run.
    runs, run, key = [], [], None
    for i, r in enumerate(recs):
        if not inserted(r):
            if run:
                runs.append(run)
            run, key = [], None
            continue
        k = (r["dept_no"], r["agency_no"], r["agency"], tuple(r["context"]), r["instruction"])
        if run and k == key and r["label"] not in {recs[j]["label"] for j in run[-1]}:
            run[-1].append(i)
        else:
            run.append([i])
            key = k
    if run:
        runs.append(run)

    nested = 0
    for groups in runs:
        info = []
        for g in groups:
            ctx = recs[g[0]]["context"]
            head = " ".join(c for c in ctx if not SECTION_LINE.match(c.strip()))
            tot = next((z(recs[j]["sv"]) for j in g if recs[j]["label"].upper() == "TOTAL"), None)
            if tot is None:
                tot = sum(z(recs[j]["sv"]) for j in g)
            lvl = 2 if PLACE_REGION.match(head) else 3 if PLACE_OFFICE.match(head) else None
            info.append({"g": g, "lvl": lvl, "tot": tot, "kids": [], "parent": None})
        stack = []
        for n in info:
            if n["lvl"] is None:
                n["lvl"] = 3 if stack and stack[-1]["lvl"] == 2 else 1
            while stack and stack[-1]["lvl"] >= n["lvl"]:
                stack.pop()
            top = stack[-1] if stack else None
            if top is not None and n["tot"] and abs(n["tot"]) <= abs(top["rem"]) and (n["tot"] > 0) == (top["rem"] > 0):
                top["rem"] -= n["tot"]
                top["kids"].append(n)
                n["parent"] = top
            else:
                stack = []
            n["rem"] = n["tot"]
            stack.append(n)
        # A row is a total when its places add up to it exactly; its places then carry its heading.
        for n in info:
            if n["kids"] and sum(k["tot"] for k in n["kids"]) == n["tot"]:
                n["total"] = True
                for j in n["g"]:
                    recs[j]["subtotal"] = True
                nested += 1
        # A nested row's context is one entry per level (a name wrapped over lines joined), after any section headings
        # ("LOCALLY-FUNDED PROJECT(S)"): ["CAMIGUIN AIRPORT", "NATIONAL CAPITAL REGION (NCR)", "CENTRAL OFFICE"].
        own = {id(n): list(recs[n["g"][0]]["context"]) for n in info}

        def level(ctx):
            return " ".join(c.strip() for c in ctx if not SECTION_LINE.match(c.strip()))
        for n in info:
            chain, p = [], n["parent"]
            while p is not None and p.get("total"):
                chain.insert(0, p)
                p = p["parent"]
            if chain:
                sections = [c for c in own[id(chain[0])] if SECTION_LINE.match(c.strip())]
                ctx = sections + [level(own[id(p)]) for p in chain] + [level(own[id(n)])]
                for j in n["g"]:
                    recs[j]["context"] = [c for c in ctx if c]
    return nested


def columns(words):
    """Right edges of the five amount columns, read from this page's header."""
    hdr = [w for w in words if 90 < w["top"] < 140]
    def find(t, pick=min):
        c = [w for w in hdr if w["text"] == t]
        return pick(c, key=lambda w: w["x0"]) if c else None
    gab = find("10858)")
    inc, dec, chg = find("Increase"), find("Decrease"), find("Change")
    # The last column's heading ends "HBN 10858" (committee report) or "For Third Reading" / "SV" (second reading):
    # its right edge is the rightmost heading word.
    sv = max((w["x1"] for w in hdr if w["x0"] > 540), default=None)
    if not all((gab, inc, dec, chg, sv)):
        return None
    return {"gab": gab["x1"], "inc": inc["x1"] + 6, "dec": dec["x1"] + 7, "net": chg["x1"] + 4, "sv": sv + 3}


def split_line(ln, cols):
    """A visual line -> (page ref, line ref, text words, amounts by column)."""
    page_ref = line_ref = None
    text, amts = [], {}
    ws = ln["words"]
    # A line-range ref is sometimes three tokens ("21", "-", "23"); join refs left of the text column.
    left = [w for w in ws if w["x1"] < 116]
    rest = [w for w in ws if w["x1"] >= 116]
    left_txt = [w for w in left]
    if left and all(re.match(r"^[\d\-]+$", w["text"]) for w in left):
        toks = [w for w in left]
        pg = [w for w in toks if w["x1"] <= 80]
        li = [w for w in toks if w["x1"] > 80]
        if pg and REF_PAGE.match(pg[0]["text"]):
            page_ref = int(pg[0]["text"])
        if li:
            s = "".join(w["text"] for w in li)
            if REF_LINE.match(s):
                line_ref = s.replace(" ", "")
        left_txt = []
    for w in left_txt + rest:
        # "6)" closing a wrapped name ("... (Kinder to Grade 6)", second reading p. 53) is text, not an amount: an
        # amount's parentheses come in pairs.
        a = amount(w["text"]) if w["x0"] > 270 and w["text"].startswith("(") == w["text"].endswith(")") else None
        # An amount ends at a column's right edge; a number in a wrapped name ("(Grade 7 to", p. 54) ends far from any.
        if a is not None and cols and min(abs(cols[k] - w["x1"]) for k in COLS) <= 15:
            c = min(COLS, key=lambda k: abs(cols[k] - w["x1"]))
            amts[c] = a
        else:
            text.append(w)
    return page_ref, line_ref, text, amts


def main(pdf_path, out_path):
    pdf = pdfplumber.open(pdf_path)
    recs = []
    dept = agency = None
    volume = None
    hb_page = None
    buf = []          # text lines since the last amount row: [{"text", "x0", "page_ref", "line_ref"}]
    item = None       # the item the class rows (PS/MOOE/CO/TOTAL) belong to
    instruction = None
    instr_open = False
    in_note = False
    open_obj = None   # an object row whose bracketed (deleted) name wraps below its amounts: (its record, its indent)
    started = False
    toc = {}          # department name (letters only) -> its numeral, from the table of contents
    for pi, page in enumerate(pdf.pages):
        words = page_words(page)
        alltext = " ".join(w["text"] for w in words[:80])
        if "Line Item of Appropriations" in " ".join(w["text"] for w in words if w["top"] < 140) or \
                ("Line" in alltext and "Appropriations," in alltext):
            started = True
        if not started:
            for ln in visual_lines(words):
                m = TOC_LINE.match(" ".join(w["text"] for w in ln["words"]).strip())
                if m:
                    toc[dept_key(m.group(2))] = m.group(1)
            continue
        cols = columns(words)
        m = re.search(r"VOLUME (I-[A-C])", alltext)
        if m:
            volume = {"I-A": "1a", "I-B": "1b", "I-C": "1c"}[m.group(1)]
        footer = [w for w in words if w["text"] == "LINE" and w["top"] > 800]
        foot_top = min((w["top"] for w in footer), default=page.height)
        label = None
        fw = [w for w in words if w["top"] >= foot_top - 1]
        if fw:
            label = fw[-1]["text"]
        body = [w for w in words if 133 < w["top"] < foot_top - 1]
        lines = [(ln["top"], *split_line(ln, cols)) for ln in visual_lines(body)]
        # Amounts printed a little above their label land on a line of their own: give them to the next
        # line that has text (and lacks those columns), when it is close below.
        merged = []
        i = 0
        while i < len(lines):
            top, pref, lref, tw, amts = lines[i]
            if amts and not tw and pref is None and lref is None and i + 1 < len(lines):
                ntop, npref, nlref, ntw, namts = lines[i + 1]
                both = {**namts, **amts}
                # ... unless they don't add up with the label's own House amount: then they are a line of their own
                # (SUCs, p. 42-43: an unnamed object, +1,000, printed above "Supplies and Materials Expenses 14,969").
                adds = not ("gab" in namts and "net" in both and "sv" in both) or namts["gab"] + both["net"] == both["sv"]
                if ntw and ntop - top < 12 and not (set(amts) & set(namts)) and adds:
                    lines[i + 1] = (ntop, npref, nlref, ntw, {**namts, **amts})
                    i += 1
                    continue
            merged.append(lines[i])
            i += 1
        for _top, pref, lref, tw, amts in merged:
            text = " ".join(w["text"] for w in tw).strip()
            x0 = tw[0]["x0"] if tw else None
            # Notes ("Note: The totals and sub-totals ... accordingly.", "Note: Refer to Annex ...") run to a full stop.
            if in_note:
                if text.endswith("."):
                    in_note = False
                continue
            if text.startswith("Note:"):
                in_note = not text.endswith(".")
                continue
            if pref is not None:
                hb_page = pref
            # Department / agency headings carry totals and sit at the left margin.
            # Department / agency headings carry totals and start at the left margin; a long name wraps, so
            # the heading may begin on a text line above the amounts.
            head = None
            if amts:
                run = []
                for b in reversed(buf):
                    if b["x0"] is None or b["x0"] >= 100 or b["line_ref"]:
                        break
                    run.insert(0, b)
                # The heading starts at the last left-margin line that opens with a numeral or a letter.
                starts = [i for i, b in enumerate(run) if b["x0"] < 60 and b["text"]
                          and (ROMAN.match(b["text"].split()[0]) or AGENCY.match(b["text"].split()[0]))]
                if starts:
                    head = (" ".join(b["text"] for b in run[starts[-1]:]) + " " + text).strip()
                elif x0 is not None and x0 < 60:
                    head = text
            first = head.split()[0] if head else ""
            # A department heading printed without its numeral: the table of contents' number for that name.
            if head and not ROMAN.match(first) and not AGENCY.match(first) and dept_key(head) in toc and \
                    0 < roman(toc[dept_key(head)]) - (roman(dept["no"]) if dept else 0) <= 12:
                head = f"{toc[dept_key(head)]}. {head}"
                first = head.split()[0]
            if head and ROMAN.match(first) and 0 < roman(first) - (roman(dept["no"]) if dept else 0) <= 12:
                dept = {"no": first.rstrip("."), "name": head[len(first):].strip()}
                agency = None
                hb_page = pref
                buf, item, instruction, instr_open = [], None, None, False
                recs.append(rec("dept_total", dept, agency, volume, hb_page, None, [], dept["name"], amts, pi, label, None))
                continue
            if head and AGENCY.match(first):
                agency = {"no": re.sub(r"\[\d+\]", "", first).rstrip("."), "name": head[len(first):].strip()}
                buf, item, instruction, instr_open = [], None, None, False
                recs.append(rec("agency_total", dept, agency, volume, hb_page, None, [], agency["name"], amts, pi, label, None))
                continue
            if not amts:
                if not text and pref is None and lref is None:
                    continue
                # A deleted object's name wraps below its amounts, its line numbers printed between ("[Sta. Fe National
                # High School (Guinbirayan National" / "25-26" / "High School - Sta. Fe Extension)]", 3rd reading
                # p. 54): the lines at its indent up to the closing bracket finish it.
                if open_obj is not None:
                    orec, ox0 = open_obj
                    if not text and lref:
                        orec["hb_line"] = orec["hb_line"] or lref
                        continue
                    if text and x0 is not None and abs(x0 - ox0) < 3:
                        orec["label"] = (orec["label"] + " " + text.strip("[]")).strip()
                        orec["hb_line"] = orec["hb_line"] or lref
                        if "]" in text:
                            open_obj = None
                        continue
                    open_obj = None
                # Instructions are in sentence case; a line in capitals is a heading even when it starts like one
                # ("UNDERSTANDING, LEADERSHIP, AND ...", the 2nd line of a UP Diliman project, p. 42), and it ends an
                # instruction printed without its colon ("insert the following" above "PROJECT(S)", p. 208).
                caps = text.upper() == text and re.search(r"[A-Z]", text) is not None
                if text and INSTR.match(text) and not caps:
                    instruction = text
                    instr_open = not text.rstrip().endswith(":")
                    if lref is None and pref is not None:
                        pass
                    continue
                if instr_open and caps:
                    instr_open = False
                if instr_open and text:
                    instruction += " " + text
                    if text.rstrip().endswith((":", ".")):
                        instr_open = False
                    continue
                if text.startswith(("By Activity", "By Object", "By Purpose", "By Program")):
                    buf, item = [], None
                    section = text.rstrip(":")
                    recs.append({"kind": "section", "text": section, "pdf_page": pi + 1})
                    continue
                buf.append({"text": text, "x0": x0, "page_ref": pref, "line_ref": lref})
                continue
            # An amount row.
            instr_open = False
            open_obj = None
            bare = text.strip("[]").upper()
            deleted = text.startswith("[")
            refs_l = [b["line_ref"] for b in buf if b["line_ref"]]
            if bare in CLASS_LABELS or re.match(r"^(PS|MOOE|CO|FINEX)\b", bare):
                if buf:
                    item = {"lines": [b["text"] for b in buf if b["text"]], "line_ref": refs_l[-1] if refs_l else None,
                            "hb_page": hb_page, "deleted": any(b["text"].startswith("[") for b in buf)}
                    buf = []
                lr = lref or (item or {}).get("line_ref")
                if lref and item:
                    pass
                recs.append(rec("class", dept, agency, volume, hb_page, lr, (item or {}).get("lines", []),
                                text.strip("[]"), amts, pi, label, instruction, deleted or (item or {}).get("deleted", False)))
            else:
                ctx = [b["text"] for b in buf if b["text"]]
                lr = lref or (refs_l[-1] if refs_l else None)
                # Wrapped object names: the first part sits on the line(s) just above at the same indent.
                name_parts, ctx_parts = [], []
                for b in buf:
                    if b["text"] and x0 is not None and b["x0"] is not None and abs(b["x0"] - x0) < 3:
                        name_parts.append(b["text"])
                    elif b["text"]:
                        ctx_parts.append(b["text"])
                name = " ".join(name_parts + [text]).strip()
                buf = []
                item = None
                recs.append(rec("object", dept, agency, volume, hb_page, lr, ctx_parts, name.strip("[]"), amts, pi,
                                label, instruction, deleted or name.startswith("[")))
                if name.startswith("[") and "]" not in name and x0 is not None:
                    open_obj = (recs[-1], x0)
    nested = nest_inserted(recs)
    json.dump(recs, open(out_path, "w"), indent=1, ensure_ascii=False)
    n = sum(1 for r in recs if r["kind"] != "section")
    print(f"{n} amount rows ({nested} inserted headings are totals of the places below them) -> {out_path}",
          file=sys.stderr)


def rec(kind, dept, agency, volume, hb_page, line_ref, ctx, label, amts, pi, page_label, instruction, deleted=False):
    head = " ".join(list(ctx[-1:]) + [label]).upper().lstrip("[")
    subtotal = kind in ("class", "object") and bool(re.match(r"^(SUB-?TOTAL|TOTAL\b)", head)) and label.upper() != "TOTAL" \
        or kind == "class" and bool(ctx) and bool(re.match(r"^\[?(SUB-?TOTAL|TOTAL\b)", ctx[-1].upper()))
    return {
        "kind": kind, "subtotal": subtotal,
        "dept_no": (dept or {}).get("no"), "dept": (dept or {}).get("name"),
        "agency_no": (agency or {}).get("no"), "agency": (agency or {}).get("name"),
        "volume": volume, "hb_page": hb_page, "hb_line": line_ref,
        "context": ctx, "label": label,
        **{k: amts.get(k) for k in COLS},
        "deleted": deleted, "instruction": instruction,
        "pdf_page": pi + 1, "page_label": page_label,
    }


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
