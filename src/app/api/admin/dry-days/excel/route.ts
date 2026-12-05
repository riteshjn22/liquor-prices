import { revalidateTag } from "next/cache";
import { adminChallenge, isAdminRequest } from "@/lib/admin-auth";
import { PRICES_TAG } from "@/lib/config";
import { buildDryDayWorkbook, parseDryDayWorkbook } from "@/lib/dry-days-excel";
import { COLLECTIONS, ensureIndexes, getDb } from "@/lib/mongodb";
import type { DryDay } from "@/lib/types";

export const maxDuration = 60;

const MAX_BYTES = 10 * 1024 * 1024;

/** ?year=2027 (optional) -> Excel file of dry days. */
export async function GET(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const raw = new URL(request.url).searchParams.get("year");
  const year = raw && /^\d{4}$/.test(raw) ? raw : null;
  const filter = year ? { date: { $regex: `^${year}-` } } : {};
  const db = await getDb();
  const entries = (await db.collection<DryDay>(COLLECTIONS.dryDays).find(filter, { projection: { _id: 0 } }).sort({ date: 1, state: 1 }).toArray()) as DryDay[];
  const file = await buildDryDayWorkbook(entries);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="dry-days-${year ?? "all"}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

/**
 * Upload the edited file (form field "file"; "mode" = preview | apply).
 * Preview reports what would change; apply saves it. Any error stops the whole upload.
 */
export async function POST(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const mode = form?.get("mode") === "apply" ? "apply" : "preview";
  if (!(file instanceof File)) return Response.json({ error: "Choose an .xlsx file." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "The file is over 10 MB." }, { status: 400 });

  let parsed;
  try {
    parsed = await parseDryDayWorkbook(await file.arrayBuffer());
  } catch {
    return Response.json({ error: "Could not read the file. Is it an .xlsx Excel file?" }, { status: 400 });
  }

  const db = await getDb();
  await ensureIndexes(db);
  const col = db.collection<DryDay>(COLLECTIONS.dryDays);
  const existing = new Map(
    ((await col.find({ id: { $in: parsed.upserts.map((u) => u.id) } }, { projection: { _id: 0, updatedAt: 0 } }).toArray()) as Omit<DryDay, "updatedAt">[]).map((e) => [e.id, e]),
  );
  const added = parsed.upserts.filter((u) => !existing.has(u.id));
  const changed = parsed.upserts.filter((u) => {
    const e = existing.get(u.id);
    if (!e) return false;
    const { updatedAt: _ignored, ...rest } = u;
    void _ignored;
    return (Object.keys(rest) as (keyof typeof rest)[]).some((k) => rest[k] !== e[k]);
  });
  const deleteCount = parsed.deletes.length ? await col.countDocuments({ id: { $in: parsed.deletes } }) : 0;

  const summary = {
    mode,
    fileName: file.name,
    rows: parsed.rows,
    added: added.length,
    changed: changed.length,
    deleted: deleteCount,
    errors: parsed.errors.slice(0, 200),
    totalErrors: parsed.errors.length,
    applied: false,
  };
  if (mode === "preview" || parsed.errors.length) return Response.json(summary);

  const writes = [...added, ...changed];
  if (parsed.deletes.length) await col.deleteMany({ id: { $in: parsed.deletes } });
  if (writes.length) await col.bulkWrite(writes.map((w) => ({ replaceOne: { filter: { id: w.id }, replacement: w, upsert: true } })), { ordered: false });
  revalidateTag(PRICES_TAG, { expire: 0 });
  return Response.json({ ...summary, applied: true });
}
