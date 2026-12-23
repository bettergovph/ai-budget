/**
 * The bicameral conference encoder's live amounts (`/bicam/2027`): editors set each line's and each project's bicameral
 * amount, every edit is an entry in an append-only log (D1 `bicam_log`, scripts/bicam/bicam-schema.sql), and an item's
 * amount is its newest entry's. The lines themselves (NEP, House bill, Senate) are static files on R2 (`bicam/2027/`,
 * scripts/bicam/build_bicam.py). Internal to the site, like /api/hgab/2027/reviews: not part of /api/v1.
 *
 *   GET  /api/bicam/2027/state                every item with a bicameral amount (its newest entry), the settings, the
 *                                             newest entry's seq, and the latest entries
 *   GET  /api/bicam/2027/log?since=<seq>      entries after `since`, oldest first (the pages poll this to stay live)
 *   GET  /api/bicam/2027/log?before=<seq>     entries before `before`, newest first; `item=`, `dept=` narrow it
 *   GET  /api/bicam/2027/me                   whether the signed-in member is an editor (or an admin), and their name
 *   POST /api/bicam/2027/edit                 { item, dept, label, nep, house, senate, value, note, prev }: one entry.
 *                                             `value` null puts the item back to the starting version's amount. 409
 *                                             when the item has a newer entry than `prev` (someone else edited it).
 *   POST /api/bicam/2027/undo                 { seq }: puts that entry's item back to what it was before it (409 unless
 *                                             it is still the item's newest entry)
 *   POST /api/bicam/2027/bulk                 { dept, mode: "carry" | "uncarry", entries: [{ item, label, nep, house,
 *                                             senate, value, prev }] }: carry pending lines over at their starting amounts
 *                                             (approved 2), or take a carry-over back (up to 500 a request); each entry is
 *                                             written only if its item's newest entry is still `prev`
 *                                             (settings also take `delayed:<dept>` "on" | null: decided, posting delayed;
 *                                             any encoder)
 *   POST /api/bicam/2027/settings             { key: "base" | "base:<dept>", value: "house" | "senate" | null, prev }:
 *                                             the version amounts start from; admins only
 *
 * Two audiences (Jason, 2026-12-11: "a public view and editor view"):
 *   - the public page (/bicam/2027, "Live Bicam" in the menu) reads without signing in: entries without the encoder's
 *     name or note, cached at the edge for a few seconds so many readers polling don't each reach D1;
 *   - the editor (/bicam/2027/editor) sends the project reviewer's Clerk session token; a member whose verified email is
 *     in `bicam_editors` reads everything (names, notes; never cached) and writes.
 * Emails and member ids are never returned. Locally, BICAM_DEV_EDITOR in .dev.vars (a name) makes a request with
 * `Authorization: Bearer dev` an admin with that name, for trying the editor without Clerk; never set it on the Worker.
 *
 * **Since 2026-12-23 the bicam is final** (BICAM_FINAL, src/lib/bicam.ts): its amounts are static data, like the House
 * bill's and the Senate's (scripts/bicam/final-2027.json, frozen from this log). The log stays readable, as the history
 * of how the amounts were encoded; writes answer 410. A correction now goes into final-2027.json and the static files.
 */
import { fail, login, memberFor, message, missingTable, reply, type ReviewEnv } from "./hgab-reviews";
import { BICAM_FINAL } from "../lib/bicam";

export type BicamEnv = ReviewEnv & { BICAM_DEV_EDITOR?: string };

export const BICAM_API = "/api/bicam";
const YEARS = new Set([2027]);
const MAX_BODY = 16 * 1024;
const MAX_AMOUNT = 10_000_000_000_000; // ₱10 trillion
const ITEM_RE = /^[A-Za-z0-9:._-]{1,160}$/;
const DEPT_RE = /^[a-z0-9-]{1,100}$/;
const ENTRY_COLS = "seq, item, dept, label, value, approved, text, prev, prev_approved, prev_text, nep, house, senate, note, name, at, undoes";
/**
 * What the public sees (Jason, 2026-12-12: "a checkbox to approve it"): approved amounts, and the entries that
 * withdraw an approval (so a page showing the amount turns it back to pending). Encoders' drafts stay in the editor.
 */
// The starting version is public too: the public's totals count a pending line at its starting amount (Jason,
// 2026-12-12: "the bicam totals ... should sum all and not just the changes").
// `approved`: 0 a draft, 1 decided by the conference, 2 carried over unchanged from the starting version (an agency or
// heading the conference doesn't debate; Jason, 2026-12-13: "mass approve them ... not as 'decided' but rather as
// carried over from the previous version").
const PUBLIC_ENTRY = "(approved > 0 OR prev_approved > 0 OR item LIKE 'set:%')";

interface Editor { memberId: string; name: string; admin: boolean }

const bearer = (request: Request) => /^Bearer\s+(\S+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1] ?? null;
const devEditor = (request: Request, env: BicamEnv): Editor | null =>
  env.BICAM_DEV_EDITOR && bearer(request) === "dev" ? { memberId: "dev", name: env.BICAM_DEV_EDITOR, admin: true } : null;

/**
 * Whether a reading request comes from an editor, without touching their last-seen times (the editor polls): the
 * session token, its sign-in account, and the account's email in bicam_editors. Anything less reads as the public.
 */
async function readsAsEditor(request: Request, env: BicamEnv, url: URL): Promise<boolean> {
  if (!bearer(request)) return false;
  if (devEditor(request, env)) return true;
  if (!env.CLERK_SECRET_KEY) return false;
  const who = await login(request, env, url);
  if (who instanceof Response) return false;
  const row = await env.DB.prepare(
    `SELECT 1 AS ok FROM review_member_logins l JOIN review_members m ON m.member_id = l.member_id
     JOIN bicam_editors e ON e.email = m.email AND e.removed_at IS NULL
     WHERE l.issuer = ?1 AND l.subject = ?2`,
  ).bind(who.issuer, who.subject).first<{ ok: number }>();
  return !!row;
}

/** What the public sees of an entry: not who made it, nor their note, nor an amount nobody approved (an entry that
 *  withdraws an approval reads as pending). */
function forPublic<T extends Record<string, unknown>>(rows: T[]): T[] {
  return rows.map((r) => {
    const { name: _n, note: _t, ...rest } = r;
    void _n; void _t;
    const out: Record<string, unknown> = rest;
    if (!(Number(out.approved) > 0) && "value" in out) out.value = null;
    if (!(Number(out.prev_approved) > 0) && "prev" in out) out.prev = null;
    return out as T;
  });
}

/** The editor behind a writing request, or the response to send instead. */
async function editor(request: Request, env: BicamEnv, url: URL): Promise<Editor | Response> {
  const dev = devEditor(request, env);
  if (dev) return dev;
  if (!env.CLERK_SECRET_KEY) return fail(503, "sign_in_off", "Sign-in isn’t set up on this server.");
  const who = await login(request, env, url);
  if (who instanceof Response) return who;
  const memberId = await memberFor(env, who, new Date().toISOString());
  if (memberId instanceof Response) return memberId;
  const row = await env.DB.prepare(
    `SELECT e.name, e.role FROM bicam_editors e JOIN review_members m ON m.email = e.email
     WHERE m.member_id = ?1 AND e.removed_at IS NULL`,
  ).bind(memberId).first<{ name: string; role: string }>();
  if (!row) return fail(403, "not_editor", "You’re signed in, but not as one of the encoders. Ask the team to add you.");
  return { memberId, name: row.name, admin: row.role === "admin" };
}

const int = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) ? v : null);
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function readJson(request: Request): Promise<Record<string, unknown> | Response> {
  const len = Number(request.headers.get("Content-Length") ?? 0);
  if (len > MAX_BODY) return fail(413, "too_large", "That edit is too large.");
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : fail(400, "bad_body", "Send a JSON object.");
  } catch {
    return fail(400, "bad_body", "Send a JSON object.");
  }
}

async function current(env: BicamEnv, fy: number, item: string) {
  return env.DB.prepare(`SELECT ${ENTRY_COLS} FROM bicam_log WHERE fy = ?1 AND item = ?2 ORDER BY seq DESC LIMIT 1`)
    .bind(fy, item).first<Record<string, unknown>>();
}

/** Appends one entry if the item's newest entry is still `prev` (0: none). Returns the entry, or a 409. */
async function append(env: BicamEnv, fy: number, ed: Editor, e: {
  item: string; dept: string | null; label: string; value: number | null; approved: 0 | 1 | 2; text: string | null;
  nep: number | null; house: number | null; senate: number | null; note: string; prev: number; undoes: number | null;
}): Promise<Response> {
  const at = new Date().toISOString();
  const row = await env.DB.prepare(
    `INSERT INTO bicam_log (fy, item, dept, label, value, text, prev, prev_text, nep, house, senate, note, member_id, name, at, undoes,
                            approved, prev_approved)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6,
            (SELECT value FROM bicam_log WHERE fy = ?1 AND item = ?2 ORDER BY seq DESC LIMIT 1),
            (SELECT text FROM bicam_log WHERE fy = ?1 AND item = ?2 ORDER BY seq DESC LIMIT 1),
            ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?16,
            COALESCE((SELECT approved FROM bicam_log WHERE fy = ?1 AND item = ?2 ORDER BY seq DESC LIMIT 1), 0)
     WHERE COALESCE((SELECT MAX(seq) FROM bicam_log WHERE fy = ?1 AND item = ?2), 0) = ?15
     RETURNING ${ENTRY_COLS}`,
  ).bind(fy, e.item, e.dept, e.label, e.value, e.text, e.nep, e.house, e.senate, e.note, ed.memberId, ed.name, at, e.undoes, e.prev, e.approved)
    .first<Record<string, unknown>>();
  if (row) return reply({ entry: row }, 201);
  return fail(409, "changed", "Someone else changed this since you opened it. Their amount is shown now; edit it again if you still mean to.", {
    current: await current(env, fy, e.item),
  });
}

async function edit(request: Request, env: BicamEnv, fy: number, ed: Editor): Promise<Response> {
  const b = await readJson(request);
  if (b instanceof Response) return b;
  const item = str(b.item, 200);
  if (!ITEM_RE.test(item) || item.startsWith("set:")) return fail(400, "bad_item", "Unknown line or project.");
  const dept = str(b.dept, 120);
  if (!DEPT_RE.test(dept)) return fail(400, "bad_dept", "Unknown department.");
  const value = b.value === null ? null : int(b.value);
  if (b.value !== null && (value === null || Math.abs(value) > MAX_AMOUNT)) return fail(400, "bad_value", "The amount must be a whole number of pesos.");
  const prev = int(b.prev);
  if (prev === null || prev < 0) return fail(400, "bad_prev", "Missing the entry this edit follows.");
  // Approval is of an amount: an approved entry names it. A new amount is a draft until someone approves it.
  const approved = b.carried === true ? 2 : b.approved === true ? 1 : 0;
  if (approved && value === null) return fail(400, "bad_value", "Approve an amount.");
  const cur = await current(env, fy, item);
  if (cur && cur.seq === prev && cur.value === value && Number(cur.approved ?? 0) === approved) return reply({ entry: cur, unchanged: true });
  return append(env, fy, ed, {
    item, dept, label: str(b.label, 300), value, approved, text: null,
    nep: int(b.nep), house: int(b.house), senate: int(b.senate), note: str(b.note, 1000), prev, undoes: null,
  });
}

async function undo(request: Request, env: BicamEnv, fy: number, ed: Editor): Promise<Response> {
  const b = await readJson(request);
  if (b instanceof Response) return b;
  const seq = int(b.seq);
  if (seq === null) return fail(400, "bad_seq", "Which entry?");
  const e = await env.DB.prepare(`SELECT ${ENTRY_COLS} FROM bicam_log WHERE fy = ?1 AND seq = ?2`).bind(fy, seq).first<Record<string, unknown>>();
  if (!e) return fail(404, "not_found", "No such entry.");
  const item = String(e.item);
  if (item.startsWith("set:base") && !ed.admin) return fail(403, "admin_only", "Only an admin changes the starting version.");
  return append(env, fy, ed, {
    item, dept: (e.dept as string | null) ?? null, label: String(e.label ?? ""),
    value: (e.prev as number | null) ?? null,
    approved: e.prev != null && (Number(e.prev_approved) === 1 || Number(e.prev_approved) === 2) ? (Number(e.prev_approved) as 1 | 2) : 0,
    text: (e.prev_text as string | null) ?? null,
    nep: (e.nep as number | null) ?? null, house: (e.house as number | null) ?? null, senate: (e.senate as number | null) ?? null,
    note: str(b.note, 1000) || `Undo of entry #${seq}`, prev: seq, undoes: seq,
  });
}

const MAX_BULK_BODY = 512 * 1024;
const MAX_BULK = 500;

/**
 * Carries a group's pending lines over at their starting amounts (approved 2), or takes a carry-over back (value and
 * approval cleared). One entry per line, each written only if its line's newest entry is still the one the page saw.
 */
async function bulk(request: Request, env: BicamEnv, fy: number, ed: Editor): Promise<Response> {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BULK_BODY) return fail(413, "too_large", "Send at most 500 lines at a time.");
  let b: Record<string, unknown>;
  try { b = await request.json(); } catch { return fail(400, "bad_body", "Send a JSON object."); }
  const dept = str(b.dept, 120);
  if (!DEPT_RE.test(dept)) return fail(400, "bad_dept", "Unknown department.");
  const mode = b.mode === "uncarry" ? "uncarry" : b.mode === "carry" ? "carry" : null;
  if (!mode) return fail(400, "bad_mode", "Carry over, or take a carry-over back.");
  const list = Array.isArray(b.entries) ? b.entries : null;
  if (!list || !list.length || list.length > MAX_BULK) return fail(400, "bad_entries", `Send 1 to ${MAX_BULK} lines.`);
  const note = str(b.note, 1000) || (mode === "carry" ? "Carried over from the starting version" : "Carry-over taken back");
  const at = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];
  const items: string[] = [];
  for (const raw of list) {
    const e = (raw ?? {}) as Record<string, unknown>;
    const item = str(e.item, 200);
    const prev = int(e.prev);
    const value = mode === "carry" ? int(e.value) : null;
    if (!ITEM_RE.test(item) || item.startsWith("set:") || prev === null || prev < 0) return fail(400, "bad_entry", "A line in the list is malformed.");
    if (mode === "carry" && (value === null || Math.abs(value) > MAX_AMOUNT)) return fail(400, "bad_value", "A carried-over line needs its amount.");
    items.push(item);
    stmts.push(env.DB.prepare(
      `INSERT INTO bicam_log (fy, item, dept, label, value, text, prev, prev_text, nep, house, senate, note, member_id, name, at, undoes,
                              approved, prev_approved)
       SELECT ?1, ?2, ?3, ?4, ?5, NULL,
              (SELECT value FROM bicam_log WHERE fy = ?1 AND item = ?2 ORDER BY seq DESC LIMIT 1), NULL,
              ?6, ?7, ?8, ?9, ?10, ?11, ?12, NULL, ?13,
              COALESCE((SELECT approved FROM bicam_log WHERE fy = ?1 AND item = ?2 ORDER BY seq DESC LIMIT 1), 0)
       WHERE COALESCE((SELECT MAX(seq) FROM bicam_log WHERE fy = ?1 AND item = ?2), 0) = ?14
       RETURNING ${ENTRY_COLS}`,
    ).bind(fy, item, dept, str(e.label, 300), value, int(e.nep), int(e.house), int(e.senate), note, ed.memberId, ed.name, at,
      mode === "carry" ? 2 : 0, prev));
  }
  const entries: Record<string, unknown>[] = [];
  for (let i = 0; i < stmts.length; i += 100) {
    const res = await env.DB.batch(stmts.slice(i, i + 100));
    for (const r of res) if (r.results?.[0]) entries.push(r.results[0] as Record<string, unknown>);
  }
  const written = new Set(entries.map((e) => String(e.item)));
  return reply({ entries, written: entries.length, skipped: items.filter((i) => !written.has(i)) }, 201);
}

/**
 * Settings: `base` / `base:<dept>`, the version amounts start from (admins); `delayed:<dept>`, a department the
 * conference decided but whose posting is delayed while the encoders reconcile it (any encoder; Jason, 2026-12-13: "a
 * toggle from the editor that says that the budget has been decided but delayed on our end due to some reconciliation
 * difficulties"). Both are entries of the log, so the public sees them and every change is kept.
 */
async function settings(request: Request, env: BicamEnv, fy: number, ed: Editor): Promise<Response> {
  const b = await readJson(request);
  if (b instanceof Response) return b;
  const key = str(b.key, 120);
  const prev = int(b.prev);
  if (prev === null || prev < 0) return fail(400, "bad_prev", "Missing the entry this follows.");
  const delayed = /^delayed:([a-z0-9-]{1,100})$/.exec(key);
  if (delayed) {
    const value = b.value === null ? null : str(b.value, 10);
    if (value !== null && value !== "on") return fail(400, "bad_value", "Turn it on, or off.");
    return append(env, fy, ed, {
      item: `set:${key}`, dept: delayed[1], label: `Decided, posting delayed: ${delayed[1]}`,
      value: null, approved: 0, text: value, nep: null, house: null, senate: null, note: str(b.note, 1000), prev, undoes: null,
    });
  }
  if (!ed.admin) return fail(403, "admin_only", "Only an admin changes the starting version.");
  const m = /^base(?::([a-z0-9-]{1,100}))?$/.exec(key);
  if (!m) return fail(400, "bad_key", "Unknown setting.");
  const value = b.value === null ? null : str(b.value, 10);
  if (value !== null && value !== "house" && value !== "senate") return fail(400, "bad_value", "Start from the House bill or the Senate’s version.");
  if (value === null && !m[1]) return fail(400, "bad_value", "The whole bill needs a starting version.");
  return append(env, fy, ed, {
    item: `set:${key}`, dept: m[1] ?? null, label: m[1] ? `Starting version for ${m[1]}` : "Starting version",
    value: null, approved: 0, text: value, nep: null, house: null, senate: null, note: str(b.note, 1000), prev, undoes: null,
  });
}

async function state(env: BicamEnv, fy: number, full: boolean): Promise<Response> {
  const [items, top, recent] = await env.DB.batch([
    env.DB.prepare(
      `SELECT l.seq, l.item, l.dept, l.value, l.approved, l.text, l.nep, l.house, l.senate, l.name, l.at, l.note FROM bicam_log l
       JOIN (SELECT item, MAX(seq) AS seq FROM bicam_log WHERE fy = ?1 GROUP BY item) m ON m.seq = l.seq
       ${full ? "" : "WHERE l.approved > 0 OR l.item LIKE 'set:%'"}`,
    ).bind(fy),
    env.DB.prepare("SELECT COALESCE(MAX(seq), 0) AS seq, COUNT(*) AS n FROM bicam_log WHERE fy = ?1").bind(fy),
    env.DB.prepare(`SELECT ${ENTRY_COLS} FROM bicam_log WHERE fy = ?1 ${full ? "" : `AND ${PUBLIC_ENTRY}`} ORDER BY seq DESC LIMIT 50`).bind(fy),
  ]);
  const t = (top.results?.[0] ?? { seq: 0, n: 0 }) as { seq: number; n: number };
  const its = (items.results ?? []) as Record<string, unknown>[];
  const rec = (recent.results ?? []) as Record<string, unknown>[];
  return reply({ fy, seq: t.seq, entries: t.n, items: full ? its : forPublic(its), recent: full ? rec : forPublic(rec) });
}

async function log(env: BicamEnv, fy: number, url: URL, full: boolean): Promise<Response> {
  const out = (rows: unknown[] | undefined) => (full ? rows ?? [] : forPublic((rows ?? []) as Record<string, unknown>[]));
  const q = url.searchParams;
  const limit = Math.min(Math.max(Number(q.get("limit")) || 200, 1), 1000);
  const where = ["fy = ?1"];
  if (!full) where.push(PUBLIC_ENTRY);
  const args: unknown[] = [fy];
  const item = q.get("item");
  if (item) { if (!ITEM_RE.test(item)) return fail(400, "bad_item", "Unknown item."); where.push(`item = ?${args.push(item)}`); }
  const dept = q.get("dept");
  if (dept) { if (!DEPT_RE.test(dept)) return fail(400, "bad_dept", "Unknown department."); where.push(`dept = ?${args.push(dept)}`); }
  const since = q.get("since");
  if (since != null) {
    where.push(`seq > ?${args.push(Number(since) || 0)}`);
    const { results } = await env.DB.prepare(`SELECT ${ENTRY_COLS} FROM bicam_log WHERE ${where.join(" AND ")} ORDER BY seq ASC LIMIT ${limit}`).bind(...args).all();
    return reply({ entries: out(results), more: (results?.length ?? 0) === limit });
  }
  const before = q.get("before");
  if (before != null) where.push(`seq < ?${args.push(Number(before) || 0)}`);
  const { results } = await env.DB.prepare(`SELECT ${ENTRY_COLS} FROM bicam_log WHERE ${where.join(" AND ")} ORDER BY seq DESC LIMIT ${limit}`).bind(...args).all();
  return reply({ entries: out(results), more: (results?.length ?? 0) === limit });
}

/** A public read, from the edge cache when another reader asked the same in the last few seconds. */
async function publicRead(url: URL, ctx: ExecutionContext | undefined, make: () => Promise<Response>): Promise<Response> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(url.toString(), { method: "GET" });
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) return hit;
  const res = await make();
  if (!res.ok) return res;
  const fresh = new Response(res.body, res);
  fresh.headers.set("Cache-Control", `public, max-age=${PUBLIC_TTL}`);
  if (cache) {
    const put = cache.put(key, fresh.clone());
    if (ctx) ctx.waitUntil(put); else await put;
  }
  return fresh;
}
const PUBLIC_TTL = 5;

export async function handleBicam(request: Request, env: BicamEnv, url: URL, ctx?: ExecutionContext): Promise<Response> {
  const m = /^\/api\/bicam\/(\d{4})\/([a-z]+)$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m || !YEARS.has(Number(m[1]))) return fail(404, "not_found", "No such bicam route.");
  const fy = Number(m[1]);
  const route = m[2];
  const method = request.method;
  try {
    if ((route === "state" || route === "log") && method === "GET") {
      const read = (full: boolean) => (route === "state" ? state(env, fy, full) : log(env, fy, url, full));
      if (await readsAsEditor(request, env, url)) return await read(true);
      return await publicRead(url, ctx, () => read(false));
    }
    if (route === "me" && method === "GET") {
      const ed = await editor(request, env, url);
      if (ed instanceof Response) return ed.status === 403 ? reply({ editor: false, admin: false, name: null }) : ed;
      return reply({ editor: true, admin: ed.admin, name: ed.name });
    }
    if (method !== "POST" || !["edit", "undo", "settings", "bulk"].includes(route)) return fail(404, "not_found", "No such bicam route.");
    if (BICAM_FINAL) {
      return fail(410, "bicam_final", "The bicam is final: its amounts are the committee report's, fixed in the static data like the House bill's and the Senate's. The log is kept as history; it takes no more entries.");
    }
    const ed = await editor(request, env, url);
    if (ed instanceof Response) return ed;
    if (route === "edit") return await edit(request, env, fy, ed);
    if (route === "undo") return await undo(request, env, fy, ed);
    if (route === "bulk") return await bulk(request, env, fy, ed);
    return await settings(request, env, fy, ed);
  } catch (e) {
    if (missingTable(e)) return fail(503, "bicam_closed", "The encoder isn’t set up on this database yet.");
    return fail(500, "failed", message(e));
  }
}
