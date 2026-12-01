/**
 * Download the public D1 snapshot and install it as your local `budget` D1,
 * so `npm run dev` and `wrangler d1 execute budget --local` have data.
 *
 *   npm run d1:pull                    # download the latest snapshot and install it
 *   npm run d1:pull -- --status        # show what is installed vs the latest snapshot; changes nothing
 *   npm run d1:pull -- --file=budget-20261201.sqlite.gz   # install a file you downloaded yourself
 *   npm run d1:pull -- --backup        # keep your current local D1 as <file>.bak
 *
 * Stop `npm run dev` first: the dev server holds the local D1 open.
 *
 * What it does: reads https://budget-assets.bettergov.ph/d1/manifest.json,
 * downloads the gzipped SQLite file into .wrangler/d1-snapshot/ (skipped if
 * already there and the checksum matches), checks its SHA-256, unpacks it and
 * puts it where wrangler and the Vite dev server keep the local D1
 * (.wrangler/state/v3/d1/miniflare-D1DatabaseObject/<hash>.sqlite). If that
 * file does not exist yet it runs `wrangler d1 execute budget --local` once
 * to create it. No Cloudflare account or credentials are needed.
 *
 * Exit codes: 0 done, 1 failed (message on stderr).
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

const MANIFEST_URL = process.env.D1_SNAPSHOT_MANIFEST ?? 'https://budget-assets.bettergov.ph/d1/manifest.json';
const D1_DIR = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
const CACHE_DIR = '.wrangler/d1-snapshot';
const INSTALLED = join(CACHE_DIR, 'installed.json');

interface Manifest {
  created_at: string; file: string; url: string;
  gzip_bytes: number; gzip_sha256: string; sqlite_bytes: number; sqlite_sha256: string;
  tables: Record<string, number>;
}

const args = process.argv.slice(2);
const get = (k: string) => args.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3);
const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;

async function sha256(path: string): Promise<string> {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(path)) h.update(chunk as Buffer);
  return h.digest('hex');
}

async function fetchManifest(): Promise<Manifest> {
  // The CDN may cache the manifest; a query string asks for a fresh copy.
  const res = await fetch(`${MANIFEST_URL}?t=${Date.now()}`);
  if (!res.ok) throw new Error(`Could not read ${MANIFEST_URL}: HTTP ${res.status}`);
  return await res.json() as Manifest;
}

function wrangler(cmd: string[]) {
  return execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', ...cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function localD1File(create: boolean): string | null {
  const list = () => (existsSync(D1_DIR) ? readdirSync(D1_DIR).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite') : []);
  let files = list();
  if (!files.length && create) {
    console.log('Creating the local D1 file (wrangler d1 execute budget --local)…');
    wrangler(['d1', 'execute', 'budget', '--local', '--command', 'SELECT 1']);
    files = list();
  }
  if (files.length > 1) throw new Error(`More than one local D1 file in ${D1_DIR}: ${files.join(', ')}. Remove the ones you don't use.`);
  return files.length ? join(D1_DIR, files[0]) : null;
}

async function download(url: string, dest: string, total: number) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Download failed: ${url} HTTP ${res.status}`);
  let got = 0, last = 0;
  const body = Readable.fromWeb(res.body as never);
  body.on('data', (c: Buffer) => {
    got += c.length;
    if (process.stdout.isTTY && Date.now() - last > 500) { last = Date.now(); process.stdout.write(`\r  ${mb(got)} / ${mb(total)}`); }
  });
  await pipeline(body, createWriteStream(dest));
  if (process.stdout.isTTY) process.stdout.write('\n');
}

async function status() {
  const m = await fetchManifest();
  const installed = existsSync(INSTALLED) ? JSON.parse(readFileSync(INSTALLED, 'utf8')) : null;
  const file = localD1File(false);
  console.log(`Latest snapshot: ${m.file} (created ${m.created_at}, ${mb(m.gzip_bytes)} download)`);
  console.log(`Local D1 file:   ${file ? `${file} (${mb(statSync(file).size)})` : 'none'}`);
  console.log(`Installed:       ${installed ? `${installed.file} on ${installed.installed_at}` : 'no snapshot installed by d1:pull'}`);
  console.log(installed?.sqlite_sha256 === m.sqlite_sha256 ? 'Up to date.' : 'Run `npm run d1:pull` to update.');
}

async function main() {
  if (args.includes('--status')) return status();
  mkdirSync(CACHE_DIR, { recursive: true });

  let gzPath: string, manifest: Manifest | null = null;
  const file = get('file');
  if (file) {
    gzPath = resolve(file);
    if (!existsSync(gzPath)) throw new Error(`No such file: ${gzPath}`);
  } else {
    manifest = await fetchManifest();
    console.log(`Snapshot ${manifest.file}, created ${manifest.created_at} (${mb(manifest.gzip_bytes)} download, ${mb(manifest.sqlite_bytes)} unpacked)`);
    gzPath = join(CACHE_DIR, basename(manifest.file));
    if (existsSync(gzPath) && statSync(gzPath).size === manifest.gzip_bytes && await sha256(gzPath) === manifest.gzip_sha256) {
      console.log(`Already downloaded: ${gzPath}`);
    } else {
      console.log(`Downloading ${manifest.url}`);
      await download(manifest.url, `${gzPath}.part`, manifest.gzip_bytes);
      renameSync(`${gzPath}.part`, gzPath);
      const sum = await sha256(gzPath);
      if (sum !== manifest.gzip_sha256) { rmSync(gzPath); throw new Error(`Checksum mismatch for ${gzPath} (got ${sum}). Run again.`); }
    }
  }

  const target = localD1File(true);
  if (!target) throw new Error(`Could not create the local D1 file in ${D1_DIR}.`);

  const tmp = `${target}.incoming`;
  console.log('Unpacking…');
  if (gzPath.endsWith('.gz')) await pipeline(createReadStream(gzPath), createGunzip(), createWriteStream(tmp));
  else await pipeline(createReadStream(gzPath), createWriteStream(tmp));
  const sqliteSum = await sha256(tmp);
  if (manifest && sqliteSum !== manifest.sqlite_sha256) { rmSync(tmp); throw new Error('Unpacked file checksum mismatch. Delete .wrangler/d1-snapshot/ and run again.'); }

  if (args.includes('--backup')) { renameSync(target, `${target}.bak`); console.log(`Kept your old local D1 as ${target}.bak`); }
  for (const ext of ['-wal', '-shm']) rmSync(`${target}${ext}`, { force: true });
  renameSync(tmp, target);
  writeFileSync(INSTALLED, JSON.stringify({ file: manifest?.file ?? basename(gzPath), created_at: manifest?.created_at ?? null, sqlite_sha256: sqliteSum, installed_at: new Date().toISOString(), target }, null, 2) + '\n');

  const check = wrangler(['d1', 'execute', 'budget', '--local', '--json', '--command', "SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'"]);
  const n = JSON.parse(check)[0]?.results?.[0]?.n;
  console.log(`Installed ${target} (${mb(statSync(target).size)}, ${n} tables). Start the app with \`npm run dev\`.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
