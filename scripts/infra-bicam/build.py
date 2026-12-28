#!/usr/bin/env python3
"""The bicameral conference committee report on the Infrastructure section's multi-purpose building and flood control
pages (Jason, 2026-12-27: "We need our infrastructure pages to now include the bicam values as well"): a sidecar to each
page's lines, so the pages add the bicam as one more 2027 budget without rebuilding the maps.

Reads:
  data/hgab/2027/mpb-years/lines.json      the multi-purpose building map's lines (npm run build:hgab-mpb-years)
  data/hgab/2027/flood-compare/lines.json  flood control's lines (npm run build:hgab-flood-compare)
  data/bicam/2027/programs/dpwh/projects.parquet   every DPWH project of the bicam report with its NEP, House bill,
                                           Senate and bicam amounts, the bicam's status and the report's page
                                           (npm run build:bicam, scripts/bicam/build_programs.py)
  data/hgab/2027/districts.json            the House district index: DPWH offices and the districts they serve
Writes, for each topic (data/hgab/2027/mpb-years/ and flood-compare/):
  bicam.json   one row per 2027 line of the map, [id, bicam amount (0 when the report has none), status, report page],
               then the report's lines the map has none for (`extra`, in lines.json's format, with the places they use),
               totals, checks and the CSV's checksum (src/lib/hgab-mpb-years.ts, MpbBicamFile)
  bicam.csv    the same with titles, offices, places, the NEP, House bill, Senate and bicam amounts, for download

Which lines are the bicam's:
  - every 2027 line of the map (the House bill's and the NEP's) at its bicam amount: each is a row of the report's list
    by our id. Flood control keeps six foreign-assisted flood projects the report prints under Foreign-Assisted
    Projects, as the House bill and the earlier budgets count them;
  - the report's projects the map has no line for (added by the Senate, new in the report, or an NEP project read into
    scope by the report's own title), by each topic's 2027 rule on the report's own entry: multi-purpose buildings, the
    BIP multi-purpose building line or a title that names one (upstream mpb_title_scope(), as the map reads every
    budget); flood control, the report's Flood Management Program. Only those with a bicam amount.

Where a line the map has none for goes, first that works (the map's order, scripts/hgab-mpb-years/build.py for GAA
lines): GPS printed in its title; the barangay, town, city or province the title names (upstream Matcher with the
office's region and province as hints; upstream resolve_centroid()); the DPWH office's district, or all of its
districts; the region (the office's; a head-office line, the region the report lists it under, as the 2027 lens places
head-office lines). The legislative district: the title's place, else the GPS point, else the office's one district.

Checks (the build stops on any): every 2027 line of the map is a row of the report's list, at the map's NEP and House
bill amounts; every status is known; no House bill project is outside the map; the totals reconcile with the report's
list (flood control: its printed Flood Management Program, plus the six foreign-assisted projects); every new line
has a place or says why not.

Usage: build.py --upstream=<dir> --shapes=<dir> [--data=data] [--cache=<dir>]   (scripts/infra-bicam/run.sh)
"""
from __future__ import annotations

import argparse, csv, io, json, re, sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import duckdb
from shapely.geometry import Point, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'hgab-mpb-years'))
from build import (  # noqa: E402  the multi-purpose map's build: its line format, GPS screens and text readers
    BASES, CLASSES, FLAGS, LAND_TOLERANCE, LEVELS, PAP_IN_TITLE, PH_LAT, PH_LNG, PSGC_REGION, RULES, region_key,
    repair_text, sha256, wider_gps, write_json,
)
from upstream import COMMIT  # noqa: E402

FLOOD_PROGRAM = 'Flood Management Program'
REPORT = 'Bicameral conference committee report on House Bill 10858'
# The bicam's statuses (data/bicam/2027/programs/dpwh: `move`; src/lib/bicam.ts MOVE_LABEL, src/lib/bicam-programs.ts).
STATUSES = ['same', 'put_back', 'stays_removed', 'removed', 'new_amount', 'house_amount', 'senate_amount', 'nep_only',
            'put_back_nep', 'kept_insertion', 'insertion_new_amount', 'added']
# Where a line the map has none for first appears (src/lib/hgab-mpb-years.ts MPB_BICAM_ORIGINS).
ORIGINS = ['senate', 'report', 'nep', 'house']


def fail(msg):
    print(f'infra-bicam: {msg}', file=sys.stderr)
    sys.exit(1)


def ensure(cond, msg):
    if not cond:
        fail(msg)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--upstream', required=True)
    ap.add_argument('--shapes', required=True)
    ap.add_argument('--data', default='data')
    ap.add_argument('--cache', default='/tmp/hgab-mpb-years-cache')
    args = ap.parse_args()
    up, shapes, data, cache = Path(args.upstream), Path(args.shapes), Path(args.data), Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)
    log = lambda s: print(s, flush=True)

    # ------------------------------------------------------------------ upstream code, imported as published
    sys.path[:0] = [str(up / 'analysis/web'), str(up / 'master_list/scripts'), str(up / 'gps-analysis'),
                    str(up / 'analysis/builders')]
    from buildMpbLegislativeLens import MPB_PAP, mpb_title_scope  # noqa: E402
    import buildMpbPsgcApproxOverlay as approx  # noqa: E402
    from locations import Matcher  # noqa: E402
    from readable_titles import readable_title  # noqa: E402
    from scan_gps_inventory import analyze_text  # noqa: E402
    from normalize_labels import apply_place_spellings  # noqa: E402

    catalog = [json.loads(s) for s in (up / 'PSGC2LEG/data/psgc_locations.jsonl').read_text().splitlines()]
    psgc = {r['code']: r for r in catalog}
    matcher = Matcher(catalog)
    leg_assign = {}
    for s in (up / 'PSGC2LEG/data/psgc_leg_assignments.jsonl').read_text().splitlines():
        r = json.loads(s)
        leg_assign[r['psgc_code']] = r

    # ------------------------------------------------------------------ districts, offices, outlines
    dist_index = json.loads((data / 'hgab/2027/districts.json').read_text())
    our_districts = {d['id']: d for d in dist_index['districts']}
    offices = dist_index['offices']
    office_of_label = {}
    for oid, o in offices.items():
        for y in o['years']:
            if y['fy'] == 2027 and y['stage'] == 'hgab3' and y.get('matched_label'):
                for lab in y['matched_label'].split(' + '):
                    office_of_label[lab] = oid
    dmap = json.loads((up / 'analysis/data/congress_district_map_2027.json').read_text())
    psgc_leg_to_district, district_geom = {}, {}
    for f in dmap['features']:
        p = f['properties']
        psgc_leg_to_district[p['psgc_leg_id']] = p['district_id']
        district_geom[p['district_id']] = shape(f['geometry'])
    ensure(set(district_geom) == set(our_districts), 'district outlines do not cover our 254 districts')
    dist_ids = sorted(district_geom)
    tree = STRtree([district_geom[d] for d in dist_ids])
    on_land = lambda lng, lat: len(tree.query(Point(lng, lat), predicate='dwithin', distance=LAND_TOLERANCE)) > 0

    def gps_district(points):
        hits = {dist_ids[i] for lng, lat in points for i in tree.query(Point(lng, lat), predicate='within')}
        return next(iter(hits)) if len(hits) == 1 else None

    # ------------------------------------------------------------------ centroids (the map build's cache, else the shapefiles)
    pick = lambda d, *names: next((shapes / d / n for n in names if (shapes / d / n).exists()), shapes / d / names[0])
    muni_shp = pick('Municities', 'Municities.shp.shp', 'PH_Adm3_MuniCities.shp.shp')
    bgy_shp = pick('BgySubMuns', 'PH_Adm4_BgySubMuns.shp.shp')
    prov_shp = pick('Provdists', 'Provdists.shp.shp', 'PH_Adm2_ProvDists.shp.shp')
    for f in (muni_shp, bgy_shp, prov_shp):
        ensure(f.exists(), f'{f} not found (SHAPES_DIR)')
    centroid_cache = cache / f"centroids-{sha256(bgy_shp)[:12]}-{sha256(muni_shp)[:12]}.json"
    if centroid_cache.exists():
        centroids = json.loads(centroid_cache.read_text())
    else:
        log('centroids: reading the 2023 PSA shapefiles (once; cached)')
        import geopandas as gpd
        read_file = gpd.read_file

        def read_renamed(path, *a, **k):
            df = read_file(path, *a, **k)
            name = Path(path).name
            if name.startswith('PH_Adm3'):
                return df.rename(columns={'adm3_psgc': 'psgc_code'})
            if name.startswith('PH_Adm2'):
                return df.rename(columns={'adm2_psgc': 'psgc_code', 'adm2_en': 'name'})
            return df
        approx.gpd.read_file = read_renamed
        approx.MUNICITY_SHP, approx.BARANGAY_SHP = muni_shp, bgy_shp
        centroids = approx.load_centroids()
        prov = read_renamed(prov_shp)
        prov = prov[prov['geo_level'].isin(['Prov', 'Dist'])][['psgc_code', 'name', 'geometry']].to_crs(4326)
        for row in prov.itertuples(index=False):
            code = approx.modernize(str(int(row.psgc_code)).zfill(10))
            pt = row.geometry.representative_point()
            centroids[code] = {'lng': float(pt.x), 'lat': float(pt.y), 'level': 'province', 'name': row.name,
                               'source': 'province_2023'}
        centroid_cache.write_text(json.dumps(centroids))
    district_anchor = {d: g.representative_point() for d, g in district_geom.items()}

    def union_anchor(ids):
        p = unary_union([district_geom[d] for d in ids]).representative_point()
        return float(p.x), float(p.y)

    # ------------------------------------------------------------------ places, as the map build makes them
    places: dict[str, dict] = {}

    def psgc_label(code):
        anc = matcher.ancestry(code)
        parts = [psgc[anc[lvl]]['name'] for lvl in ('barangay', 'sub_municipality', 'municipality', 'city', 'province') if lvl in anc]
        return ', '.join(parts) or psgc[code]['name']

    def leg_district_of(code):
        anc = matcher.ancestry(code)
        cands = ([anc['barangay']] if 'barangay' in anc else []) + [anc[l] for l in ('sub_municipality', 'municipality', 'city') if l in anc]
        for c in cands:
            a = leg_assign.get(c)
            if a and a.get('leg_id'):
                return psgc_leg_to_district.get(a['leg_id'])
        return None

    province_districts = defaultdict(set)
    for code, a in leg_assign.items():
        if a.get('leg_id') and a.get('parent_province_code'):
            province_districts[a['parent_province_code']].add(psgc_leg_to_district.get(a['leg_id']))

    def district_of_place(code, level):
        if level == 'province':
            ds = {d for d in province_districts.get(code, set()) if d}
            return next(iter(ds)) if len(ds) == 1 else None
        return leg_district_of(code)

    def psgc_place(code, level, anchor):
        key = f'psgc:{code}'
        if key not in places:
            places[key] = {'key': key, 'level': level, 'label': psgc_label(code),
                           'lng': round(anchor['lng'], 6), 'lat': round(anchor['lat'], 6),
                           'region': PSGC_REGION.get(code[:2]), 'district_ids': [d for d in [district_of_place(code, level)] if d]}
        return key

    def district_place(did):
        key = f'district:{did}'
        if key not in places:
            d, pt = our_districts[did], district_anchor[did]
            places[key] = {'key': key, 'level': 'deo', 'label': d['label'], 'lng': round(pt.x, 6), 'lat': round(pt.y, 6),
                           'region': region_key(d['region']), 'district_ids': [did]}
        return key

    def office_group_place(name, ids):
        ids = sorted(ids)
        key = 'offices:' + '+'.join(ids)
        if key not in places:
            lng, lat = union_anchor(ids)
            regions = {region_key(our_districts[d]['region']) for d in ids}
            places[key] = {'key': key, 'level': 'deo', 'label': name, 'lng': round(lng, 6), 'lat': round(lat, 6),
                           'region': next(iter(regions)) if len(regions) == 1 else None, 'district_ids': ids}
        return key

    by_region = defaultdict(list)
    for d in dist_ids:
        by_region[region_key(our_districts[d]['region'])].append(d)

    def region_place(rk):
        key = f'region:{rk}'
        if key not in places:
            lng, lat = union_anchor(by_region[rk])
            places[key] = {'key': key, 'level': 'region', 'label': rk, 'lng': round(lng, 6), 'lat': round(lat, 6),
                           'region': rk, 'district_ids': []}
        return key

    def town_of(code):
        anc = matcher.ancestry(code)
        return next((anc[k] for k in ('municipality', 'city', 'sub_municipality') if k in anc), None)

    def centroid_for(code, level, municipality_code=None):
        if level == 'province':
            c = centroids.get(code) or centroids.get(approx.modernize(code))
            return ({**c, 'psgc_code': code, 'placement_reason': 'province_2023'}, 'province') if c else (None, None)
        if level == 'sub_municipality':
            code, level = matcher.ancestry(code).get('city', code), 'city'
        return approx.resolve_centroid({'level': level, 'psgc_code': code, 'municipality_code': municipality_code}, centroids)

    def place_for(code, level):
        anc = matcher.ancestry(code)
        hit, reason = centroid_for(code, level, town_of(code) if level == 'barangay' else None)
        if hit:
            if reason in ('direct', 'province'):
                return psgc_place(code, 'city' if level == 'sub_municipality' else level, hit)
            drawn = hit['psgc_code']
            lvl = psgc[drawn]['level']
            return psgc_place(drawn, 'city' if lvl == 'sub_municipality' else lvl, hit)
        if level != 'province' and 'province' in anc:
            return place_for(anc['province'], 'province')
        return None

    def place_line(title_pub, office_label, listed_region):
        """A line the map has none for: the map build's order for a line it reads from text (GAA lines)."""
        flags = 0
        title, repairs = repair_text(title_pub)
        if repairs:
            flags |= FLAGS['text_repaired']
        title = readable_title(title)['title_clean']
        oid = office_of_label.get(office_label)
        ensure(oid or office_label == 'Central Office', f'office {office_label!r} is not in the House district index')
        office = offices.get(oid) if oid else None
        is_deo = 'District Engineering Office' in (office_label or '')
        office_region = region_key(office['region']) if office else region_key(listed_region)
        region_hint = None
        if office_region:
            region_hint = matcher.region_code({'NCR': 'NCR', 'CAR': 'CAR', 'BARMM': 'BARMM', 'NIR': 'NIR', 'MIMAROPA': 'MIMAROPA',
                                               'XIII': 'Region XIII'}.get(office_region, f'Region {office_region}'))
        office_hint = matcher.province_code(apply_place_spellings(office_label)) if is_deo else None
        # 1. GPS in the title
        g = analyze_text(title_pub)
        found = [(p.get('longitude'), p.get('latitude')) for p in (g or {}).get('points', [])
                 if p.get('longitude') is not None and p.get('latitude') is not None]
        if not found:
            found = wider_gps(title)
            if found:
                flags |= FLAGS['gps_wider_reader']
        pts = []
        for lng, lat in found:
            if PH_LNG[0] < lng < PH_LNG[1] and PH_LAT[0] < lat < PH_LAT[1] and on_land(lng, lat):
                if [round(lng, 6), round(lat, 6)] not in pts:
                    pts.append([round(lng, 6), round(lat, 6)])
            else:
                flags |= FLAGS['gps_not_drawn']
        # 2. the place the title names
        m = matcher.match(title, (), region_hint, office_hint)
        place_code, place_level = None, None
        locs = m['locations'] if m['status'] in ('name_matched', 'multiple_locations', 'province_only') else []
        if len(locs) == 1:
            place_code, place_level = locs[0]['psgc_code'], locs[0]['level']
        elif len(locs) > 1:
            specific = [l for l in locs if l['level'] != 'province']
            towns = {town_of(l['psgc_code']) for l in specific}
            provs = {l['ancestry'].get('province', {}).get('code') for l in specific}
            if len(specific) == 1:
                place_code, place_level = specific[0]['psgc_code'], specific[0]['level']
            elif specific and len(towns) == 1 and None not in towns:
                place_code = towns.pop()
                place_level = psgc[place_code]['level']
            elif specific and len(provs) == 1 and None not in provs:
                place_code, place_level = provs.pop(), 'province'
        if place_level == 'special_geographic_area':
            place_code = place_level = None
        title_region = PSGC_REGION.get(place_code[:2]) if place_code else None
        place_key, level = None, None
        if place_code:
            place_key = place_for(place_code, place_level)
            if place_key:
                level = places[place_key]['level']
        if pts:
            level = 'gps'
        elif place_key is None:
            dids = office['district_ids'] if office else []
            if len(dids) == 1:
                place_key, level = district_place(dids[0]), 'deo'
            elif len(dids) > 1:
                place_key, level = office_group_place(f"DPWH {office['name']}", dids), 'deo'
            elif office_region:
                place_key, level = region_place(office_region), 'region'
            else:
                level = 'none'
        district, basis = None, None
        if place_code:
            district = district_of_place(place_code, place_level)
            basis = 'title' if district else None
        gd = gps_district(pts) if pts else None
        if district is None and gd:
            district, basis = gd, 'gps'
        elif district and gd and gd != district:
            flags |= FLAGS['gps_district_differs']
        if district is None and office and len(office['district_ids']) == 1:
            district, basis = office['district_ids'][0], 'deo'
        title_prov = matcher.ancestry(place_code).get('province') if place_code else None
        if office_hint and title_prov and title_prov != office_hint:
            flags |= FLAGS['office_elsewhere']
        return {'title': title, 'title_published': title_pub if title != title_pub else None, 'level': level,
                'place': place_key, 'pts': pts or None, 'district': district, 'basis': basis,
                'region': title_region or office_region, 'flags': flags, 'psgc_status': m['status']}

    # ------------------------------------------------------------------ the report's DPWH list
    pq = data / 'bicam/2027/programs/dpwh/projects.parquet'
    cols = ['id', 'title', 'office', 'region', 'program', 'pap', 'nep_php', 'house_php', 'senate_php', 'bicam_php', 'move',
            'bicam_doc', 'bicam_page']
    report = {r[0]: dict(zip(cols, r)) for r in duckdb.connect().sql(
        f"SELECT {', '.join(cols)} FROM read_parquet('{pq}')").fetchall()}
    ensure(len(report) > 15000, f'{pq}: {len(report)} rows')
    bicam_summary = json.loads((data / 'bicam/2027/programs/dpwh/summary.json').read_text())
    for r in report.values():
        ensure(r['move'] in STATUSES, f"{r['id']}: status {r['move']!r} unknown")

    def in_scope(topic, r):
        if topic == 'flood':
            return r['program'] == FLOOD_PROGRAM
        title = readable_title(repair_text(r['title'] or '')[0])['title_clean']
        title = PAP_IN_TITLE.sub('', title)
        return r['pap'] == MPB_PAP or bool(mpb_title_scope(title)[1])

    def origin_of(r):
        if (r['house_php'] or 0) > 0:
            return 'house'
        if (r['senate_php'] or 0) > 0:
            return 'senate'
        return 'nep' if (r['nep_php'] or 0) > 0 else 'report'

    built_at = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    topics = [('mpb', data / 'hgab/2027/mpb-years', 'bettergov-multi-purpose-buildings-2027-bicam.csv'),
              ('flood', data / 'hgab/2027/flood-compare', 'bettergov-flood-control-2027-bicam.csv')]
    for topic, out, csv_name in topics:
        places.clear()
        L = json.loads((out / 'lines.json').read_text())
        c = {k: i for i, k in enumerate(L['cols'])}
        at = lambda row, k: row[c[k]] if len(row) > c[k] else None
        base = [row for row in L['rows'] if at(row, 'fy') == 2027]
        base_ids = {at(row, 'id') for row in base}
        checks = []

        def check(key, ok, detail):
            checks.append({'key': key, 'ok': bool(ok), 'detail': detail})
            ensure(ok, f'{topic}: check {key} failed: {detail}')

        # every 2027 line of the map: its bicam amount
        rows, missing, amount_diff = [], [], []
        for row in base:
            r = report.get(f"dpwh:{at(row, 'id')}")
            if r is None:
                missing.append(at(row, 'id'))
                continue
            if (r['nep_php'] or None) != at(row, 'nep_php') or (r['house_php'] or None) != at(row, 'house_php'):
                amount_diff.append(at(row, 'id'))
            page = r['bicam_page'] if r['bicam_doc'] else None
            rows.append([at(row, 'id'), r['bicam_php'] or 0, STATUSES.index(r['move']), page,
                         r['bicam_doc'] if page else None])
        check('every-line', not missing, f'every 2027 line of the map ({len(base)}) is a row of the report\'s list; missing: {missing[:5] or "none"}')
        check('map-amounts', not amount_diff, f'each row\'s NEP and House bill amounts equal the map line\'s: {len(amount_diff)} differ {amount_diff[:5]}')

        # the report's lines the map has none for
        new = [r for k, r in report.items() if k.split(':', 1)[1] not in base_ids and in_scope(topic, r)]
        # A House bill project outside the map: the House bill files it under another program and the report under the
        # topic's (flood control: a sea wall the House bill lists under bridge repair). Counted as the report files it.
        house_new = [r for r in new if (r['house_php'] or 0) > 0]
        check('house-refiled', all(topic == 'flood' and r['program'] == FLOOD_PROGRAM for r in house_new),
              f"House bill projects outside the map are only those the report files under the {FLOOD_PROGRAM}: "
              f"{[(r['id'], r['pap'], r['house_php']) for r in house_new] or 'none'}")
        new_funded = [r for r in new if (r['bicam_php'] or 0) > 0]
        extra = []
        for r in sorted(new_funded, key=lambda r: r['id']):
            p = place_line(r['title'], r['office'], r['region'])
            title = PAP_IN_TITLE.sub('', p['title'])
            extra.append({**p, 'title': title, 'id': r['id'].split(':', 1)[1], 'office': r['office'], 'pap': r['pap'] or '',
                          'rule': ('pap+title' if r['pap'] == MPB_PAP and mpb_title_scope(title)[1] else 'pap' if r['pap'] == MPB_PAP else 'title')
                          if topic == 'mpb' else 'pap',
                          'bicam': r['bicam_php'], 'status': r['move'], 'origin': origin_of(r),
                          'senate': r['senate_php'] or None, 'nep': r['nep_php'] or None,
                          'page': r['bicam_page'] if r['bicam_doc'] else None, 'doc': r['bicam_doc'] if r['bicam_page'] else None})
        log(f'{topic}: {len(base):,} lines of the map, {len(new):,} report lines outside it ({len(new_funded):,} with a bicam amount)')

        # totals
        T = lambda: {'lines': 0, 'php': 0}
        def add(t, php):
            t['lines'] += 1
            t['php'] += php
        tot = {k: T() for k in ('bicam', 'house', 'kept_house', 'dropped_house', 'dropped_inserted', 'kept_inserted', 'map_bicam', 'extra')}
        by_status = {s: T() for s in STATUSES}
        by_origin = {o: T() for o in ORIGINS}
        cls_of = {at(row, 'id'): L['classes'][at(row, 'class') or 0] for row in base}
        house_of = {at(row, 'id'): at(row, 'house_php') for row in base}
        for rid, php, st, _, _ in rows:
            h = house_of[rid]
            if h is not None:
                add(tot['house'], h)
            if php > 0:
                add(tot['bicam'], php)
                add(tot['map_bicam'], php)
                add(by_status[STATUSES[st]], php)
                if h is not None:
                    add(tot['kept_house'], php)
                    if cls_of[rid] == 'house_only':
                        add(tot['kept_inserted'], php)
            elif h is not None:
                add(tot['dropped_house'], h)
                add(by_status[STATUSES[st]], 0)
                if cls_of[rid] == 'house_only':
                    add(tot['dropped_inserted'], h)
        for e in extra:
            add(tot['bicam'], e['bicam'])
            add(tot['extra'], e['bicam'])
            add(by_status[e['status']], e['bicam'])
            add(by_origin[e['origin']], e['bicam'])
        check('house-total', tot['house']['php'] == sum(h for h in house_of.values() if h is not None),
              f"the House bill lines add up to the map's House bill total (₱{tot['house']['php']:,})")

        # reconciliation with the report's list
        if topic == 'flood':
            program = sum(r['bicam_php'] or 0 for r in report.values() if r['program'] == FLOOD_PROGRAM)
            outside = [(k, r['bicam_php'] or 0) for k, r in report.items() if k.split(':', 1)[1] in base_ids and r['program'] != FLOOD_PROGRAM]
            outside_php = sum(v for _, v in outside)
            fap = all(report[k]['program'] == 'Foreign-Assisted Projects' for k, _ in outside)
            check('report-program', tot['bicam']['php'] == program + outside_php and fap,
                  f"the bicam lines (₱{tot['bicam']['php']:,}) = the report's {FLOOD_PROGRAM} (₱{program:,}) + {len(outside)} "
                  f"foreign-assisted flood projects of the House bill it prints under Foreign-Assisted Projects (₱{outside_php:,})")
            recon = {'program_php': program, 'foreign_assisted': {'lines': len(outside), 'php': outside_php}}
        else:
            in_list = sum(r['bicam_php'] or 0 for k, r in report.items() if k.split(':', 1)[1] in base_ids or in_scope('mpb', r))
            check('report-list', tot['bicam']['php'] == in_list,
                  f"the bicam lines (₱{tot['bicam']['php']:,}) = the report's DPWH projects in the map or in scope (₱{in_list:,})")
            pap_php = sum(r['bicam_php'] or 0 for r in report.values() if r['pap'] == MPB_PAP)
            recon = {'bip_mpb_php': pap_php}
        all_php = sum(r['bicam_php'] or 0 for r in report.values())
        check('report-dpwh', all_php == bicam_summary['bicam_php'],
              f"the report's DPWH list adds up to its summary (₱{all_php:,} = ₱{bicam_summary['bicam_php']:,})")
        check('places', all(e['pts'] if e['level'] == 'gps' else e['level'] == 'none' or e['place'] for e in extra),
              f"every new line has a GPS point or a place, or is counted as not placed: {dict(Counter(e['level'] for e in extra))}")

        # extra lines in lines.json's format (the page decodes them with decodeMpbLines and adds them)
        place_list = sorted({e['place'] for e in extra if e['place']})
        place_ix = {k: i for i, k in enumerate(place_list)}
        office_list = sorted({e['office'] for e in extra if e['office']})
        office_ix = {o: i for i, o in enumerate(office_list)}
        pap_list = sorted({e['pap'] for e in extra})
        pap_ix = {p: i for i, p in enumerate(pap_list)}
        region_ix = {r: i for i, r in enumerate(L['regions'])}
        district_ix = {d[0]: i for i, d in enumerate(L['districts'])}
        for e in extra:
            ensure(e['region'] is None or e['region'] in region_ix, f"{e['id']}: region {e['region']} not in lines.json")
            ensure(e['district'] is None or e['district'] in district_ix, f"{e['id']}: district {e['district']} not in lines.json")
        nx = lambda d, k: -1 if k is None else d[k]
        ecols = [k for k in L['cols']]

        def row_of(e):
            v = {'id': e['id'], 'fy': 2027, 'title': e['title'], 'office': nx(office_ix, e['office']), 'pap': pap_ix[e['pap']],
                 'rule': RULES.index(e['rule']), 'level': LEVELS.index(e['level']), 'place': nx(place_ix, e['place']),
                 'district': nx(district_ix, e['district']), 'basis': BASES.index(e['basis']), 'region': nx(region_ix, e['region']),
                 'flags': e['flags'], 'gaa_php': None, 'pts': e['pts'], 'nep_php': None, 'house_php': None, 'class': None,
                 'nep_page': None, 'house_page': None, 'gaa_page': None}
            r = [v[k] for k in ecols]
            while r and r[-1] is None:
                r.pop()
            return r
        extra_file = {
            'schema': 1, 'built_at': built_at, 'source_commit': COMMIT, 'budgets': [],
            'levels': LEVELS, 'bases': BASES, 'rules': RULES, 'classes': CLASSES, 'flag_bits': FLAGS,
            'regions': L['regions'], 'districts': L['districts'], 'offices': office_list, 'paps': pap_list,
            'place_cols': L['place_cols'],
            'places': [[k.removeprefix('psgc:'), LEVELS.index(places[k]['level']), places[k]['label'], places[k]['lng'],
                        places[k]['lat'], nx(region_ix, places[k]['region']), [district_ix[d] for d in places[k]['district_ids']]]
                       for k in place_list],
            'cols': ecols, 'rows': [row_of(e) for e in extra],
        }

        # CSV: every bicam line (and the House bill lines it doesn't fund), with its place
        base_places = L['places']
        level_words = {'gps': 'GPS in the title', 'barangay': 'barangay named in the title', 'municipality': 'municipality named in the title',
                       'city': 'city named in the title', 'province': 'province named in the title', 'deo': 'DPWH office (DEO)',
                       'region': 'region', 'none': 'not placed'}
        labels = CSV_STATUS_LABELS
        buf = io.StringIO()
        w = csv.writer(buf, lineterminator='\n')
        w.writerow(CSV_COLUMNS)
        page_url = lambda doc, page: f'https://budget-assets.bettergov.ph/bicam/2027/pdf/{doc}.pdf#page={page}' if doc and page else ''
        for row, (rid, php, st, page, doc) in zip(base, rows):
            r = report[f'dpwh:{rid}']
            pi = at(row, 'place')
            pl = base_places[pi] if pi is not None and pi >= 0 else None
            pts = at(row, 'pts')
            di = at(row, 'district')
            oi, ri = at(row, 'office'), at(row, 'region')
            w.writerow([rid, at(row, 'title'), L['offices'][oi] if oi is not None and oi >= 0 else '',
                        L['regions'][ri] if ri is not None and ri >= 0 else '',
                        'house_bill_or_nep', at(row, 'nep_php') or '', at(row, 'house_php') or '', r['senate_php'] or '', php or '',
                        STATUSES[st], labels[STATUSES[st]], '', level_words[LEVELS[at(row, 'level')]], pl[2] if pl else '',
                        pts[0][0] if pts else (pl[3] if pl else ''), pts[0][1] if pts else (pl[4] if pl else ''),
                        L['districts'][di][1] if di is not None and di >= 0 else '', page or '', page_url(doc, page)])
        for e in extra:
            pl = places.get(e['place']) if e['place'] else None
            w.writerow([e['id'], e['title'], e['office'] or '', e['region'] or '', 'bicam_report', e['nep'] or '', '', e['senate'] or '', e['bicam'],
                        e['status'], labels[e['status']], e['origin'], level_words[e['level']], pl['label'] if pl else '',
                        e['pts'][0][0] if e['pts'] else (pl['lng'] if pl else ''), e['pts'][0][1] if e['pts'] else (pl['lat'] if pl else ''),
                        our_districts[e['district']]['label'] if e['district'] else '', e['page'] or '', page_url(e['doc'], e['page'])])
        csv_bytes = ('\ufeff' + buf.getvalue()).encode('utf-8')
        (out / 'bicam.csv').write_bytes(csv_bytes)

        doc_list = sorted({r[4] for r in rows if r[4]} | {e['doc'] for e in extra if e['doc']})
        doc_ix = {d: i for i, d in enumerate(doc_list)}
        f = {
            'schema': 1, 'built_at': built_at, 'topic': topic, 'report': REPORT,
            'source': {'file': str(pq.relative_to(data.parent)) if pq.is_relative_to(data.parent) else str(pq), 'sha256': sha256(pq),
                       'lines_built_at': L['built_at']},
            'statuses': STATUSES, 'origins': ORIGINS, 'docs': doc_list,
            # [line id, bicam amount (0: not in the report), status index, the report's PDF page or null, its volume index]
            'rows': [[rid, php, st, page, doc_ix[doc] if doc else None] for rid, php, st, page, doc in rows],
            # The report's lines the map has none for: lines.json's format; amounts beside them, row for row.
            'extra': extra_file,
            'extra_rows': [[e['bicam'], STATUSES.index(e['status']), ORIGINS.index(e['origin']), e['page'],
                            doc_ix[e['doc']] if e['doc'] else None] for e in extra],
            'totals': {**tot, 'by_status': by_status, 'by_origin': by_origin,
                       'extra_levels': dict(Counter(e['level'] for e in extra)), **recon},
            'checks': checks,
            'outputs': {'bicam.csv': {'sha256': __import__('hashlib').sha256(csv_bytes).hexdigest(), 'bytes': len(csv_bytes)}},
        }
        write_json(out / 'bicam.json', f)
        t = f['totals']
        log(f"  bicam ₱{t['bicam']['php']:,} in {t['bicam']['lines']:,} lines: House bill lines kept ₱{t['kept_house']['php']:,} "
            f"({t['kept_house']['lines']:,}), dropped {t['dropped_house']['lines']:,} (₱{t['dropped_house']['php']:,} in the House bill); "
            f"new {t['extra']['lines']:,} ₱{t['extra']['php']:,} {dict((k, v['lines']) for k, v in by_origin.items())}; "
            f"placed {t['extra_levels']}")
        log(f"  wrote {out / 'bicam.json'} ({(out / 'bicam.json').stat().st_size / 1e3:.0f} KB) and bicam.csv ({len(csv_bytes) / 1e3:.0f} KB)")

    # ------------------------------------------------------------------ roads and bridges (data/gaa/roads)
    # Jason, 2026-12-28: "have we done work on updating our infrastructure pages with bicam data? … /gaa/roads/leaderboards".
    # The roads page's 2027 lines are the House bill's and the NEP's files (scripts/gaa-roads/build.py); the bicam is one
    # more budget file in their format, lines-bicam-2027.json: every 2027 road line at its bicam amount (only those with
    # one), then the report's road lines neither file has, placed by the map's chain. Their drawings come from the House
    # bill's and the NEP's files; a new line has none (no DPWH contract on its road is matched yet).
    roads_dir = data / 'gaa/roads'
    if not (roads_dir / 'lines-house-2027.json').exists():
        log('roads: no data/gaa/roads/lines-house-2027.json (npm run build:gaa-roads): skipped')
        return
    import importlib.util
    spec = importlib.util.spec_from_file_location('roads_build', HERE.parent / 'gaa-roads/build.py')
    RB = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(HERE.parent / 'gaa-roads'))
    spec.loader.exec_module(RB)
    from stations import SECTION_ID, length_of, stations  # noqa: E402  scripts/gaa-roads/stations.py

    places.clear()
    files = {k: json.loads((roads_dir / f'lines-{k}-2027.json').read_text()) for k in ('house', 'nep')}
    H, N = files['house'], files['nep']
    ensure(H['regions'] == N['regions'] and H['districts'] == N['districts'] and H['cols'] == N['cols']
           and H['levels'] == N['levels'] and H['parts'] == N['parts'], 'roads: the House bill and NEP files differ in their lists')
    RC = {k: i for i, k in enumerate(H['cols'])}
    rat = lambda row, k: row[RC[k]] if len(row) > RC[k] else None
    rchecks = []

    def rcheck(key, ok, detail):
        rchecks.append({'key': key, 'ok': bool(ok), 'detail': detail})
        ensure(ok, f'roads: check {key} failed: {detail}')

    # Each 2027 line once, decoded (the House bill's row where both files have it: same title and place, checked).
    def decode(f, row):
        v = {k: rat(row, k) for k in f['cols']}
        v['office'] = f['offices'][v['office']] if v['office'] is not None and v['office'] >= 0 else None
        v['pap'] = f['paps'][v['pap']] if v['pap'] is not None and v['pap'] >= 0 else ''
        p = f['places'][v['place']] if v['place'] is not None and v['place'] >= 0 else None
        v['place'] = p
        return v
    base = {}
    for k in ('house', 'nep'):
        for row in files[k]['rows']:
            v = decode(files[k], row)
            if v['id'] in base:
                b = base[v['id']]
                ensure(b['title'] == v['title'] and (b['place'] or [None])[0] == (v['place'] or [None])[0],
                       f"roads: {v['id']} differs between the House bill's and the NEP's files")
                continue
            base[v['id']] = v
    rows_bicam, missing, amount_diff, dropped = [], [], [], []
    for rid, v in base.items():
        r = report.get(f'dpwh:{rid}')
        if r is None:
            missing.append(rid)
            continue
        if (r['nep_php'] or None) != v['nep_php'] or (r['house_php'] or None) != v['house_php']:
            amount_diff.append(rid)
        if (r['bicam_php'] or 0) > 0:
            rows_bicam.append((v, r, None))
        elif v['house_php']:
            dropped.append((v, r))
    rcheck('every-line', not missing, f"every 2027 road line ({len(base):,}) is a row of the report's list; missing: {missing[:5] or 'none'}")
    rcheck('amounts', not amount_diff, f"each row's NEP and House bill amounts equal the roads page's: {len(amount_diff)} differ {amount_diff[:5]}")

    def road_part(r):
        program, pap = r['program'], r['pap'] or ''
        if program == 'Asset Preservation Program' and RB.DRAINAGE_2027.match(pap):
            return 'drainage'
        return (RB.PROGRAM_PART.get(program)
                or ('bip' if program == 'Convergence and Special Support Program' and RB.BIP_2027.match(pap) else None)
                or ('ppp' if RB.PPP_2027.match(pap) else None))
    new = [r for k, r in report.items() if k.split(':', 1)[1] not in base and road_part(r)]
    house_new = [r for r in new if (r['house_php'] or 0) > 0]
    rcheck('house-refiled', not house_new, f"no House bill project is outside the roads page: {[(r['id'], r['program'], r['pap']) for r in house_new][:5] or 'none'}")
    extras = []
    for r in sorted((r for r in new if (r['bicam_php'] or 0) > 0), key=lambda r: r['id']):
        p = place_line(r['title'], r['office'], r['region'])
        ranges, review = stations(r['title'])
        flags = p['flags'] | (RB.FLAGS['stations_review'] if review else 0)
        extras.append({
            'id': r['id'].split(':', 1)[1], 'fy': 2027, 'title': PAP_IN_TITLE.sub('', p['title']), 'office': r['office'],
            'pap': r['pap'] or '', 'part': road_part(r), 'level': p['level'], 'place_key': p['place'], 'district_id': p['district'],
            'basis': p['basis'], 'region_key': p['region'], 'flags': flags, 'pts': p['pts'], 'stations': ranges or None,
            'length_m': length_of(ranges), 'sections': SECTION_ID.findall(r['title'] or '') or None, 'report': r,
        })
    log(f"roads: {len(base):,} 2027 lines, {len(rows_bicam):,} with a bicam amount; {len(dropped):,} House bill lines left out; "
        f"{len(new):,} report road lines outside them ({len(extras):,} with a bicam amount)")

    # The file: lines-house-2027.json's lists, merged, and the bicam's columns after its own.
    r_regions, r_districts = H['regions'], H['districts']
    region_ix = {r: i for i, r in enumerate(r_regions)}
    district_ix = {d[0]: i for i, d in enumerate(r_districts)}
    for e in extras:
        ensure(e['region_key'] is None or e['region_key'] in region_ix, f"roads: {e['id']}: region {e['region_key']} unknown")
        ensure(e['district_id'] is None or e['district_id'] in district_ix, f"roads: {e['id']}: district {e['district_id']} unknown")
    out_places, place_ix = [], {}

    def add_place(p):
        if p[0] not in place_ix:
            place_ix[p[0]] = len(out_places)
            out_places.append(p)
        return place_ix[p[0]]
    for e in extras:
        if e['place_key']:
            q = places[e['place_key']]
            key = e['place_key'].removeprefix('psgc:')
            e['place_tuple'] = [key, H['levels'].index(q['level']), q['label'], q['lng'], q['lat'], region_ix[q['region']] if q['region'] else -1,
                                [district_ix[d] for d in q['district_ids']]]
    lines_out = [(v, r, None) for v, r, _ in rows_bicam] + [(None, e['report'], e) for e in extras]
    offices_out = sorted({(v['office'] if v else e['office']) for v, r, e in lines_out if (v['office'] if v else e['office'])})
    paps_out = sorted({(v['pap'] if v else e['pap']) for v, r, e in lines_out})
    office_ix = {o: i for i, o in enumerate(offices_out)}
    pap_ix = {p: i for i, p in enumerate(paps_out)}
    docs = sorted({r['bicam_doc'] for _, r, _ in lines_out if r['bicam_doc'] and r['bicam_page']})
    doc_ix = {d: i for i, d in enumerate(docs)}
    bcols = H['cols'] + ['senate_php', 'bicam_php', 'bicam_status', 'bicam_origin', 'bicam_page', 'bicam_doc']
    rflag = lambda bits: sum(RB.FLAGS[name] for name, bit in FLAGS.items() if bits & bit and name in RB.FLAGS)
    out_rows = []
    for v, r, e in sorted(lines_out, key=lambda t: t[1]['id']):
        page = r['bicam_page'] if r['bicam_doc'] else None
        tail = [r['senate_php'] or None, r['bicam_php'], STATUSES.index(r['move']), None if v else ORIGINS.index(origin_of(r)),
                page, doc_ix[r['bicam_doc']] if page else None]
        if v:
            row = [v[k] for k in H['cols']]
            row[RC['office']] = office_ix[v['office']] if v['office'] else -1
            row[RC['pap']] = pap_ix[v['pap']]
            row[RC['place']] = add_place(v['place']) if v['place'] else -1
        else:
            vals = {'id': e['id'], 'fy': 2027, 'title': e['title'], 'office': office_ix[e['office']] if e['office'] else -1,
                    'pap': pap_ix[e['pap']], 'part': H['parts'].index(e['part']), 'level': H['levels'].index(e['level']),
                    'place': add_place(e['place_tuple']) if e['place_key'] else -1,
                    'district': district_ix[e['district_id']] if e['district_id'] else -1,
                    'basis': H['bases'].index(e['basis']), 'region': region_ix[e['region_key']] if e['region_key'] else -1,
                    'flags': rflag(e['flags']), 'gaa_php': None, 'pts': e['pts'], 'contract': None, 'contractor': None,
                    'stations': e['stations'], 'length_m': e['length_m'], 'sections': e['sections'], 'nep_php': r['nep_php'] or None,
                    'house_php': None, 'class': None, 'gaa_page': None, 'nep_page': None, 'house_page': None}
            row = [vals[k] for k in H['cols']]
        out_rows.append(row + tail)
    lines_file = {
        'schema': 1, 'built_at': built_at, 'source_commit': COMMIT, 'budget': {'key': 'bicam-2027', 'fy': 2027, 'stage': 'bicam'},
        'levels': H['levels'], 'bases': H['bases'], 'parts': H['parts'], 'classes': H['classes'], 'flag_bits': H['flag_bits'],
        'regions': r_regions, 'districts': r_districts, 'offices': offices_out, 'paps': paps_out, 'place_cols': H['place_cols'],
        'places': out_places, 'statuses': STATUSES, 'origins': ORIGINS, 'docs': docs, 'cols': bcols, 'rows': out_rows,
    }
    lines_path = roads_dir / 'lines-bicam-2027.json'
    write_json(lines_path, lines_file)

    # Drawings: the House bill's, else the NEP's, for each line the bicam funds.
    geoms = {k: json.loads((roads_dir / f'geom-{k}-2027.json').read_text()) for k in ('house', 'nep')}
    ensure(geoms['house']['cols'] == geoms['nep']['cols'], 'roads: the drawings differ in their columns')
    out_ids = {row[RC['id']] for row in out_rows}
    grows, seen = [], set()
    for k in ('house', 'nep'):
        for g in geoms[k]['rows']:
            if g[0] in out_ids and g[0] not in seen:
                seen.add(g[0])
                grows.append(g)
    geom_file = {**{k: v for k, v in geoms['house'].items() if k != 'rows'}, 'budget': 'bicam-2027', 'rows': grows}
    geom_path = roads_dir / 'geom-bicam-2027.json'
    write_json(geom_path, geom_file)

    # The budget's figures, as summary.json gives the other budgets (src/lib/gaa-roads.ts RoadsBudget), and the bicam's own.
    R_LEVELS = H['levels']
    total_php = sum(row[bcols.index('bicam_php')] for row in out_rows)
    part_tot = defaultdict(lambda: {'lines': 0, 'php': 0})
    levels = Counter()
    st_lines, st_m, st_review = 0, 0, 0
    classes = Counter()
    for row in out_rows:
        php = row[bcols.index('bicam_php')]
        pt = part_tot[H['parts'][row[RC['part']]]]
        pt['lines'] += 1
        pt['php'] += php
        levels[R_LEVELS[row[RC['level']]]] += 1
        if row[RC['stations']]:
            st_lines += 1
            st_m += row[RC['length_m']] or 0
        if (row[RC['flags']] or 0) & RB.FLAGS['stations_review']:
            st_review += 1
        cl = row[RC['class']]
        classes[H['classes'][cl] if cl else 'bicam_report'] += 1
    house_sum = json.loads((roads_dir / 'summary.json').read_text())
    part_label = {p['key']: p['label'] for b in house_sum['budgets'] for p in b['parts']}
    elsewhere = [r for k, r in report.items() if k.split(':', 1)[1] not in base and not road_part(r) and (r['bicam_php'] or 0) > 0
                 and RB.ROAD_WORDS.search(r['title'] or '')]
    budget = {
        'key': 'bicam-2027', 'fy': 2027, 'stage': 'bicam', 'lines': len(out_rows), 'php': total_php,
        'source': f'{REPORT}, its DPWH project list',
        'parts': [{'key': p, 'label': part_label.get(p, p), **part_tot[p]} for p in H['parts'] if p in part_tot],
        'levels': {k: levels.get(k, 0) for k in R_LEVELS}, 'contracts': {'linked': 0, 'placed': 0},
        'stations': {'lines': st_lines, 'length_m': st_m, 'review': st_review}, 'classes': dict(classes),
        'road_titled_elsewhere': {'lines': len(elsewhere), 'php': sum(r['bicam_php'] for r in elsewhere)},
    }
    T = lambda: {'lines': 0, 'php': 0}
    tot = {k: T() for k in ('kept_house', 'kept_nep_only', 'dropped_house', 'extra')}
    by_status = {s: T() for s in STATUSES}
    by_origin = {o: T() for o in ORIGINS}
    dropped_parts = defaultdict(T)
    for v, r, _ in rows_bicam:
        t = tot['kept_house'] if v['house_php'] else tot['kept_nep_only']
        t['lines'] += 1
        t['php'] += r['bicam_php']
        by_status[r['move']]['lines'] += 1
        by_status[r['move']]['php'] += r['bicam_php']
    for v, r in dropped:
        tot['dropped_house']['lines'] += 1
        tot['dropped_house']['php'] += v['house_php']
        dp = dropped_parts[H['parts'][v['part']]]
        dp['lines'] += 1
        dp['php'] += v['house_php']
        by_status[r['move']]['lines'] += 1
    for e in extras:
        r = e['report']
        tot['extra']['lines'] += 1
        tot['extra']['php'] += r['bicam_php']
        by_status[r['move']]['lines'] += 1
        by_status[r['move']]['php'] += r['bicam_php']
        by_origin[origin_of(r)]['lines'] += 1
        by_origin[origin_of(r)]['php'] += r['bicam_php']
    rcheck('total', total_php == tot['kept_house']['php'] + tot['kept_nep_only']['php'] + tot['extra']['php'],
           f"the file's lines (₱{total_php:,}) = House bill and NEP lines kept + the report's new road lines")
    in_scope_php = sum(r['bicam_php'] or 0 for k, r in report.items() if k.split(':', 1)[1] in base or road_part(r))
    rcheck('report-list', total_php == in_scope_php,
           f"₱{total_php:,} = the report's DPWH projects on the roads page or in its road programs (₱{in_scope_php:,})")
    rcheck('places', all(e['pts'] if e['level'] == 'gps' else e['level'] == 'none' or e['place_key'] for e in extras),
           f"every new road line has a GPS point or a place, or is counted as not placed: {dict(Counter(e['level'] for e in extras))}")
    rcheck('drawings', all(g[0] in out_ids for g in grows), f'{len(grows):,} drawings, each of a line in the file')

    # CSV: every bicam road line and every House bill road line it leaves out
    level_words = {'gps': 'GPS in the title', 'barangay': 'barangay named in the title', 'municipality': 'municipality named in the title',
                   'city': 'city named in the title', 'province': 'province named in the title', 'deo': 'DPWH office (DEO)',
                   'region': 'region', 'none': 'not placed', 'contract': 'DPWH contract'}
    page_url = lambda doc, page: f'https://budget-assets.bettergov.ph/bicam/2027/pdf/{doc}.pdf#page={page}' if doc and page else ''
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator='\n')
    w.writerow(ROADS_CSV_COLUMNS)
    csv_rows = [(v, r, None) for v, r, _ in rows_bicam] + [(v, r, None) for v, r in dropped] + [(None, e['report'], e) for e in extras]
    for v, r, e in sorted(csv_rows, key=lambda t: t[1]['id']):
        page = r['bicam_page'] if r['bicam_doc'] else None
        if v:
            pl, pts = v['place'], v['pts']
            lvl, part = R_LEVELS[v['level']], H['parts'][v['part']]
            dist = r_districts[v['district']][1] if v['district'] is not None and v['district'] >= 0 else ''
            reg = r_regions[v['region']] if v['region'] is not None and v['region'] >= 0 else ''
            title, office, src, first = v['title'], v['office'] or '', 'house_bill_or_nep', ''
            st, lm = v['stations'], v['length_m']
        else:
            pl, pts = e.get('place_tuple'), e['pts']
            lvl, part = e['level'], e['part']
            dist = our_districts[e['district_id']]['label'] if e['district_id'] else ''
            reg, title, office, src, first = e['region_key'] or '', e['title'], e['office'] or '', 'bicam_report', origin_of(r)
            st, lm = e['stations'], e['length_m']
        w.writerow([r['id'].split(':', 1)[1], title, part, office, reg, src, r['nep_php'] or '', r['house_php'] or '', r['senate_php'] or '',
                    r['bicam_php'] or '', r['move'], CSV_STATUS_LABELS[r['move']], first, level_words[lvl], pl[2] if pl else '',
                    pts[0][0] if pts else (pl[3] if pl else ''), pts[0][1] if pts else (pl[4] if pl else ''), dist,
                    '; '.join(f'{a}-{b}' for a, b in st) if st else '', lm or '', page or '', page_url(r['bicam_doc'], page)])
    csv_bytes = ('\ufeff' + buf.getvalue()).encode('utf-8')
    (roads_dir / 'bicam.csv').write_bytes(csv_bytes)
    hx = lambda b: __import__('hashlib').sha256(b).hexdigest()
    summary_file = {
        'schema': 1, 'built_at': built_at, 'report': REPORT,
        'source': {'file': str(pq.relative_to(data.parent)) if pq.is_relative_to(data.parent) else str(pq), 'sha256': sha256(pq),
                   'lines_built_at': H['built_at']},
        'budget': budget, 'statuses': STATUSES, 'origins': ORIGINS,
        'totals': {**tot, 'by_status': by_status, 'by_origin': by_origin, 'dropped_parts': dict(dropped_parts),
                   'extra_levels': dict(Counter(e['level'] for e in extras))},
        'draw': {'key': 'bicam-2027', 'drawn': len(grows)},
        'checks': rchecks,
        'outputs': {'lines-bicam-2027.json': {'sha256': sha256(lines_path), 'bytes': lines_path.stat().st_size},
                    'geom-bicam-2027.json': {'sha256': sha256(geom_path), 'bytes': geom_path.stat().st_size},
                    'bicam.csv': {'sha256': hx(csv_bytes), 'bytes': len(csv_bytes)}},
    }
    write_json(roads_dir / 'bicam.json', summary_file)
    log(f"  bicam ₱{total_php:,} in {len(out_rows):,} road lines: kept ₱{tot['kept_house']['php']:,} ({tot['kept_house']['lines']:,}) "
        f"+ NEP-only {tot['kept_nep_only']['lines']}, left out {tot['dropped_house']['lines']:,} (₱{tot['dropped_house']['php']:,} in the House bill), "
        f"new {tot['extra']['lines']:,} ₱{tot['extra']['php']:,} {dict((k, v['lines']) for k, v in by_origin.items())}; placed {summary_file['totals']['extra_levels']}")
    log(f"  wrote {lines_path} ({lines_path.stat().st_size / 1e3:.0f} KB), {geom_path.name} ({len(grows):,} drawn) and bicam.csv ({len(csv_bytes) / 1e3:.0f} KB)")


CSV_STATUS_LABELS = {
    'same': 'Same in all three', 'put_back': 'Restored from House', 'stays_removed': 'Stays removed in the bicam',
    'removed': 'Removed in the bicam', 'new_amount': 'New amount in the bicam', 'house_amount': 'House amount in the bicam',
    'senate_amount': 'Senate amount in the bicam', 'nep_only': 'NEP only', 'put_back_nep': 'Restored from NEP',
    'kept_insertion': 'Kept in the bicam', 'insertion_new_amount': 'Kept in the bicam, new amount', 'added': 'Bicam report only'}
ROADS_CSV_COLUMNS = ['line_id', 'title', 'road_part', 'dpwh_office', 'region', 'line_source', 'nep_php', 'house_bill_php',
                     'senate_third_reading_php', 'bicam_php', 'bicam_status', 'bicam_status_label', 'first_in', 'placed_by', 'place',
                     'longitude', 'latitude', 'legislative_district', 'stations_m', 'length_m', 'bicam_pdf_page', 'bicam_pdf_url']
CSV_COLUMNS = ['line_id', 'title', 'dpwh_office', 'region', 'line_source', 'nep_php', 'house_bill_php', 'senate_third_reading_php',
               'bicam_php', 'bicam_status',
               'bicam_status_label', 'first_in', 'placed_by', 'place', 'longitude', 'latitude', 'legislative_district',
               'bicam_pdf_page', 'bicam_pdf_url']


if __name__ == '__main__':
    main()
