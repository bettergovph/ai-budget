"""
Sync the consolidated Nov 21, 2026 SBP workbook
(`[1] SBP_2026_School_Data_Consolidated_Nov21.xlsx`) into the local D1 SQLite
database, inserting missing projects (notably PSIP IV's 3,363 projects and
updated LGU/DPWH/DepEd rows) and any missing school records from `Consolidated`.

Usage:
  python3 scripts/schools/sync_nov21.py [path-to-xlsx]
"""
from __future__ import annotations

import glob
import re
import sqlite3
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS = {
    "s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}

MODALITY_MAP = {
    "DPWH": "DPWH",
    "PROVINCE": "LGU - PROVINCE",
    "CITY": "LGU - CITY",
    "MUNICIPALITY": "LGU - MUNICIPALITY",
    "LCS": "DEPED - LCS",
    "LMS": "DEPED - LMS",
    "PSIP III": "PSIP III",
    "PSIP IV": "PSIP IV",
}

REGION_KEY_MAP = {
    "CAR": "CAR",
    "Region I": "I",
    "Region II": "II",
    "Region III": "III",
    "Region IV-A": "IV-A",
    "MIMAROPA": "MIMAROPA",
    "Region IV-B": "MIMAROPA",
    "Region V": "V",
    "Region VI": "VI",
    "Region VII": "VII",
    "Region VIII": "VIII",
    "Region IX": "IX",
    "Region X": "X",
    "Region XI": "XI",
    "Region XII": "XII",
    "CARAGA": "XIII",
    "Region XIII": "XIII",
    "NCR": "NCR",
    "NIR": "NIR",
    "BARMM": "BARMM",
    "PSO": None,
}

SCHOOL_ID_RE = re.compile(r"^\d{6}$")
SCOPE_RE = re.compile(r"(\d+)\s*STY\s*(\d+)\s*CL", re.IGNORECASE)


def clean_text(val: str | None) -> str | None:
    if val is None:
        return None
    s = " ".join(str(val).split()).strip()
    return s if s else None


def read_xlsx_sheet(zf: zipfile.ZipFile, wb: ET.Element, rmap: dict[str, str], name: str) -> list[dict[str, str]]:
    sst: list[str] = []
    if "xl/sharedStrings.xml" in zf.namelist():
        sst_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
        sst = [
            "".join(t.text or "" for t in si.findall(".//s:t", NS))
            for si in sst_root.findall(".//s:si", NS)
        ]
    sheet_el = next(s for s in wb.findall(".//s:sheet", NS) if s.attrib["name"] == name)
    rid = sheet_el.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
    target = "xl/" + rmap[rid].lstrip("/")
    root = ET.fromstring(zf.read(target))
    out: list[dict[str, str]] = []
    for row in root.findall(".//s:sheetData/s:row", NS):
        vals: dict[str, str] = {}
        for cell in row.findall("s:c", NS):
            col = "".join(ch for ch in cell.attrib["r"] if ch.isalpha())
            ctype = cell.attrib.get("t")
            v = cell.find("s:v", NS)
            is_el = cell.find("s:is", NS)
            if ctype == "s" and v is not None:
                vals[col] = sst[int(v.text)]
            elif ctype == "inlineStr" and is_el is not None:
                vals[col] = "".join(x.text or "" for x in is_el.findall(".//s:t", NS))
            elif v is not None and v.text is not None:
                vals[col] = v.text
        out.append(vals)
    return out


def find_local_db() -> Path:
    candidates = [
        Path(p)
        for p in glob.glob(".wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite")
        if "metadata" not in p
    ]
    if len(candidates) != 1:
        raise RuntimeError(f"Expected 1 local D1 sqlite file, found {len(candidates)}: {candidates}")
    return candidates[0]


def main() -> None:
    xlsx_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("[1] SBP_2026_School_Data_Consolidated_Nov21.xlsx")
    if not xlsx_path.exists():
        raise FileNotFoundError(f"Workbook not found: {xlsx_path}")

    db_path = find_local_db()
    print(f"Workbook: {xlsx_path}")
    print(f"Local D1: {db_path}")

    with zipfile.ZipFile(xlsx_path) as zf:
        wb = ET.fromstring(zf.read("xl/workbook.xml"))
        rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rmap = {r.attrib["Id"]: r.attrib["Target"] for r in rels}
        sbp_raw = read_xlsx_sheet(zf, wb, rmap, "1 SBP Nov 21")
        cons_raw = read_xlsx_sheet(zf, wb, rmap, "Consolidated")

    sbp_rows = sbp_raw[2:]  # skip title + header
    cons_by_id: dict[str, dict[str, str]] = {}
    for r in cons_raw[2:]:
        sid = clean_text(r.get("A"))
        if sid and SCHOOL_ID_RE.match(sid):
            cons_by_id[sid] = r

    con = sqlite3.connect(db_path)
    existing_schools = {r[0] for r in con.execute("SELECT school_id FROM schools")}
    max_reg_row = con.execute("SELECT COALESCE(MAX(registry_row), 0) FROM schools").fetchone()[0]

    new_schools: list[tuple] = []
    project_records: list[tuple] = []

    for idx, r in enumerate(sbp_rows, start=1):
        raw_id = clean_text(r.get("A"))
        is_valid_id = bool(raw_id and SCHOOL_ID_RE.match(raw_id))
        school_id = raw_id if is_valid_id else None
        link_status = "ID-linked" if is_valid_id else "Review / unlinked"
        link_method = "exact_school_id" if is_valid_id else "unlinked_nov21"

        school_name = clean_text(r.get("B"))
        province = clean_text(r.get("C"))
        municipality = clean_text(r.get("D"))
        impl_raw = clean_text(r.get("E")) or ""
        modality = MODALITY_MAP.get(impl_raw, impl_raw)
        scope = clean_text(r.get("F"))

        budget_raw = clean_text(r.get("G"))
        budget_val = float(budget_raw) if budget_raw is not None else 0.0
        is_psip = modality.startswith("PSIP")
        budget_php = None if (is_psip or budget_val <= 0) else budget_val
        budget_status = (
            "For bidding; amount not stated in source"
            if budget_php is None
            else "Numeric budget shown; completion/disbursement not established"
        )

        funding_source = clean_text(r.get("H"))
        exp_start = clean_text(r.get("I"))
        exp_end = clean_text(r.get("J"))
        est_cl_raw = clean_text(r.get("K"))
        classrooms = int(round(float(est_cl_raw))) if est_cl_raw is not None else None
        region = clean_text(r.get("L"))
        psgc_muni = clean_text(r.get("M"))
        lgu_type = clean_text(r.get("N"))
        income_class = clean_text(r.get("O"))

        m_scope = SCOPE_RE.search(scope or "")
        scope_storeys = int(m_scope.group(1)) if m_scope else None
        scope_classrooms = int(m_scope.group(2)) if m_scope else None

        in_reg = 1 if (school_id and school_id in existing_schools) else 0
        if school_id and school_id not in existing_schools:
            max_reg_row += 1
            existing_schools.add(school_id)
            c = cons_by_id.get(school_id, {})
            c_region = clean_text(c.get("G")) or region
            c_region_key = REGION_KEY_MAP.get(c_region or "", None)
            new_schools.append((
                school_id,
                c_region,
                c_region_key,
                clean_text(c.get("H")) or province or "Unknown",
                clean_text(c.get("B")) or school_name,
                clean_text(c.get("I")) or province,
                clean_text(c.get("J")) or municipality,
                clean_text(c.get("L")),
                clean_text(c.get("K")),
                clean_text(c.get("C")) or "Public",
                clean_text(c.get("D")),
                clean_text(c.get("E")),
                clean_text(c.get("F")),
                "Unmatched",
                "Unmatched",
                "Unmatched",
                "Unmatched",
                max_reg_row,
                0,
            ))

        project_records.append((
            f"SBP-P{idx:06d}",
            idx,
            link_status,
            link_method,
            school_id,
            in_reg,
            None,
            None if is_valid_id else raw_id,
            school_name if not is_valid_id else None,
            budget_status,
            budget_php,
            raw_id,
            school_name,
            province,
            psgc_muni or municipality,
            modality,
            scope,
            scope_storeys,
            scope_classrooms,
            classrooms,
            budget_raw,
            funding_source,
            exp_start,
            exp_end,
            income_class,
            lgu_type,
            f"{school_id or 'UNLINKED'}|{modality}|{idx}",
        ))

    with con:
        if new_schools:
            con.executemany(
                "INSERT OR IGNORE INTO schools ("
                "school_id, region, region_key, division, school_name, province, municipality, "
                "legislative_district, barangay, sector, subclassification, school_type, "
                "curricular_offering, join_shortage, join_coordinates, join_facilities, "
                "join_enrollment, registry_row, in_registry"
                ") VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                new_schools,
            )
        con.execute("DELETE FROM schools_sbp_projects_2026")
        con.executemany(
            f"INSERT INTO schools_sbp_projects_2026 VALUES ({','.join('?' * 27)})",
            project_records,
        )

    summary = con.execute(
        "SELECT modality, COUNT(*), SUM(COALESCE(classrooms,0)), SUM(COALESCE(budget_php,0)) "
        "FROM schools_sbp_projects_2026 GROUP BY modality ORDER BY COUNT(*) DESC"
    ).fetchall()
    print(f"Inserted {len(new_schools)} missing school rows into `schools`.")
    print(f"Replaced `schools_sbp_projects_2026` with {len(project_records)} projects:")
    for row in summary:
        print(f"  {row[0]:20s}  projects={row[1]:5d}  classrooms={row[2]:6d}  budget=₱{row[3]:,.2f}")


if __name__ == "__main__":
    main()
