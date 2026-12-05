import ExcelJS from "exceljs";
import { CLOSED_LABELS, cleanDryDay, dryDayId, KIND_LABELS, STATUS_LABELS, weekday, type DryDayInput } from "./dry-days";
import { findState, stateName } from "./states";
import type { DryDay } from "./types";

/** The Dry Days tab's own Excel file: one row per dry day. */
export const DRY_SHEET = "Dry days";
export const DRY_COLS = {
  id: "ID (do not edit)",
  date: "Date (YYYY-MM-DD)",
  day: "Day",
  state: "State",
  occasion: "Occasion",
  kind: "Type",
  closed: "What's closed",
  timing: "Timing",
  areas: "Areas",
  status: "Status",
  published: "On site",
  note: "Note",
  sourceUrl: "Source link",
  delete: "Delete",
} as const;

const EDITABLE = new Set<string>(Object.values(DRY_COLS).filter((c) => c !== DRY_COLS.id && c !== DRY_COLS.day));
const WIDTHS: Record<string, number> = {
  [DRY_COLS.id]: 30,
  [DRY_COLS.date]: 14,
  [DRY_COLS.day]: 11,
  [DRY_COLS.state]: 20,
  [DRY_COLS.occasion]: 34,
  [DRY_COLS.kind]: 18,
  [DRY_COLS.closed]: 26,
  [DRY_COLS.timing]: 16,
  [DRY_COLS.areas]: 28,
  [DRY_COLS.status]: 12,
  [DRY_COLS.published]: 9,
  [DRY_COLS.note]: 40,
  [DRY_COLS.sourceUrl]: 30,
  [DRY_COLS.delete]: 9,
};

const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const list = (values: string[]): ExcelJS.DataValidation => ({ type: "list", allowBlank: true, formulae: [`"${values.join(",")}"`] });

export async function buildDryDayWorkbook(entries: DryDay[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Liquor Price Index";
  const ws = wb.addWorksheet(DRY_SHEET);
  ws.columns = Object.values(DRY_COLS).map((header) => ({ header, key: header }));

  for (const e of entries) {
    const row = ws.addRow({
      [DRY_COLS.id]: e.id,
      [DRY_COLS.date]: e.date,
      [DRY_COLS.day]: weekday(e.date),
      [DRY_COLS.state]: stateName(e.state),
      [DRY_COLS.occasion]: e.occasion,
      [DRY_COLS.kind]: e.kind,
      [DRY_COLS.closed]: e.closed,
      [DRY_COLS.timing]: e.timing,
      [DRY_COLS.areas]: e.areas,
      [DRY_COLS.status]: e.status,
      [DRY_COLS.published]: e.published ? "yes" : "no",
      [DRY_COLS.note]: e.note,
      [DRY_COLS.sourceUrl]: e.sourceUrl,
      [DRY_COLS.delete]: "",
    });
    row.getCell(DRY_COLS.date).numFmt = "@"; // keep dates as text so Excel doesn't reformat them
    row.getCell(DRY_COLS.kind).dataValidation = list(Object.keys(KIND_LABELS));
    row.getCell(DRY_COLS.closed).dataValidation = list(Object.keys(CLOSED_LABELS));
    row.getCell(DRY_COLS.status).dataValidation = list(Object.keys(STATUS_LABELS));
    row.getCell(DRY_COLS.published).dataValidation = list(["yes", "no"]);
    row.getCell(DRY_COLS.delete).dataValidation = list(["yes"]);
    for (const h of EDITABLE) row.getCell(h).fill = fill("FFFFFBEB");
  }
  // Empty formatted rows for new entries.
  ws.getColumn(DRY_COLS.date).numFmt = "@";

  const header = ws.getRow(1);
  header.font = { bold: true };
  header.height = 30;
  header.alignment = { vertical: "middle", wrapText: true };
  ws.columns.forEach((col, i) => {
    const name = String(col.header ?? "");
    col.width = WIDTHS[name] ?? 16;
    header.getCell(i + 1).fill = EDITABLE.has(name) ? fill("FFFDE68A") : fill("FFE2E8F0");
  });
  ws.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };

  const help = wb.addWorksheet("How to use");
  [
    "Edit the yellow columns, then upload this file in Admin → Dry Days → Upload Excel.",
    "New dry day: add a row and leave the ID empty. One row per state and date.",
    "Date: YYYY-MM-DD, e.g. 2027-03-22 (26/01/2027 also works).",
    "State: the state's name, e.g. Maharashtra, Delhi, Tamil Nadu.",
    `Type: ${Object.keys(KIND_LABELS).join(", ")}.`,
    `What's closed: shops-bars (liquor shops and bars), shops (shops only), all (including hotels and clubs).`,
    "Status: confirmed (official order seen) or expected (usual practice; check locally).",
    "On site: yes shows the entry on the website, no hides it.",
    "Delete: type yes to remove the entry. Rows left out of the file are NOT deleted.",
  ].forEach((t) => help.addRow([t]));
  help.getColumn(1).width = 110;

  return Buffer.from(await wb.xlsx.writeBuffer());
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("richText" in value) return value.richText.map((r) => r.text).join("").trim();
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("text" in value) return String(value.text).trim();
    if ("error" in value) return "";
  }
  return String(value).trim();
}

/** "26/01/2027", "26-01-2027" -> "2027-01-26"; ISO dates pass through. */
function normalizeDate(text: string): string {
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  return text.slice(0, 10);
}

/** Label or key -> key ("Liquor shops & bars" -> "shops-bars"). */
function fromLabel<T extends string>(text: string, labels: Record<T, string>): string {
  const t = text.trim().toLowerCase();
  const hit = (Object.entries(labels) as [T, string][]).find(([k, l]) => k === t || l.toLowerCase() === t);
  return hit ? hit[0] : t;
}

export type DryDayImport = {
  upserts: DryDay[];
  deletes: string[];
  errors: { row: number; message: string }[];
  rows: number;
};

/** Read an uploaded Dry Days workbook. Nothing is saved here. */
export async function parseDryDayWorkbook(file: ArrayBuffer): Promise<DryDayImport> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file);
  const ws = wb.getWorksheet(DRY_SHEET) ?? wb.worksheets[0];
  const out: DryDayImport = { upserts: [], deletes: [], errors: [], rows: 0 };
  if (!ws) {
    out.errors.push({ row: 0, message: `No "${DRY_SHEET}" sheet found.` });
    return out;
  }
  const cols = new Map<string, number>();
  ws.getRow(1).eachCell((cell, col) => cols.set(cellText(cell.value).toLowerCase(), col));
  const get = (row: ExcelJS.Row, name: string) => {
    const c = cols.get(name.toLowerCase());
    return c ? cellText(row.getCell(c).value) : "";
  };
  for (const required of [DRY_COLS.date, DRY_COLS.state, DRY_COLS.occasion])
    if (!cols.has(required.toLowerCase())) out.errors.push({ row: 1, message: `Missing column "${required}".` });
  if (out.errors.length) return out;

  const now = new Date().toISOString();
  const seen = new Map<string, number>();
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const id = get(row, DRY_COLS.id);
    const date = normalizeDate(get(row, DRY_COLS.date));
    const stateText = get(row, DRY_COLS.state);
    const occasion = get(row, DRY_COLS.occasion);
    if (!id && !date && !stateText && !occasion) return; // empty row
    out.rows++;

    if (get(row, DRY_COLS.delete).toLowerCase() === "yes") {
      if (id) out.deletes.push(id);
      else out.errors.push({ row: n, message: "Delete is yes but the row has no ID." });
      return;
    }
    const state = findState(stateText);
    if (!state) return void out.errors.push({ row: n, message: `Unknown state "${stateText}".` });
    const published = get(row, DRY_COLS.published).toLowerCase();
    const r = cleanDryDay({
      state: state.slug,
      date,
      occasion,
      kind: fromLabel(get(row, DRY_COLS.kind), KIND_LABELS),
      closed: fromLabel(get(row, DRY_COLS.closed), CLOSED_LABELS),
      timing: get(row, DRY_COLS.timing),
      areas: get(row, DRY_COLS.areas),
      status: fromLabel(get(row, DRY_COLS.status), STATUS_LABELS),
      note: get(row, DRY_COLS.note),
      sourceUrl: get(row, DRY_COLS.sourceUrl),
      published: published !== "no",
    } satisfies Record<keyof DryDayInput, unknown>);
    if ("error" in r) return void out.errors.push({ row: n, message: r.error });

    const newId = dryDayId(r.entry.state, r.entry.date);
    if (seen.has(newId)) return void out.errors.push({ row: n, message: `Same state and date as row ${seen.get(newId)}. Use one row per state and date.` });
    seen.set(newId, n);
    // The date or state was changed in Excel: the entry moves to its new ID.
    if (id && id !== newId) out.deletes.push(id);
    out.upserts.push({ ...r.entry, id: newId, updatedAt: now });
  });
  // A row that moves onto an entry also in the file must not then be deleted.
  const kept = new Set(out.upserts.map((u) => u.id));
  out.deletes = out.deletes.filter((d) => !kept.has(d));
  return out;
}
