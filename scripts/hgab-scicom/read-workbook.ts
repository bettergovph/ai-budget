/**
 * Reads SCICOM's workbook (src/lib/hgab-scicom.ts): the final sheet's entries, and the file's sha256 against the one
 * pinned in SCICOM_SOURCE. Node only (exceljs); the builder and the verifier use it.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { SCICOM_SOURCE, type ScicomEntry } from "../../src/lib/hgab-scicom";

export const sha256Of = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

/** The entries of SCICOM_SOURCE.sheet; throws when the file isn't the pinned one. */
export async function readScicom(path: string): Promise<ScicomEntry[]> {
  const sum = sha256Of(path);
  if (sum !== SCICOM_SOURCE.sha256) throw new Error(`${path}: sha256 ${sum}, not the pinned ${SCICOM_SOURCE.sha256}`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet(SCICOM_SOURCE.sheet);
  if (!ws) throw new Error(`${path}: no sheet ${SCICOM_SOURCE.sheet}`);
  const head = (ws.getRow(1).values as unknown[]).map((v) => String(v ?? ""));
  const col = (name: string) => { const i = head.indexOf(name); if (i < 0) throw new Error(`${SCICOM_SOURCE.sheet}: no column ${name}`); return i; };
  const C = {
    batch: col("batch"), reason: col("elimination_reason"), code: col("eliminated_code"), title: col("eliminated_title"), amount: col("eliminated_amount_php"),
    hb: col("house_bill_id"), how: col("house_bill_id_source"),
  };
  const text = (v: unknown): string => {
    if (v == null) return "";
    if (typeof v === "object" && v && "richText" in v) return (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
    if (typeof v === "object" && v && "result" in v) return String((v as { result: unknown }).result ?? "");
    return String(v);
  };
  const out: ScicomEntry[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const v = row.values as unknown[];
    const title = text(v[C.title]).trim();
    if (!title) return;
    out.push({
      sheet_row: n, batch: Number(text(v[C.batch])), reason: text(v[C.reason]).trim(), code: text(v[C.code]).trim(), title,
      amount: Math.round(Number(text(v[C.amount])) || 0), their_hgab_id: text(v[C.hb]).trim() || null, their_method: text(v[C.how]).trim() || null,
    });
  });
  return out;
}
