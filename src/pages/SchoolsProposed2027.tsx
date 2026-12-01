/**
 * `/schools/2027` — Analysis of the FY 2027 Proposed LGU School Building Program
 * (ED Karol / Sen. Bam list: 545 schools, 2,032 classrooms, ₱7.112B), read against
 * SY 2023–2024 classroom shortages, FY 2026 SBP allocations, and FY 2027 DPWH lines.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Columns } from '../components/SchoolsCharts';
import { SchoolsChrome, Stat, Status } from '../components/SchoolsBits';
import { php } from '../lib/format';
import {
  SCHOOLS_API, SCHOOLS_API_VERSION, num, pct, rooms, schoolPath,
  type Proposed2027File,
} from '../lib/schools';
import { useSchoolsApi } from '../lib/use-schools-api';

type SortKey = 'page' | 'classrooms' | 'shortage' | 'sbp2026';
type OverlapFilter = 'all' | 'clean' | 'sbp2026' | 'dpwh2027';

export default function SchoolsProposed2027() {
  const api = useSchoolsApi<Proposed2027File>(`${SCHOOLS_API}/proposed-2027?v=${SCHOOLS_API_VERSION}`);
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('all');
  const [overlap, setOverlap] = useState<OverlapFilter>('all');
  const [sort, setSort] = useState<SortKey>('page');

  const d = api.data;
  const s = d?.summary;

  const filtered = useMemo(() => {
    if (!d) return [];
    const q = query.trim().toLowerCase();
    const list = d.rows.filter((r) => {
      if (region !== 'all' && r.region !== region) return false;
      if (overlap === 'clean' && (r.sbp2026_classrooms > 0 || (r.y27_dpwh_house_php ?? 0) > 0)) return false;
      if (overlap === 'sbp2026' && r.sbp2026_classrooms === 0) return false;
      if (overlap === 'dpwh2027' && !(r.y27_dpwh_house_php && r.y27_dpwh_house_php > 0)) return false;
      if (!q) return true;
      return (
        r.school_id.toLowerCase().includes(q) ||
        (r.school_name ?? '').toLowerCase().includes(q) ||
        r.project_name.toLowerCase().includes(q) ||
        r.province.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sort === 'classrooms') return b.classrooms - a.classrooms || a.page - b.page;
      if (sort === 'shortage') return (b.shortage ?? 0) - (a.shortage ?? 0) || b.classrooms - a.classrooms;
      if (sort === 'sbp2026') return b.sbp2026_classrooms - a.sbp2026_classrooms || b.classrooms - a.classrooms;
      return a.page - b.page || a.project_id.localeCompare(b.project_id);
    });
  }, [d, query, region, overlap, sort]);

  return (
    <SchoolsChrome wide>
      <header className="sch-head">
        <div>
          <p className="nep-eyebrow">FY 2027 Proposed School Building Program · LGU Modality</p>
          <h1 className="sch-h1">2027 Proposed Classroom List</h1>
          <p className="sch-lead">
            Analysis of the 2027 proposed LGU-implemented School Building Program list (ED Karol &amp; Sen. Bam)
            cross-checked against DepEd SY 2023–2024 classroom shortages, FY 2026 SBP allocations, and FY 2027 DPWH
            lines.
          </p>
        </div>
      </header>

      <Status loading={api.loading} error={api.error} />

      {s && d && (
        <>
          <section className="sch-stats" aria-label="2027 Proposal Summary">
            <Stat
              label="Proposed classrooms"
              value={num(s.classrooms)}
              note={`${num(s.projects)} schools · ${php(s.amount_php)} (₱3.50M/classroom)`}
            />
            <Stat
              label="Schools with recorded shortage"
              value={`${num(s.schools_with_shortage)} / ${num(s.schools)}`}
              note={`${pct(s.schools_with_shortage, s.schools)} of listed schools · ${rooms(s.shortage_at_schools)} total short`}
            />
            <Stat
              label="Fills remaining 2026 gap"
              value={num(s.gap_filled)}
              note={`${pct(s.gap_filled, s.classrooms)} of proposed classrooms (${num(s.excess_after_2027)} beyond 2023+2026 gap)`}
            />
            <Stat
              label="Overlap with existing lists"
              value={`${num(s.sbp2026_overlap_schools)} in 2026 SBP`}
              note={`${num(s.sbp2026_classrooms_at_schools)} 2026 classrooms · ${num(s.dpwh2027_overlap_schools)} in FY 2027 DPWH`}
            />
          </section>

          <section className="sch-card">
            <h2 className="sch-h2">Regional distribution</h2>
            <p className="sch-note">
              All {num(s.projects)} projects are costed at ₱3.50M per classroom across {d.regions.length} regions.
              &ldquo;Gap filled&rdquo; counts classrooms up to each school&rsquo;s remaining unfunded shortage after FY
              2026 SBP allocations.
            </p>
            <Columns
              data={d.regions.map((r) => ({
                key: r.region,
                label: r.region_key ?? r.region,
                sub: php(r.amount_php),
                value: r.classrooms,
              }))}
              color="#2563eb"
              format={(v) => num(v)}
              title="Proposed 2027 classrooms by region"
            />
            <div className="sch-table-wrap">
              <table className="sch-table">
                <thead>
                  <tr>
                    <th>Region</th>
                    <th className="num">Schools</th>
                    <th className="num">Proposed CL</th>
                    <th className="num">Amount</th>
                    <th className="num">SY 23–24 Shortage</th>
                    <th className="num">2026 SBP CL</th>
                    <th className="num">Gap Filled</th>
                  </tr>
                </thead>
                <tbody>
                  {d.regions.map((r) => (
                    <tr key={r.region}>
                      <td>{r.region}</td>
                      <td className="num">{num(r.projects)}</td>
                      <td className="num">{num(r.classrooms)}</td>
                      <td className="num">{php(r.amount_php)}</td>
                      <td className="num">{num(r.shortage)}</td>
                      <td className="num">{num(r.sbp2026_classrooms)}</td>
                      <td className="num">{num(r.gap_filled)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sch-card">
            <h2 className="sch-h2">All proposed projects ({num(filtered.length)} shown)</h2>
            <div className="sch-filters">
              <input
                type="search"
                className="sch-input"
                placeholder="Search School ID, school, province, district…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search proposed projects"
              />
              <select
                className="sch-select"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                aria-label="Filter by region"
              >
                <option value="all">All regions ({d.regions.length})</option>
                {d.regions.map((r) => (
                  <option key={r.region} value={r.region}>
                    {r.region} ({r.projects})
                  </option>
                ))}
              </select>
              <select
                className="sch-select"
                value={overlap}
                onChange={(e) => setOverlap(e.target.value as OverlapFilter)}
                aria-label="Filter by overlap"
              >
                <option value="all">All schools ({s.projects})</option>
                <option value="clean">No 2026 SBP / 2027 DPWH overlap</option>
                <option value="sbp2026">Also in FY 2026 SBP ({s.sbp2026_overlap_schools})</option>
                <option value="dpwh2027">Also in FY 2027 DPWH ({s.dpwh2027_overlap_schools})</option>
              </select>
              <select
                className="sch-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                aria-label="Sort projects"
              >
                <option value="page">Sort: PDF order</option>
                <option value="classrooms">Sort: Proposed classrooms</option>
                <option value="shortage">Sort: SY 23–24 shortage</option>
                <option value="sbp2026">Sort: 2026 SBP classrooms</option>
              </select>
            </div>

            <div className="sch-table-wrap">
              <table className="sch-table">
                <thead>
                  <tr>
                    <th>School ID</th>
                    <th>Project &amp; Location</th>
                    <th className="num">Proposed CL</th>
                    <th className="num">Amount</th>
                    <th className="num">SY 23–24 Short</th>
                    <th className="num">2026 SBP CL</th>
                    <th className="num">2027 DPWH</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.project_id}>
                      <td>
                        <Link to={schoolPath(r.school_id)}>{r.school_id}</Link>
                      </td>
                      <td>
                        <div>
                          <Link to={schoolPath(r.school_id)}>
                            <strong>{r.school_name ?? r.project_name}</strong>
                          </Link>
                        </div>
                        <div className="sch-sub">{r.project_name}</div>
                        <div className="sch-sub">
                          {r.district} · {r.region} (p. {r.page})
                        </div>
                      </td>
                      <td className="num">{num(r.classrooms)}</td>
                      <td className="num">{php(r.amount_php)}</td>
                      <td className="num">{r.shortage == null ? '—' : num(r.shortage)}</td>
                      <td className="num">{r.sbp2026_classrooms > 0 ? num(r.sbp2026_classrooms) : '—'}</td>
                      <td className="num">
                        {r.y27_dpwh_house_php && r.y27_dpwh_house_php > 0 ? php(r.y27_dpwh_house_php) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </SchoolsChrome>
  );
}
