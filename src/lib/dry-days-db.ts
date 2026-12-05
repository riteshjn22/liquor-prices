import type { Db } from "mongodb";
import { seedDryDays } from "./dry-days-seed";
import { COLLECTIONS, ensureIndexes } from "./mongodb";
import type { DryDay } from "./types";

/**
 * Add the starter 2026-2027 calendar (dry-days-seed.ts) to the database.
 * Only entries that don't exist yet are added; anything already there (including your edits) is kept.
 * Used by the admin Dry Days tab and `npm run dry-days:seed`.
 */
export async function loadStarterCalendar(db: Db, years?: number[]): Promise<{ inserted: number; kept: number; total: number }> {
  await ensureIndexes(db);
  const entries = seedDryDays(years);
  if (!entries.length) return { inserted: 0, kept: 0, total: 0 };
  const now = new Date().toISOString();
  const res = await db.collection<DryDay>(COLLECTIONS.dryDays).bulkWrite(
    entries.map((e) => ({
      updateOne: { filter: { id: e.id }, update: { $setOnInsert: { ...e, updatedAt: now } }, upsert: true },
    })),
    { ordered: false },
  );
  return { inserted: res.upsertedCount, kept: entries.length - res.upsertedCount, total: entries.length };
}

/** How many starter entries are not in the database yet. */
export async function missingStarterCount(db: Db, years?: number[]): Promise<number> {
  const ids = seedDryDays(years).map((e) => e.id);
  const have = await db.collection<DryDay>(COLLECTIONS.dryDays).countDocuments({ id: { $in: ids } });
  return ids.length - have;
}
