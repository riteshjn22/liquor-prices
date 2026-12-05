import { revalidateTag } from "next/cache";
import { adminChallenge, isAdminRequest } from "@/lib/admin-auth";
import { PRICES_TAG } from "@/lib/config";
import { cleanDryDay, DRY_DAY_YEARS, dryDayId, getDryDayState } from "@/lib/dry-days";
import { missingStarterCount } from "@/lib/dry-days-db";
import { COLLECTIONS, ensureIndexes, getDb } from "@/lib/mongodb";
import type { DryDay } from "@/lib/types";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };
const MAX_IDS = 2000;

/** ?year=2027 (optional) -> entries, oldest first, plus which years have data. */
export async function GET(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const db = await getDb();
  await ensureIndexes(db);
  const year = new URL(request.url).searchParams.get("year");
  const filter = year && /^\d{4}$/.test(year) ? { date: { $regex: `^${year}-` } } : {};
  const col = db.collection<DryDay>(COLLECTIONS.dryDays);
  const [entries, yearRows, missingStarter] = await Promise.all([
    col.find(filter, { projection: { _id: 0 } }).sort({ date: 1, state: 1 }).toArray(),
    col.aggregate<{ _id: string }>([{ $group: { _id: { $substrBytes: ["$date", 0, 4] } } }]).toArray(),
    missingStarterCount(db),
  ]);
  const years = [...new Set([...DRY_DAY_YEARS, ...yearRows.map((y) => Number(y._id))])].filter(Boolean).sort();
  return Response.json({ entries, years, missingStarter }, NO_STORE);
}

/**
 * Save dry days.
 * - { entry, states?: string[], originalId? }: add one entry (to several states at once with `states`),
 *   or edit an existing one (`originalId`; changing its date or state moves it).
 * - { ids, published }: publish / unpublish several entries.
 */
export async function POST(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Send JSON." }, { status: 400 });
  const db = await getDb();
  await ensureIndexes(db);
  const col = db.collection<DryDay>(COLLECTIONS.dryDays);
  const now = new Date().toISOString();

  if (Array.isArray(body.ids)) {
    const ids = body.ids.filter((x): x is string => typeof x === "string").slice(0, MAX_IDS);
    if (typeof body.published !== "boolean") return Response.json({ error: "Say published: true or false." }, { status: 400 });
    const res = await col.updateMany({ id: { $in: ids } }, { $set: { published: body.published, updatedAt: now } });
    revalidateTag(PRICES_TAG, { expire: 0 });
    return Response.json({ updated: res.modifiedCount });
  }

  const raw = (body.entry ?? {}) as Record<string, unknown>;
  const originalId = typeof body.originalId === "string" ? body.originalId : "";
  const states = Array.isArray(body.states) && !originalId ? [...new Set(body.states.filter((s): s is string => typeof s === "string"))] : [String(raw.state ?? "")];
  if (!states.length) return Response.json({ error: "Choose at least one state." }, { status: 400 });
  const unknown = states.filter((s) => !getDryDayState(s));
  if (unknown.length) return Response.json({ error: `Unknown state: ${unknown.join(", ")}.` }, { status: 400 });

  const cleaned: DryDay[] = [];
  for (const state of states) {
    const r = cleanDryDay({ ...raw, state });
    if ("error" in r) return Response.json({ error: r.error }, { status: 400 });
    cleaned.push({ ...r.entry, id: dryDayId(state, r.entry.date), updatedAt: now });
  }

  // A new entry must not silently replace another one on the same state and date.
  const clash = await col
    .find({ id: { $in: cleaned.map((c) => c.id).filter((id) => id !== originalId) } }, { projection: { _id: 0, id: 1, occasion: 1 } })
    .toArray();
  if (clash.length)
    return Response.json(
      { error: `Already has a dry day on that date: ${clash.map((c) => `${c.id} (${c.occasion})`).join(", ")}. Edit that entry instead.` },
      { status: 409 },
    );

  if (originalId && originalId !== cleaned[0].id) await col.deleteOne({ id: originalId });
  await col.bulkWrite(cleaned.map((c) => ({ replaceOne: { filter: { id: c.id }, replacement: c, upsert: true } })));
  revalidateTag(PRICES_TAG, { expire: 0 });
  return Response.json({ saved: cleaned.length, ids: cleaned.map((c) => c.id) });
}

/** { ids: [...] } -> delete those entries. */
export async function DELETE(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === "string").slice(0, MAX_IDS) : [];
  if (!ids.length) return Response.json({ error: "Nothing to delete." }, { status: 400 });
  const db = await getDb();
  const res = await db.collection<DryDay>(COLLECTIONS.dryDays).deleteMany({ id: { $in: ids } });
  revalidateTag(PRICES_TAG, { expire: 0 });
  return Response.json({ deleted: res.deletedCount });
}
