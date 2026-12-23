/**
 * Public API for Live Bicam (`/api/v1/bicam/2027`): the FY2027 budget in the bicameral conference, line by line, with
 * the NEP, the House bill, the Senate's version and the bicameral amount as it stands. Jason, 2026-12-12: "add an api
 * endpoint".
 *
 *   GET /api/v1/bicam/2027                       totals, the ceiling, how much is decided, every department
 *   GET /api/v1/bicam/2027/departments/{id}      one department's lines and projects (filters, paging)
 *   GET /api/v1/bicam/2027/changes               the conference's decisions as encoded, newest first
 *
 * The same rules as the public page (src/components/BicamApp.tsx, mode "public"; src/lib/bicam.ts):
 *   - a line's `bicam` is its approved amount (`status` decided, or carried_over where the conference didn't debate it
 *     and it was approved unchanged), else its starting amount, pending (the House bill's unless an admin starts the bill or the department from the Senate's);
 *   - a total is the whole amount as it stands: decided lines at their decisions, the rest at their starting amounts;
 *   - only approved amounts are public: encoders' drafts, names and notes never are.
 * Static amounts come from R2 (`bicam/2027/overview.json`, `d/<dept>.json`, scripts/bicam/build_bicam.py); decisions
 * came from D1 (`bicam_log`, src/worker/bicam.ts) while the conference sat.
 *
 * **Since 2026-12-23 the bicam is final** (BICAM_FINAL): every amount is the committee report's, in the static data like
 * the House bill's and the Senate's (`b`, `bicam`; scripts/bicam/add_final.py); status is decided where it differs from
 * the House bill's, carried_over where it's the same, never pending. Only /changes still reads the log: the history of
 * how the amounts were encoded.
 */
import { ApiError } from "./public-api";
import {
  BICAM_FINAL, CLASS_LABEL, DELAYED_TEXT, MOVE_LABEL, STATUS_LABEL, UNPROGRAMMED, bicamMove, applyEntries, delayedOf, approvalCounts, baseFor, deptTotal, finalAt,
  isProject, itemDecided, publicValue, staticValues, walkItems,
  type BDept, type BItem, type BOverview, type BValue, type Values,
} from "../lib/bicam";

type BicamApiEnv = Env & { DATA_BUCKET?: R2Bucket };

const FY = 2027;
const SITE = "https://budget.bettergov.ph";
const ASSETS = "https://budget-assets.bettergov.ph";
const DEPT_ID_RE = /^[a-z0-9-]{1,100}$/;

// Since 2026-12-15 the conference is done; since 2026-12-23 its committee report is out, every amount follows it, and
// both chambers have ratified it (it read "still in session", then "report not out yet", before).
export const BICAM_NOTICE =
  "The bicam is final: every bicam amount is the bicameral conference committee report's (the General Appropriations " +
  "Act as enrolled, set 2026-12-23), fixed like the House bill's and the Senate's. Status is changed where the report's " +
  "amount differs from the House bill's, unchanged where it's the same. Lines and projects with only_in 'gaa' are in the report but in neither the House bill nor the Senate's version as " +
  "BetterGov reads them. Both chambers ratified the report on 2026-12-23; the President signs it into law and may veto items. Amounts are " +
  "integer pesos; the NEP, the House bill, the Senate's version and the bicam are versions of one budget: compare them, " +
  "never add them.";

const RULES = BICAM_FINAL ? [
  "Amounts are integer pesos.",
  "bicam: the amount in the bicameral conference committee report (the GAA as enrolled); status changed where it differs from the House bill's amount, unchanged where it's the same.",
  "A total adds up its lines and projects; every department equals the report's General Summary.",
  "/changes is the history of how BetterGov's encoders entered the amounts (the edit log); the amounts no longer change.",
  "Congress can't appropriate more than the NEP's programmed total: ceiling compares the bicam's programmed total with it.",
  "The NEP, the House bill, the Senate and the bicam are versions of one budget: compare them, never add them.",
] : [
  "Amounts are integer pesos.",
  "bicam: the conference's decision once approved (status decided), the starting amount approved unchanged where the conference didn't debate the line (status carried_over), else the starting amount pending (status pending).",
  "A total is the whole amount as it stands: decided lines at their decisions, the rest at their starting amounts.",
  "Only approved decisions are public; encoders' drafts are not.",
  "Congress can't appropriate more than the NEP's programmed total: ceiling compares the bicam's programmed total with it.",
  "The NEP, the House bill, the Senate and the bicam are versions of one budget: compare them, never add them.",
];

// ---------------------------------------------------------------------------
// Static amounts (R2) and decisions (D1)
// ---------------------------------------------------------------------------

async function staticJson<T>(env: BicamApiEnv, key: string): Promise<T> {
  const obj = env.DATA_BUCKET ? await env.DATA_BUCKET.get(key) : null;
  if (obj) return obj.json<T>();
  // No binding (or a local bucket without the files): the public copy.
  const r = await fetch(`${ASSETS}/${key}`);
  if (r.status === 404) throw new ApiError(404, "not_found", `No such file: ${key}`);
  if (!r.ok) throw new ApiError(503, "bicam_data_unavailable", "The bicam's amounts couldn't be read just now.");
  return r.json<T>();
}

let overviewMemo: { at: number; data: BOverview } | null = null;
async function overviewJson(env: BicamApiEnv): Promise<BOverview> {
  if (overviewMemo && Date.now() - overviewMemo.at < 5 * 60_000) return overviewMemo.data;
  const data = await staticJson<BOverview>(env, `bicam/${FY}/overview.json`);
  overviewMemo = { at: Date.now(), data };
  return data;
}

/** Every item's newest public entry: approved amounts and the starting-version settings. Since the bicam is final, none:
 *  the amounts are the static data's (department rows count themselves; a department's items, staticValues). */
async function decisions(env: BicamApiEnv): Promise<{ values: Values; last: string | null; seq: number }> {
  if (BICAM_FINAL) {
    const o = await overviewJson(env);
    return { values: new Map(), last: finalAt(o), seq: o.final?.log.seq ?? 0 };
  }
  try {
    const [items, top] = await env.DB.batch([
      env.DB.prepare(
        `SELECT l.seq, l.item, l.dept, l.value, l.approved, l.text, l.nep, l.house, l.senate, l.at FROM bicam_log l
         JOIN (SELECT item, MAX(seq) AS seq FROM bicam_log WHERE fy = ?1 GROUP BY item) m ON m.seq = l.seq
         WHERE l.approved > 0 OR l.item LIKE 'set:%'`,
      ).bind(FY),
      env.DB.prepare(
        `SELECT COALESCE(MAX(seq), 0) AS seq, MAX(at) AS last FROM bicam_log
         WHERE fy = ?1 AND (approved > 0 OR prev_approved > 0) AND item NOT LIKE 'set:%'`,
      ).bind(FY),
    ]);
    const t = (top.results?.[0] ?? {}) as { seq?: number; last?: string | null };
    return { values: applyEntries(new Map(), (items.results ?? []) as unknown as BValue[]), last: t.last ?? null, seq: Number(t.seq ?? 0) };
  } catch (e) {
    if (/no such (table|column)/i.test((e as Error).message ?? "")) {
      throw new ApiError(503, "bicam_closed", "Bicam isn't set up on this database yet.");
    }
    throw e;
  }
}

function meta(o: BOverview, last: string | null, values: Values) {
  const base = baseFor(values, "");
  return {
    dataset: "bicam" as const,
    fiscal_year: FY,
    currency: "PHP" as const,
    scale: "pesos" as const,
    senate_version: { key: o.senate.key, label: o.senate.label, date: o.senate.date },
    starting_version: base === "house" ? "house_bill" : "senate",
    amounts_built_at: o.built_at,
    last_decision_at: last,
    final: BICAM_FINAL,
    source: BICAM_FINAL ? o.final?.source ?? null : null,
    notice: BICAM_NOTICE,
  };
}

const pdfFolder = (doc: string) => doc.startsWith("senate-") ? "senate/2027/pdf" : doc.startsWith("gaa2027-") ? "bicam/2027/pdf" : "hgab/2027/pdf";
const pdf = (doc: string, page: number) => `${ASSETS}/${pdfFolder(doc)}/${doc}.pdf#page=${page}`;
const startingName = (b: "house" | "senate") => (b === "house" ? "house_bill" : "senate");

// ---------------------------------------------------------------------------
// GET /api/v1/bicam/2027
// ---------------------------------------------------------------------------

export async function bicamOverview(env: BicamApiEnv) {
  const [o, { values, last }] = await Promise.all([overviewJson(env), decisions(env)]);
  const depts = o.depts.map((d) => {
    const bicam = deptTotal(d, values, true);
    return {
      id: d.id,
      roman: d.roman,
      name: d.name,
      volume: o.volumes.find((v) => v.key === d.volume)?.name ?? d.volume,
      programmed: d.id !== UNPROGRAMMED,
      nep_php: d.id === UNPROGRAMMED ? o.totals.unprogrammed.nep : d.nep,
      house_php: d.house,
      senate_php: d.senate,
      bicam_php: bicam,
      bicam_minus_house_php: bicam - d.house,
      bicam_minus_senate_php: bicam - d.senate,
      // Final: what the report changed from the House bill; live: what the encoders approved as decided or carried over.
      ...(BICAM_FINAL
        ? { changed: approvalCounts(d, values).decided, unchanged: approvalCounts(d, values).carried }
        : { decided: approvalCounts(d, values).decided, carried_over: approvalCounts(d, values).carried }),
      starting_version: startingName(baseFor(values, d.id)),
      // Decided by the conference, but the encoders are still reconciling it before posting (Jason, 2026-12-13).
      posting_delayed: !!delayedOf(values, d.id),
      url: `${SITE}/bicam/${FY}/d/${d.id}`,
      api_url: `${SITE}/api/v1/bicam/${FY}/departments/${d.id}`,
    };
  });
  const counts = o.depts.reduce((acc, d) => {
    const c = approvalCounts(d, values);
    return { decided: acc.decided + c.decided, carried: acc.carried + c.carried };
  }, { decided: 0, carried: 0 });
  const prog = depts.filter((d) => d.programmed);
  const ua = depts.find((d) => !d.programmed);
  const bicamProg = prog.reduce((a, d) => a + d.bicam_php, 0);
  const room = o.cap - bicamProg;
  return {
    meta: meta(o, last, values),
    data: {
      title: BICAM_FINAL ? "FY2027 budget: the bicameral conference committee report" : "FY2027 budget in the bicameral conference, live",
      summary: BICAM_FINAL
        ? "The House and the Senate passed different versions of the FY2027 budget (House Bill 10858). Their bicameral " +
          "conference settled them into one, in its committee report (the General Appropriations Act as enrolled). Every line " +
          "and project has its NEP, House bill, Senate and bicameral amount, the last the report's."
        : "The House and the Senate passed different versions of the FY2027 budget (House Bill 10858). Their bicameral " +
          "conference settles them into one. Every line and project has its NEP, House bill and Senate amount, and its " +
          "bicameral amount as it stands: the conference's decision once encoded and approved, else its starting amount.",
      rules: RULES,
      totals: {
        programmed: {
          nep_php: o.totals.programmed.nep, house_php: o.totals.programmed.house, senate_php: o.totals.programmed.senate, bicam_php: bicamProg,
        },
        unprogrammed: {
          nep_php: o.totals.unprogrammed.nep, house_php: o.totals.unprogrammed.house, senate_php: o.totals.unprogrammed.senate, bicam_php: ua?.bicam_php ?? null,
        },
        ceiling: {
          nep_programmed_php: o.cap,
          bicam_programmed_php: bicamProg,
          under_ceiling_php: room,
          status: room > 0 ? "under" : room === 0 ? "at" : "over",
        },
      },
      ...(BICAM_FINAL
        ? { changed: { lines: counts.decided, unchanged_lines: counts.carried, set_on: o.final?.set_on ?? null } }
        : { decided: { lines: counts.decided, carried_over: counts.carried, last_decision_at: last } }),
      departments: depts,
      annexes: o.annexes.map((a) => ({
        key: a.key, title: a.title, department_id: a.dept, senate_document: a.senate_doc, house_document: a.house_doc,
        projects: a.projects, nep_php: a.nep, house_php: a.house, senate_php: a.senate, bicam_php: a.bicam ?? null,
        url: `${SITE}/bicam/${FY}/annex/${a.key}`,
      })),
      links: {
        page: `${SITE}/bicam/${FY}`,
        department: `${SITE}/api/v1/bicam/${FY}/departments/{id}`,
        changes: `${SITE}/api/v1/bicam/${FY}/changes`,
        docs: `${SITE}/docs#bicam`,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// GET /api/v1/bicam/2027/departments/{id}
// ---------------------------------------------------------------------------

export interface BicamDeptOpts {
  /** Final: changed from the House bill (true) or unchanged (false); live: approved or not. */
  changed?: boolean;
  /** Only projects with this Senate label (`senate_status`) or this bicam label (`bicam_move`). */
  senateStatus?: string;
  bicamMove?: string;
  differ?: "nep-house" | "house-senate";
  query?: string;
  limit: number;
  cursor?: string | null;
}

function offsetCursor(raw: string | null | undefined): number {
  if (!raw) return 0;
  try {
    const n = Number(JSON.parse(atob(raw)).o);
    if (Number.isSafeInteger(n) && n >= 0) return n;
  } catch { /* fall through */ }
  throw new ApiError(400, "bad_cursor", "cursor is not a cursor this API issued");
}

export async function bicamDepartment(env: BicamApiEnv, id: string, opts: BicamDeptOpts) {
  if (!DEPT_ID_RE.test(id)) throw new ApiError(400, "bad_id", "A department id is lower case with hyphens, e.g. department-of-health");
  const o = await overviewJson(env);
  const row = o.depts.find((d) => d.id === id);
  if (!row) throw new ApiError(404, "not_found", `No department ${id}; the ids are in GET /api/v1/bicam/${FY}`);
  const [dept, logState] = await Promise.all([staticJson<BDept>(env, `bicam/${FY}/d/${id}.json`), decisions(env)]);
  const { last } = logState;
  const values = BICAM_FINAL ? staticValues(dept, finalAt(o)) : logState.values;
  const base = baseFor(values, id);
  const q = opts.query?.trim().toLowerCase() ?? "";
  const annexA = o.senate.documents.find((doc) => doc.role === "annex_a")?.key ?? null;

  type Row = Record<string, unknown>;
  const rows: Row[] = [];
  let decidedHere = 0;
  let carriedHere = 0;
  for (const a of dept.agencies) {
    for (const { x, path, parent } of walkItems(a.tree)) {
      const d = itemDecided(x, values);
      const isProj = isProject(x);
      const setByProjects = !isProj && !!x.pj?.length;
      // A line its projects set is decided when all of them are; its decisions are counted on its projects.
      const approvedAll = setByProjects ? d.t > 0 && d.k + d.c === d.t : d.k + d.c > 0;
      const status = !approvedAll ? "pending" : d.k > 0 ? (BICAM_FINAL ? "changed" : "decided") : (BICAM_FINAL ? "unchanged" : "carried_over");
      const decided = status !== "pending";
      if (!setByProjects) { decidedHere += d.k; carriedHere += d.c; }
      // Final: changed from the House bill (every line is settled); live, approved.
      if (opts.changed != null && (BICAM_FINAL ? status === "changed" : decided) !== opts.changed) continue;
      if (opts.senateStatus && (!isProj || x.st !== opts.senateStatus)) continue;
      if (opts.bicamMove && (!isProj || bicamMove(x, publicValue(x, values, base)) !== opts.bicamMove)) continue;
      if (opts.differ === "nep-house" && x.n === x.h) continue;
      if (opts.differ === "house-senate" && x.h === x.s) continue;
      const headings = path.map((n) => n.l);
      if (q) {
        const text = `${headings.join(" ")} ${isProj ? `${x.t} ${x.ht ?? ""} ${x.of ?? ""} ${x.r ?? ""}` : ""}`.toLowerCase();
        if (!text.includes(q)) continue;
      }
      const e = values.get(x.id);
      rows.push(itemRow(x, {
        agency: a.name, headings, parent: parent?.id ?? null, bicam: publicValue(x, values, base), decided,
        projectsDecided: setByProjects ? (BICAM_FINAL ? d.k : d.k + d.c) : null, decidedAt: e && (e.approved === 1 || e.approved === 2) ? e.at : null, annexA,
        status,
      }));
    }
  }
  const offset = offsetCursor(opts.cursor);
  const page = rows.slice(offset, offset + opts.limit);
  const next = offset + opts.limit < rows.length ? btoa(JSON.stringify({ o: offset + opts.limit })) : null;
  const bicamTotal = deptTotal(row, values, true);
  return {
    meta: meta(o, last, values),
    data: {
      id: row.id,
      roman: row.roman,
      name: row.name,
      volume: o.volumes.find((v) => v.key === row.volume)?.name ?? row.volume,
      starting_version: startingName(base),
      nep_php: id === UNPROGRAMMED ? o.totals.unprogrammed.nep : row.nep,
      house_php: row.house,
      senate_php: row.senate,
      bicam_php: bicamTotal,
      ...(BICAM_FINAL ? { changed: decidedHere, unchanged: carriedHere } : { decided: decidedHere, carried_over: carriedHere }),
      posting_delayed: !!delayedOf(values, id),
      posting_delayed_note: delayedOf(values, id) ? DELAYED_TEXT : null,
      items: { total: rows.length, returned: page.length, offset },
      rows: page,
      url: `${SITE}/bicam/${FY}/d/${row.id}`,
    },
    next_cursor: next,
  };
}

function itemRow(x: BItem, c: {
  agency: string; headings: string[]; parent: string | null; bicam: number; decided: boolean; projectsDecided: number | null;
  decidedAt: string | null; annexA: string | null; status: string;
}) {
  const pages: Record<string, string> = {};
  if (isProject(x)) {
    if (x.np) pages.nep = pdf(x.np[0], x.np[1]);
    if (x.hp) pages.house = pdf(x.hp[0], x.hp[1]);
    if (x.sp) pages.senate = pdf(x.sp[0], x.sp[1]);
    if (x.gp) pages.bicam = pdf(x.gp[0], x.gp[1]);
    return {
      id: x.id, kind: "project", parent_id: c.parent, agency: c.agency, headings: c.headings,
      title: x.t, house_title: x.ht ?? null, region: x.r ?? null, office: x.of ?? null,
      senate_status: x.st ?? null, senate_status_label: x.st ? STATUS_LABEL[x.st] ?? x.st : null,
      // What the bicam did with it, against the House bill and the Senate (a project the Senate removed may be back).
      ...(BICAM_FINAL ? (() => { const m = bicamMove(x, c.bicam); return { bicam_move: m, bicam_move_label: m ? MOVE_LABEL[m] : null }; })() : {}),
      senate_documents_pending: x.u === 1, only_in: x.o ?? null,
      nep_php: x.n, house_php: x.h, senate_php: x.s, bicam_php: c.bicam,
      status: c.status, ...approval(c), pdf_pages: pages,
    };
  }
  if (x.q) pages.nep = pdf(x.q[0], x.q[1]);
  if (x.p) pages.house = pdf(x.p[0], x.p[1]);
  if (x.sp && c.annexA) pages.senate = pdf(c.annexA, x.sp);
  if (x.gp) pages.bicam = pdf(x.gp[0], x.gp[1]);
  return {
    id: x.id, kind: "line", parent_id: c.parent, agency: c.agency, headings: c.headings,
    expense_class: CLASS_LABEL[x.e] || null,
    only_in: x.o ?? null, set_by_projects: !!x.pj?.length, projects: x.pj?.length ?? 0,
    ...(BICAM_FINAL ? { projects_changed: c.projectsDecided } : { projects_decided: c.projectsDecided }),
    nep_php: x.n, house_php: x.h, senate_php: x.s, bicam_php: c.bicam,
    status: c.status, ...approval(c), pdf_pages: pages,
  };
}

/** Live, whether and when the encoders approved it; final, nothing (every amount is the report's). */
const approval = (c: { decided: boolean; decidedAt: string | null }) =>
  BICAM_FINAL ? {} : { approved: c.decided, approved_at: c.decidedAt };

// ---------------------------------------------------------------------------
// GET /api/v1/bicam/2027/changes
// ---------------------------------------------------------------------------

export interface BicamChangesOpts { department?: string; since?: number; limit: number; cursor?: string | null }

export async function bicamChanges(env: BicamApiEnv, opts: BicamChangesOpts) {
  if (opts.department && !DEPT_ID_RE.test(opts.department)) throw new ApiError(400, "bad_department", "Unknown department id");
  const o = await overviewJson(env);
  const before = opts.cursor ? (() => {
    try { const n = Number(JSON.parse(atob(opts.cursor)).b); if (Number.isSafeInteger(n)) return n; } catch { /* below */ }
    throw new ApiError(400, "bad_cursor", "cursor is not a cursor this API issued");
  })() : null;
  const where = ["fy = ?1", "(approved > 0 OR prev_approved > 0)", "item NOT LIKE 'set:%'"];
  const args: unknown[] = [FY];
  if (opts.department) where.push(`dept = ?${args.push(opts.department)}`);
  if (opts.since != null) where.push(`seq > ?${args.push(opts.since)}`);
  if (before != null) where.push(`seq < ?${args.push(before)}`);
  let results: Record<string, unknown>[];
  try {
    results = ((await env.DB.prepare(
      `SELECT seq, item, dept, label, value, approved, prev, prev_approved, nep, house, senate, at, undoes FROM bicam_log
       WHERE ${where.join(" AND ")} ORDER BY seq DESC LIMIT ${opts.limit + 1}`,
    ).bind(...args).all()).results ?? []) as Record<string, unknown>[];
  } catch (e) {
    if (/no such (table|column)/i.test((e as Error).message ?? "")) throw new ApiError(503, "bicam_closed", "Bicam isn't set up on this database yet.");
    throw e;
  }
  const more = results.length > opts.limit;
  const page = results.slice(0, opts.limit);
  const names = new Map(o.depts.map((d) => [d.id, d.name]));
  const { values, last } = await decisions(env);
  return {
    meta: meta(o, last, values),
    data: page.map((r) => {
      const approved = r.approved === 1 || r.approved === 2;
      return {
        seq: r.seq,
        at: r.at,
        item_id: r.item,
        department_id: r.dept,
        department: r.dept ? names.get(String(r.dept)) ?? null : null,
        what: r.label,
        change: r.approved === 1 ? "decided" : r.approved === 2 ? "carried_over" : "withdrawn",
        bicam_php: approved ? r.value : null,
        previous_decision_php: r.prev_approved === 1 || r.prev_approved === 2 ? r.prev : null,
        nep_php: r.nep, house_php: r.house, senate_php: r.senate,
        correction_of_seq: r.undoes ?? null,
        url: r.dept ? `${SITE}/bicam/${FY}/d/${r.dept}?item=${encodeURIComponent(String(r.item))}` : null,
      };
    }),
    next_cursor: more && page.length ? btoa(JSON.stringify({ b: page[page.length - 1].seq })) : null,
  };
}
