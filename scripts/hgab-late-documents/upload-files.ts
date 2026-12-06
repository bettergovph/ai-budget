/**
 * npm run upload:hgab-late-documents — publish the late documents' files (src/lib/hgab-late-documents.ts), redacted,
 * on R2 under LATE_FILES_PREFIX, and write the manifest build:hgab-documents reads (sources/late/uploads.json).
 *
 *   npm run upload:hgab-late-documents -- --root=/home/jason/oo-late-docs --plan      # keys only, before the redaction ends
 *   npm run upload:hgab-late-documents -- --root=/home/jason/oo-late-docs --dry-run   # the manifest only, nothing uploaded
 *   npm run upload:hgab-late-documents -- --root=/home/jason/oo-late-docs
 *
 * --root holds the two Drive archives unpacked (oo1/downloads/…, oo2/downloads/…, as the upstream inventories' paths
 * read) and the redaction run (redact/map.json: every PDF by SHA-256 and page count; redact/{small,large}/redacted/
 * <sha256>.pdf). The redaction is the Senate copies' pipeline (branch senate-redact, docs/senate-redaction.md), with its
 * cost rule: PDFs of up to 19 pages through both models and the sweep, longer ones through glm-4.6v only.
 *
 * Only redacted PDFs are published (application/pdf, metadata redacted=true and the original's SHA-256; a PDF whose name
 * lacks ".pdf" gets it). Anything else (images, Word files, KML/KMZ, drawings, ZIPs) stays unpublished, listed with the
 * reason: nothing redacted it. PDFs of more than 19 pages without a redacted copy yet are held back too (AWAITING_REDACTION):
 * on 2026-12-06 Z.ai's credits ran out before the long-file pass, so only the short ones were published. Objects already on R2 with the same MD5 are skipped, so a re-run is cheap. Env:
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (~/projects/ai-reports/.env).
 */
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DOCUMENTS_DIR } from "../../src/lib/hgab-documents";
import { LATE_FILES_PREFIX, lateFileKey } from "../../src/lib/hgab-late-documents";
import { AWAITING_REDACTION, LATE_UPLOADS_FILE, NOT_A_PDF, type LateUpload, type LateUploads } from "./late";

const argv = process.argv.slice(2);
const get = (k: string) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const ROOT = resolve(get("root") ?? "/home/jason/oo-late-docs");
const OUT = resolve(get("out") ?? "data/hgab/2027");
/** --plan: before the redaction is done, a manifest with the keys only (no redacted copy read), for building ahead. */
const PLAN = argv.includes("--plan");
const DRY = argv.includes("--dry-run") || PLAN;
const CONCURRENCY = Number(get("concurrency") ?? 8);
const SRC = resolve(OUT, DOCUMENTS_DIR, "sources/late");

function ensure(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`upload-files: ${msg}`);
}
const hash = (algo: string, p: string) => createHash(algo).update(readFileSync(p)).digest("hex");

interface MapFile { dataset: "oo1" | "oo2"; path: string; pdf: boolean; sha256?: string; pages?: number; band?: "small" | "large" }
const map = JSON.parse(readFileSync(resolve(ROOT, "redact/map.json"), "utf8")) as { files: MapFile[] };
const mapBy = new Map(map.files.map((f) => [`${f.dataset}|${f.path}`, f]));

// Every file the inventories list, once per list and path.
const want = new Map<string, { list: "oo1" | "oo2"; path: string; bytes: number }>();
for (const list of ["oo1", "oo2"] as const) {
  const inv = JSON.parse(readFileSync(resolve(SRC, `${list}/drive_reference_inventory.json`), "utf8")) as { references: { files?: { path: string; bytes: number }[] }[]; supplemental_references?: { files?: { path: string; bytes: number }[] }[] };
  for (const r of [...inv.references, ...(inv.supplemental_references ?? [])]) for (const f of r.files ?? []) want.set(`${list}|${f.path}`, { list, path: f.path, bytes: f.bytes });
}

const plan: (LateUpload & { local: string | null })[] = [...want.values()].map(({ list, path, bytes }) => {
  const original = resolve(ROOT, list, path);
  ensure(existsSync(original) && statSync(original).size === bytes, `${list}/${path} is missing from ${ROOT} or has another size`);
  const m = mapBy.get(`${list}|${path.replace(/^\.\//, "")}`) ?? mapBy.get(`${list}|${path}`);
  ensure(m, `${list}/${path} is not in redact/map.json`);
  if (!m.pdf) return { list, path, bytes, sha256: hash("sha256", original), key: null, redacted_sha256: null, redacted_bytes: null, pages: null, reason: NOT_A_PDF, local: null };
  ensure(m.sha256 === hash("sha256", original), `${list}/${path} changed since redact/map.json`);
  const local = resolve(ROOT, "redact", m.band!, "redacted", `${m.sha256}.pdf`);
  const key = lateFileKey(list, /\.pdf$/i.test(path) ? path : `${path}.pdf`);
  if (PLAN) return { list, path, bytes, sha256: m.sha256!, key, redacted_sha256: null, redacted_bytes: null, pages: m.pages ?? null, reason: null, local: null };
  // PDFs over 19 pages wait for their redaction (the maintainer, 2026-12-06: Z.ai credits ran out; publish the short
  // ones, hold the long ones). A short PDF without its redacted copy is an error.
  if (!existsSync(local) && m.band === "large") return { list, path, bytes, sha256: m.sha256!, key: null, redacted_sha256: null, redacted_bytes: null, pages: m.pages ?? null, reason: AWAITING_REDACTION, local: null };
  ensure(existsSync(local), `${list}/${path}: no redacted copy at ${local}`);
  return { list, path, bytes, sha256: m.sha256!, key, redacted_sha256: hash("sha256", local), redacted_bytes: statSync(local).size, pages: m.pages ?? null, reason: null, local };
});
const keys = plan.filter((p) => p.key).map((p) => p.key!);
ensure(new Set(keys).size === keys.length, "two files would share a key");
ensure(keys.every((k) => k.startsWith(LATE_FILES_PREFIX) && !k.split("/").some((seg) => seg === ".." || seg === ".")), "a key falls outside the prefix");

async function main() {
  const published = plan.filter((p) => p.key);
  process.stdout.write(`${plan.length} files: ${published.length} redacted PDFs to publish, ${plan.length - published.length} not published\n`);
  if (!DRY) {
    const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
    ensure(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY, "set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY, or pass --dry-run");
    const s3 = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
    const Bucket = process.env.R2_BUCKET || "budget";
    let put = 0, same = 0, i = 0;
    const worker = async () => {
      for (let p = published[i++]; p; p = published[i++]) {
        const md5 = hash("md5", p.local!);
        const head = await s3.send(new HeadObjectCommand({ Bucket, Key: p.key! })).catch(() => null);
        if (head?.ETag?.replace(/"/g, "") === md5) { same++; continue; }
        await s3.send(new PutObjectCommand({
          Bucket, Key: p.key!, Body: readFileSync(p.local!), ContentType: "application/pdf", CacheControl: "public, max-age=86400",
          Metadata: { redacted: "true", "original-sha256": p.sha256 },
        }));
        put++;
        if (put % 50 === 0) process.stdout.write(`  ${put} uploaded\n`);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    process.stdout.write(`uploaded ${put}, already there ${same}\n`);
  }
  const out: LateUploads = {
    built_at: new Date().toISOString(), prefix: LATE_FILES_PREFIX,
    plan: PLAN || undefined,
    files: plan.map((p): LateUpload => ({ list: p.list, path: p.path, bytes: p.bytes, sha256: p.sha256, key: p.key, redacted_sha256: p.redacted_sha256, redacted_bytes: p.redacted_bytes, pages: p.pages, reason: p.reason })).sort((a, b) => a.list.localeCompare(b.list) || a.path.localeCompare(b.path)),
  };
  mkdirSync(SRC, { recursive: true });
  writeFileSync(resolve(SRC, LATE_UPLOADS_FILE), `${JSON.stringify(out, null, 1)}\n`);
  process.stdout.write(`wrote ${resolve(SRC, LATE_UPLOADS_FILE)}${DRY ? " (dry run: nothing uploaded)" : ""}\n`);
}
main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1); });
