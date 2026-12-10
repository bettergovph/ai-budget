"""The Senate's versions of the FY2027 budget bill (HB 10858), oldest first: the one registry the pipeline reads.

Each version is a set of PDFs from the Senate Committee on Finance that state the whole Senate version against
the House bill (not against the previous Senate version), so each is parsed and mapped on its own, the same way.
Adding a version (the third reading) is one entry here plus its PDFs in `src`.

  key       short id: file and column names (cr_php, r2_php), R2 prefixes (senate/2027/<key>/)
  slug      the pages' address (/senate/2027/leaderboard/<slug>)
  label     reader copy; `short` in table headings
  date      the date the PDFs were prepared (their creation date)
  src       the PDFs as received; `docs` names each by role, `glob` is its file name prefix in `src`
  layout    page positions of the program annexes (parse_two_col.py, parse_annex_a4.py)
  expect    each program's House bill and Senate totals as the annex prints them (pesos): the build stops if
            the mapped rows don't add up to them

Roles: summary, annex_a, fmr, hfep, nia, dpwh, annex_b are parsed; deped_niu, deped_sbp, deped_lms (second
reading on) are parsed into their own lists; tieza, nta are inserted budgets Annex A already carries.

`python versions.py <key> shell` prints the shell variables run.sh reads.
"""
import glob
import json
import os
import shlex
import sys

VERSIONS = [
    {
        "key": "cr", "slug": "committee-report", "label": "Committee report", "short": "Committee report",
        "name": "Senate committee report",
        "title": "Committee Report on House Bill No. 10858 (FY 2027 General Appropriations Bill)",
        "source": "Senate Committee on Finance, Committee Report on HB 10858 (FY 2027 GAB)",
        "date": "2026-11-19", "prepared": "LBRMO, 2026-11-19", "src": "/data/senate-cr-2027/raw", "layout": "cr",
        "docs": [
            {"key": "senate-cr-general-summary", "role": "summary", "glob": "General Summary", "title": "General Summary"},
            {"key": "senate-cr-annex-a", "role": "annex_a", "glob": "Annex A - Line", "title": "Annex A: Line-by-line amendments"},
            {"key": "senate-cr-annex-a1", "role": "fmr", "glob": "Annex A-1", "title": "Annex A-1: DA farm-to-market roads"},
            {"key": "senate-cr-annex-a2", "role": "hfep", "glob": "Annex A-2", "title": "Annex A-2: DOH Health Facilities Enhancement Program"},
            {"key": "senate-cr-annex-a3", "role": "nia", "glob": "Annex A-3", "title": "Annex A-3: NIA projects"},
            {"key": "senate-cr-annex-a4", "role": "dpwh", "glob": "Annex A-4", "title": "Annex A-4: DPWH programs and projects"},
            {"key": "senate-cr-annex-a5", "role": "tieza", "glob": "Annex A-5", "title": "Annex A-5: TIEZA and Tourism Promotions Board"},
            {"key": "senate-cr-annex-b", "role": "annex_b", "glob": "Annex B", "title": "Annex B: Special and general provisions"},
        ],
        "expect": {
            "dpwh": (587_075_661_000, 520_876_384_250),   # Annex A-4, "OPERATIONS" (the projects; GAS/STO are in Annex A)
            "fmr": (19_628_100_000, 16_000_000_000),      # Annex A-1
            "nia": (17_999_305_000, 17_748_181_000),      # Annex A-3, grand total
            "hfep": (10_021_659_000, 15_513_059_000),     # Annex A HFEP CO line; Annex A-2 lists the +5,491,400,000
        },
    },
    {
        # "Committee Report (Including Amendments) ... For Third Reading": the Senate version as amended on second
        # reading, the text the Senate votes on at third reading.
        "key": "r2", "slug": "second-reading", "label": "Second reading", "short": "2nd reading",
        "name": "Senate version on second reading",
        "title": "Committee Report (Including Amendments) on House Bill No. 10858 (FY 2027 General Appropriations Bill), For Third Reading",
        "source": "Senate Committee on Finance, Committee Report (Including Amendments) on HB 10858 (FY 2027 GAB), For Third Reading",
        "date": "2026-12-08", "prepared": "2026-12-08", "src": "/data/senate-2r-2027/raw", "layout": "2r",
        "docs": [
            {"key": "senate-r2-general-summary", "role": "summary", "glob": "General Summary", "title": "General Summary"},
            {"key": "senate-r2-annex-a", "role": "annex_a", "glob": "Annex A - Line", "title": "Annex A: Line-by-line amendments"},
            {"key": "senate-r2-annex-a1", "role": "fmr", "glob": "Annex A-1.", "title": "Annex A-1: DA farm-to-market roads"},
            {"key": "senate-r2-annex-a2a", "role": "deped_niu", "glob": "Annex A-2.a.", "title": "Annex A-2.a: DepEd non-implementing unit secondary schools"},
            {"key": "senate-r2-annex-a2b", "role": "deped_sbp", "glob": "Annex A-2.b.", "title": "Annex A-2.b: DepEd School Building Program"},
            {"key": "senate-r2-annex-a2c", "role": "deped_lms", "glob": "Annex A-2.c.", "title": "Annex A-2.c: DepEd Last Mile Schools Program"},
            {"key": "senate-r2-annex-a3", "role": "hfep", "glob": "Annex A-3.", "title": "Annex A-3: DOH Health Facilities Enhancement Program"},
            {"key": "senate-r2-annex-a4", "role": "nia", "glob": "Annex A-4 ", "title": "Annex A-4: NIA projects"},
            {"key": "senate-r2-annex-a5", "role": "dpwh", "glob": "Annex A-5.", "title": "Annex A-5: DPWH programs and projects"},
            {"key": "senate-r2-annex-a6", "role": "nta", "glob": "Annex A-6.", "title": "Annex A-6: National Tobacco Administration"},
            {"key": "senate-r2-annex-a7", "role": "tieza", "glob": "Annex A-7.", "title": "Annex A-7: TIEZA and Tourism Promotions Board"},
            {"key": "senate-r2-annex-b", "role": "annex_b", "glob": "Annex B", "title": "Annex B: Special and general provisions"},
        ],
        "expect": {
            "dpwh": (587_075_661_000, 563_000_064_790),   # Annex A-5, "OPERATIONS"
            "fmr": (19_628_100_000, 16_160_000_000),      # Annex A-1
            "nia": (17_999_305_000, 17_953_181_000),      # Annex A-4, grand total
            "hfep": (10_021_659_000, 18_073_409_000),     # Annex A HFEP CO line; Annex A-3 lists the +8,051,750,000
        },
    },
    {
        # "Committee Report (Including Amendments) ... Approved on Third Reading" (received 2026-12-10): the version the
        # Senate passed, the basis for the bicameral conference. Ten of its twelve PDFs are the second reading's, byte
        # for byte; the General Summary and Annex A are reissued with "Approved on Third Reading" in their headers and
        # every name and amount unchanged (checked page by page). Its own entry all the same, so the site names it.
        "key": "r3", "slug": "third-reading", "label": "Third reading", "short": "3rd reading",
        "name": "Senate version approved on third reading",
        "title": "Committee Report (Including Amendments) on House Bill No. 10858 (FY 2027 General Appropriations Bill), Approved on Third Reading",
        "source": "Senate Committee on Finance, Committee Report (Including Amendments) on HB 10858 (FY 2027 GAB), Approved on Third Reading",
        "date": "2026-12-10", "prepared": "2026-12-10", "src": "/data/senate-3r-2027/raw", "layout": "2r",
        "docs": [
            {"key": "senate-r3-general-summary", "role": "summary", "glob": "General Summary", "title": "General Summary"},
            {"key": "senate-r3-annex-a", "role": "annex_a", "glob": "Annex A - Line", "title": "Annex A: Line-by-line amendments"},
            {"key": "senate-r3-annex-a1", "role": "fmr", "glob": "Annex A-1.", "title": "Annex A-1: DA farm-to-market roads"},
            {"key": "senate-r3-annex-a2a", "role": "deped_niu", "glob": "Annex A-2.a.", "title": "Annex A-2.a: DepEd non-implementing unit secondary schools"},
            {"key": "senate-r3-annex-a2b", "role": "deped_sbp", "glob": "Annex A-2.b.", "title": "Annex A-2.b: DepEd School Building Program"},
            {"key": "senate-r3-annex-a2c", "role": "deped_lms", "glob": "Annex A-2.c.", "title": "Annex A-2.c: DepEd Last Mile Schools Program"},
            {"key": "senate-r3-annex-a3", "role": "hfep", "glob": "Annex A-3.", "title": "Annex A-3: DOH Health Facilities Enhancement Program"},
            {"key": "senate-r3-annex-a4", "role": "nia", "glob": "Annex A-4 ", "title": "Annex A-4: NIA projects"},
            {"key": "senate-r3-annex-a5", "role": "dpwh", "glob": "Annex A-5.", "title": "Annex A-5: DPWH programs and projects"},
            {"key": "senate-r3-annex-a6", "role": "nta", "glob": "Annex A-6.", "title": "Annex A-6: National Tobacco Administration"},
            {"key": "senate-r3-annex-a7", "role": "tieza", "glob": "Annex A-7.", "title": "Annex A-7: TIEZA and Tourism Promotions Board"},
            {"key": "senate-r3-annex-b", "role": "annex_b", "glob": "Annex B", "title": "Annex B: Special and general provisions"},
        ],
        "expect": {
            "dpwh": (587_075_661_000, 563_000_064_790),
            "fmr": (19_628_100_000, 16_160_000_000),
            "nia": (17_999_305_000, 17_953_181_000),
            "hfep": (10_021_659_000, 18_073_409_000),
        },
    },
]
BY_KEY = {v["key"]: v for v in VERSIONS}


def get(key=None):
    """The version `key`, else $SENATE_VERSION, else the committee report."""
    return BY_KEY[key or os.environ.get("SENATE_VERSION") or "cr"]


def doc(v, role):
    return next((d for d in v["docs"] if d["role"] == role), None)


def pdf_path(v, role):
    d = doc(v, role)
    if not d:
        return None
    hits = sorted(glob.glob(os.path.join(v["src"], glob.escape(d["glob"]) + "*.pdf")))
    if len(hits) != 1:
        sys.exit(f"{v['key']} {role}: expected one PDF named {d['glob']}* in {v['src']}, found {len(hits)}")
    return hits[0]


def public(v):
    """What versions.json says about a version (no local paths)."""
    return {k: v[k] for k in ("key", "slug", "label", "short", "name", "title", "source", "date")} | {
        "documents": [{k: d[k] for k in ("key", "role", "title")} for d in v["docs"]]}


if __name__ == "__main__":
    v = get(sys.argv[1])
    if sys.argv[2:] == ["shell"]:
        print(f"LAYOUT={shlex.quote(v['layout'])}")
        for d in v["docs"]:
            print(f"PDF_{d['role'].upper()}={shlex.quote(pdf_path(v, d['role']) or '')}")
    else:
        print(json.dumps(public(v), indent=1))
