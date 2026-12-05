import { revalidateTag } from "next/cache";
import { adminChallenge, isAdminRequest } from "@/lib/admin-auth";
import { PRICES_TAG } from "@/lib/config";
import { loadStarterCalendar } from "@/lib/dry-days-db";
import { getDb } from "@/lib/mongodb";

/** Add the starter 2026-2027 calendar. Existing entries (and your edits) are never overwritten. */
export async function POST(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const result = await loadStarterCalendar(await getDb());
  if (result.inserted) revalidateTag(PRICES_TAG, { expire: 0 });
  return Response.json(result);
}
