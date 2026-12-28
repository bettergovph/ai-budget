"""Telling a Senate insertion apart from a renamed House project, a restored NEP project or a possible duplicate.

The project annexes print a corrected House project as a removal plus an insertion, and an NEP project the House
dropped and the Senate puts back as an insertion (Jason, 2026-11-21: "Some FMRs, NIA, DOH are showing inserted
instead of renamed or have potential duplicates"). These helpers pair them, one to one:

  rename_pairs   Senate insertion <-> removed House project (FMR, NIA): the same project under a revised name
  restore_pairs  Senate insertion <-> NEP project the House bill doesn't have
  near           the closest House project to an insertion that stays one (a possible duplicate, or for HFEP the
                 same facility's other component)
"""
import re

from rapidfuzz import fuzz


def norm(s):
    """A project name for comparing: "Brgy. No. 56-A" = "Brgy 56-A", "Sto." = "Santo", coordinates and stations out."""
    s = (s or "").lower()
    s = re.sub(r"\b(brgy|barangay)\.?\s*(no\.?\s*)?", "brgy ", s)
    s = re.sub(r"\bsto\b\.?", "santo", s)
    s = re.sub(r"\bsta\b\.?(?!\s*[\d+])", "santa", s)
    s = re.sub(r"\d+\.\d{3,}", " ", s)  # coordinates
    s = re.sub(r"\bsta\.?\s*[\d+.\s-]+", " ", s)  # stations
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def place(s):
    """The last two comma-separated parts of an FMR name: municipality and province."""
    parts = [norm(p) for p in (s or "").split(",") if norm(p)]
    return tuple(parts[-2:]) if len(parts) >= 2 else None


def facility(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def score(a, b):
    return fuzz.token_sort_ratio(norm(a), norm(b))


def _greedy(cands):
    """One to one, best score first, a same-amount pair before another at the same score."""
    used_a, used_b, out = set(), set(), []
    for s, same, ia, ib in sorted(cands, key=lambda t: (-t[0], not t[1])):
        if ia in used_a or ib in used_b:
            continue
        used_a.add(ia)
        used_b.add(ib)
        out.append((ia, ib, s))
    return out


def rename_pairs(inserted, removed, region, title_a, title_b, amount_a, amount_b, linked=None):
    """Pairs (i, j, score) of indexes into `inserted` and `removed`: the annex's own link first (`linked(i)` = j),
    then the same region and a name >= 85 similar, or >= 75 with the same amount and the same municipality."""
    out, taken_a, taken_b = [], set(), set()
    if linked:
        for i, a in enumerate(inserted):
            j = linked(i)
            if j is not None and j not in taken_b:
                out.append((i, j, 100.0))
                taken_a.add(i)
                taken_b.add(j)
    cands = []
    for i, a in enumerate(inserted):
        if i in taken_a:
            continue
        for j, b in enumerate(removed):
            if j in taken_b or region(a) != region(b):
                continue
            s = score(title_a(a), title_b(b))
            same = amount_a(a) == amount_b(b)
            if s >= 85 or (s >= 75 and same and place(title_a(a)) and place(title_a(a)) == place(title_b(b))):
                cands.append((s, same, i, j))
    return out + _greedy(cands)


def restore_pairs(inserted, nep_only, hfep=False):
    """Pairs (i, j, score): a Senate insertion that is an NEP project the House dropped. Same region; a name >= 90
    similar, or >= 85 with the NEP amount; for HFEP the same facility and component (the facility's name, letters and
    digits, the same or >= 95 alike: the annex's "Tagbuelan Cebu Polyclinic" is the NEP's "Tabuelan, Cebu Polyclinic",
    2026-12-28; the next closest pair, 89 alike, is two facilities)."""
    cands = []
    for i, a in enumerate(inserted):
        for j, b in enumerate(nep_only):
            if a["region"] != b["region"]:
                continue
            if hfep:
                if a["pap"] == b["pap"] and fuzz.ratio(facility(a["title"]), facility(b["title"])) >= 95:
                    cands.append((fuzz.ratio(facility(a["title"]), facility(b["title"])), a["senate_php"] == b["nep_php"], i, j))
                continue
            s = score(a["title"], b["title"])
            same = a["senate_php"] == b["nep_php"]
            if s >= 90 or (s >= 85 and same):
                cands.append((s, same, i, j))
    return _greedy(cands)


def near(a, pool, hfep=False):
    """The House project an insertion most resembles, if close: (row, score) or None. HFEP: the same facility."""
    best = None
    for b in pool:
        if a["region"] != b["region"]:
            continue
        if hfep:
            if facility(a["title"]) == facility(b["title"]) or facility(a["title"]) == facility(b.get("hb_title")):
                return b, 100.0
            continue
        s = max(score(a["title"], b["title"]), score(a["title"], b.get("hb_title") or ""))
        if s >= 90 and (best is None or s > best[1]):
            best = (b, s)
    return best


# --- The same DPWH project in a House bill line and a Senate insertion -----------------------------------------------
# Names alone mislead: "Construction of Multi-Purpose Building, Barangay Tibig, Lipa City" and "... Barangay Talisay,
# Lipa City" read 95 alike. The same project names the same places, and a road names the same stations.
_GENERIC = set("""construction completion continuation rehabilitation improvement repair upgrading concreting of the a an
and at in to from multi purpose building bldg mpb covered court with stage barangay brgy road rd section sta k phase i ii
iii iv city province municipality start end along via ave avenue street st national bypass bridge""".split())
_STATION = re.compile(r"k\d{4}\s*\+\s*\(?-?\d+\)?|sta\.?\s*\d+\s*\+\s*[\d.]+|\b\d+\s*\+\s*\d+(?:\.\d+)?")


def stations(t):
    """A road's stations as printed ("K0057 + (-1060)", "Sta. 1+532.58", "0+450.30"), spaces dropped."""
    return {re.sub(r"\s+", "", s) for s in _STATION.findall((t or "").lower())}


def places(t):
    """The place words of a project's name: its title without stations, coordinates and generic words."""
    t = re.sub(r"\(.*?\)", " ", (t or "").lower())
    t = _STATION.sub(" ", t)
    t = re.sub(r"\d+\.\d+", " ", t).replace("sta.", "santa ").replace("sto.", "santo ")
    return frozenset(w for w in re.findall(r"[a-zñ]+", t) if w not in _GENERIC and len(w) > 1)


def same_project(a, b):
    """A Senate insertion's name and a House bill line's name are one project: >= 90 alike, the same places, and, when
    both print stations, the same stations (another stretch of the road is another project)."""
    def words(t):  # coordinates ("(11.305660N, 122.623142E)", "15.917236, 119.915944") say nothing about the name
        t = re.sub(r"\([^)]*\d+\.\d{3,}[^)]*\)", " ", (t or "").lower())
        t = re.sub(r"\b\d{1,3}\.\d{4,}\s*°?\s*[ne]?\b", " ", t)
        return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9+]+", " ", t)).strip()
    if fuzz.token_sort_ratio(words(a), words(b)) < 90:
        return False
    sa, sb = stations(a), stations(b)
    if sa and sb:
        return sa == sb
    return places(a) == places(b)
