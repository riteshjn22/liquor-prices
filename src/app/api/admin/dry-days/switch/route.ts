import { revalidateTag } from "next/cache";
import { adminChallenge, isAdminRequest } from "@/lib/admin-auth";
import { PRICES_TAG } from "@/lib/config";
import { DRY_DAYS_SWITCH_KEY } from "@/lib/data";
import { COLLECTIONS, ensureIndexes, getDb } from "@/lib/mongodb";

type SwitchDoc = { key: string; enabled: boolean; updatedAt: string };

/** Is the Dry Days section on? */
export async function GET(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const db = await getDb();
  const doc = await db.collection<SwitchDoc>(COLLECTIONS.settings).findOne({ key: DRY_DAYS_SWITCH_KEY });
  return Response.json({ enabled: doc?.enabled !== false, updatedAt: doc?.updatedAt ?? null }, { headers: { "Cache-Control": "private, no-store" } });
}

/** { enabled: true | false }. Off shows "Coming soon" on every dry-day page. Refreshes every page and the sitemap. */
export async function POST(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const body = (await request.json().catch(() => null)) as { enabled?: unknown } | null;
  if (typeof body?.enabled !== "boolean") return Response.json({ error: "enabled must be true or false." }, { status: 400 });
  const db = await getDb();
  await ensureIndexes(db);
  const updatedAt = new Date().toISOString();
  await db.collection<SwitchDoc>(COLLECTIONS.settings).updateOne({ key: DRY_DAYS_SWITCH_KEY }, { $set: { key: DRY_DAYS_SWITCH_KEY, enabled: body.enabled, updatedAt } }, { upsert: true });
  revalidateTag(PRICES_TAG, { expire: 0 });
  return Response.json({ saved: true, enabled: body.enabled, updatedAt });
}
