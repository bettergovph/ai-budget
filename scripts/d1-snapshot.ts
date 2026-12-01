/**
 * Build (and optionally publish) a public snapshot of the `budget` D1 database
 * that contributors can load as their local D1 with `npm run d1:pull`.
 *
 * Maintainers only. Production D1 is never exported (`wrangler d1 export`
 * blocks the database while it runs). Instead:
 *
 *   1. Copy the maintainer's local D1 (`.wrangler/state/v3/d1/...sqlite`,
 *      or --from=<file>) with `VACUUM INTO`, read-only.
 *   2. Keep the PUBLIC tables (every row is already served by /api/v1).
 *   3. Empty the PRIVATE tables (volunteers' accounts, reviews and field
 *      reports). Their structure is kept, taken from production's schema, so
 *      the reviewer and school-report pages still run locally. No rows.
 *   4. Refresh the REMOTE_REFRESH tables from production with SELECTs (small
 *      tables only production writes, e.g. the hearings pipeline).
 *   5. Fail on any table that is in neither list, or on a public table with a
 *      column that looks personal (email, member, login, clerk).
 *   6. gzip it, write manifest.json, and with --upload put both on R2:
 *        d1/budget-<YYYYMMDD>.sqlite.gz   (immutable, dated)
 *        d1/manifest.json                 (the latest pointer)
 *
 *   npm run d1:snapshot                         # build only, into .wrangler/d1-snapshot/
 *   npm run d1:snapshot -- --upload             # build and publish
 *   npm run d1:snapshot -- --no-remote          # skip production reads (step 3/4 use local only)
 *   npm run d1:snapshot -- --from=/path/to/local-d1.sqlite --out=/tmp/snap
 *
 * Env: CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (D1 read) for the remote
 * steps; R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (R2_BUCKET,
 * default `budget`) for --upload. Missing ones are read from .env if present.
 * Needs Node >= 22.5 (node:sqlite).
 */

import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseEnv } from 'node:util';
import { createGzip } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';

// ---------------------------------------------------------------------------
// Table classification. Every table in the database must be in exactly one
// list, or the build stops. Add new tables here when you add them to D1.
// ---------------------------------------------------------------------------

/** Tables whose rows are public. Exact names, or a prefix ending in `_`. */
const PUBLIC_TABLES = [
  'agencies', 'departments', 'expenses', 'fpaps', 'fund_subcategories', 'objects',
  'operating_units', 'yearly_totals',
  'budget_cycle_', 'gaa_', 'nep_', 'hgab_', 'schools_', 'schools',
  'hearings', 'hearing_topics',
];

/** Tables that hold people's accounts or submissions: schema only, never rows. */
const PRIVATE_TABLES = [
  'review_',          // reviewer members, sign-in links, cases, revisions, auto reviews
  'school_reports', 'school_report_revisions',
];

/** Public tables only production writes; copied from production on each build. */
const REMOTE_REFRESH = ['hearings', 'hearing_topics'];

/** Internal tables of the D1 runtime (miniflare / D1). Left as they are. */
const INTERNAL = /^(_cf_|sqlite_)/;

/** Column names that must never appear in a public table. */
const PERSONAL_COLUMN = /(e_?mail|clerk|member|login|phone|password|token|ip_addr)/i;

const matches = (name: string, list: string[]) =>
  list.some((p) => (p.endsWith('_') ? name.startsWith(p) : name === p));

// ---------------------------------------------------------------------------

interface Args { from?: string; out: string; upload: boolean; remote: boolean; date: string }

function parseArgs(): Args {
  const a = process.argv.slice(2);
  const get = (k: string) => a.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3);
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return {
    from: get('from'),
    out: resolve(get('out') ?? '.wrangler/d1-snapshot'),
    upload: a.includes('--upload'),
    remote: !a.includes('--no-remote'),
    date: get('date') ?? today,
  };
}

function loadDotEnv() {
  if (!existsSync('.env')) return;
  const vars = parseEnv(readFileSync('.env', 'utf8'));
  for (const [k, v] of Object.entries(vars)) if (process.env[k] === undefined) process.env[k] = v;
}

function databaseId(): string {
  const text = readFileSync('wrangler.jsonc', 'utf8');
  const m = text.match(/"database_id"\s*:\s*"([^"]+)"/);
  if (!m) throw new Error('database_id not found in wrangler.jsonc');
  return m[1];
}

function findLocalD1(): string {
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
  if (!existsSync(dir)) throw new Error(`No local D1 at ${dir}. Pass --from=<file.sqlite>.`);
  const files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  if (files.length !== 1) throw new Error(`Expected one D1 file in ${dir}, found ${files.length}. Pass --from=<file.sqlite>.`);
  return join(dir, files[0]);
}

async function d1Query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are needed for production reads (or pass --no-remote).');
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${databaseId()}/query`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ sql, params }),
  });
  const body = await res.json() as { success: boolean; errors?: unknown[]; result?: { results: T[] }[] };
  if (!res.ok || !body.success || !body.result) throw new Error(`D1 query failed (${res.status}): ${JSON.stringify(body.errors)}`);
  return body.result[0].results;
}

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;

async function sha256(path: string): Promise<string> {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(path)) h.update(chunk as Buffer);
  return h.digest('hex');
}

function mb(bytes: number) { return `${(bytes / 1e6).toFixed(1)} MB`; }

async function main() {
  loadDotEnv();
  const args = parseArgs();
  const source = resolve(args.from ?? findLocalD1());
  mkdirSync(args.out, { recursive: true });
  const base = `budget-${args.date}`;
  const sqlitePath = join(args.out, `${base}.sqlite`);
  const gzPath = `${sqlitePath}.gz`;
  for (const p of [sqlitePath, gzPath]) rmSync(p, { force: true });

  console.log(`Source: ${source} (${mb(statSync(source).size)})`);
  const src = new DatabaseSync(source, { readOnly: true });
  src.exec(`VACUUM INTO '${sqlitePath.replace(/'/g, "''")}'`);
  src.close();
  console.log(`Copied to ${sqlitePath}`);

  const db = new DatabaseSync(sqlitePath);
  db.exec('PRAGMA foreign_keys = OFF');
  const objects = () => db.prepare(`SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'`).all() as { type: string; name: string; tbl_name: string; sql: string | null }[];

  // 1. Classify every table.
  const tables = objects().filter((o) => o.type === 'table' && !INTERNAL.test(o.name)).map((o) => o.name);
  const unknown = tables.filter((t) => !matches(t, PUBLIC_TABLES) && !matches(t, PRIVATE_TABLES));
  if (unknown.length) {
    throw new Error(`Unclassified tables: ${unknown.join(', ')}. Add each to PUBLIC_TABLES or PRIVATE_TABLES in scripts/d1-snapshot.ts.`);
  }

  // 2. Private tables: drop everything local, recreate empty from production's schema.
  let privateDdl: { type: string; name: string; tbl_name: string; sql: string }[] = [];
  if (args.remote) {
    const remote = await d1Query<{ type: string; name: string; tbl_name: string; sql: string | null }>(
      `SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'`);
    const remoteUnknown = remote.filter((o) => o.type === 'table' && !matches(o.name, PUBLIC_TABLES) && !matches(o.name, PRIVATE_TABLES));
    if (remoteUnknown.length) throw new Error(`Unclassified production tables: ${remoteUnknown.map((o) => o.name).join(', ')}`);
    privateDdl = remote.filter((o) => matches(o.tbl_name, PRIVATE_TABLES)) as typeof privateDdl;
  } else {
    privateDdl = objects().filter((o) => o.sql && matches(o.tbl_name, PRIVATE_TABLES)) as typeof privateDdl;
  }
  for (const t of tables.filter((t) => matches(t, PRIVATE_TABLES))) db.exec(`DROP TABLE ${q(t)}`);
  const order = { table: 0, index: 1, view: 2, trigger: 3 } as Record<string, number>;
  for (const o of [...privateDdl].sort((a, b) => order[a.type] - order[b.type])) db.exec(o.sql);
  const privateTables = privateDdl.filter((o) => o.type === 'table').map((o) => o.name).sort();
  console.log(`Private tables, schema only: ${privateTables.join(', ')}`);

  // 3. Refresh production-only public tables.
  if (args.remote) {
    for (const table of REMOTE_REFRESH) {
      const [{ n }] = await d1Query<{ n: number }>(`SELECT count(*) AS n FROM ${q(table)}`);
      const rows: Record<string, unknown>[] = [];
      for (let off = 0; off < n; off += 100) {
        rows.push(...await d1Query(`SELECT * FROM ${q(table)} ORDER BY rowid LIMIT 100 OFFSET ${off}`));
      }
      db.exec('BEGIN');
      db.exec(`DELETE FROM ${q(table)}`);
      if (rows.length) {
        const cols = Object.keys(rows[0]);
        const ins = db.prepare(`INSERT INTO ${q(table)} (${cols.map(q).join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
        for (const r of rows) ins.run(...cols.map((c) => r[c] as never));
      }
      db.exec('COMMIT');
      console.log(`Refreshed ${table} from production: ${rows.length} rows`);
    }
  } else {
    console.warn(`--no-remote: ${REMOTE_REFRESH.join(', ')} are as in the local copy and may be behind production.`);
  }

  // 4. Guards: private tables are empty; no public table has a personal-looking column.
  const finalTables = objects().filter((o) => o.type === 'table' && !INTERNAL.test(o.name)).map((o) => o.name).sort();
  const counts: Record<string, number> = {};
  for (const t of finalTables) counts[t] = (db.prepare(`SELECT count(*) AS n FROM ${q(t)}`).get() as { n: number }).n;
  for (const t of finalTables) {
    if (matches(t, PRIVATE_TABLES)) {
      if (counts[t] !== 0) throw new Error(`Private table ${t} has ${counts[t]} rows`);
      continue;
    }
    const cols = (db.prepare(`PRAGMA table_info(${q(t)})`).all() as { name: string }[]).map((c) => c.name);
    const bad = cols.filter((c) => PERSONAL_COLUMN.test(c));
    if (bad.length) throw new Error(`Public table ${t} has personal-looking columns (${bad.join(', ')}). Classify it or rename the columns.`);
  }
  db.exec('VACUUM');
  db.close();

  // 5. Compress + manifest.
  console.log('Compressing…');
  await pipeline(createReadStream(sqlitePath), createGzip({ level: 6 }), createWriteStream(gzPath));
  const sqliteBytes = statSync(sqlitePath).size, gzBytes = statSync(gzPath).size;
  const key = `d1/${base}.sqlite.gz`;
  const manifest = {
    schema: 1,
    database: 'budget',
    created_at: new Date().toISOString(),
    file: key,
    url: `https://budget-assets.bettergov.ph/${key}`,
    gzip_bytes: gzBytes,
    gzip_sha256: await sha256(gzPath),
    sqlite_bytes: sqliteBytes,
    sqlite_sha256: await sha256(sqlitePath),
    refreshed_from_production: args.remote ? REMOTE_REFRESH : [],
    private_tables_schema_only: privateTables,
    tables: counts,
    load: 'npm run d1:pull',
  };
  writeFileSync(join(args.out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Wrote ${gzPath} (${mb(gzBytes)}, ${mb(sqliteBytes)} unpacked) and manifest.json`);

  if (!args.upload) {
    console.log('Not uploaded. Re-run with --upload to publish to R2.');
    return;
  }
  const { S3Client } = await import('@aws-sdk/client-s3');
  const { Upload } = await import('@aws-sdk/lib-storage');
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) throw new Error('R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are needed for --upload.');
  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  const Bucket = process.env.R2_BUCKET || 'budget';
  const put = async (Key: string, Body: NodeJS.ReadableStream | string, ContentType: string, CacheControl: string, ContentDisposition?: string) => {
    const up = new Upload({ client: s3, params: { Bucket, Key, Body: Body as never, ContentType, CacheControl, ContentDisposition }, partSize: 64 * 1024 * 1024, queueSize: 4 });
    up.on('httpUploadProgress', (p) => { if (p.loaded && p.total) process.stdout.write(`\r  ${Key}: ${Math.round((p.loaded / p.total) * 100)}%`); });
    await up.done();
    process.stdout.write(`\r  uploaded ${Key}\n`);
  };
  // The dated file first, the pointer last, so the manifest never names a missing file.
  await put(key, createReadStream(gzPath), 'application/gzip', 'public, max-age=31536000, immutable', `attachment; filename="${base}.sqlite.gz"`);
  await put('d1/manifest.json', JSON.stringify(manifest, null, 2) + '\n', 'application/json; charset=utf-8', 'public, max-age=300');
  console.log(`Published. Manifest: https://budget-assets.bettergov.ph/d1/manifest.json`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
