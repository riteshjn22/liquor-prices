import { revalidateTag } from "next/cache";
import { adminChallenge, isAdminRequest } from "@/lib/admin-auth";
import { NAME_LIMITS, PRICES_TAG, SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import { SITE_BRANDING_KEY } from "@/lib/data";
import { COLLECTIONS, ensureIndexes, getDb } from "@/lib/mongodb";

type BrandingDoc = { key: string; name: string; tagline: string; updatedAt: string };

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

/** The saved site name and tagline (empty when not set), and the defaults used until then. */
export async function GET(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const db = await getDb();
  const doc = await db.collection<BrandingDoc>(COLLECTIONS.settings).findOne({ key: SITE_BRANDING_KEY });
  return Response.json(
    { name: doc?.name ?? "", tagline: doc?.tagline ?? "", updatedAt: doc?.updatedAt ?? null, defaults: { name: SITE_NAME, tagline: SITE_TAGLINE } },
    NO_STORE,
  );
}

/** { name, tagline }. An empty value goes back to the default. Refreshes every page. */
export async function POST(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const body = (await request.json().catch(() => null)) as { name?: unknown; tagline?: unknown } | null;
  const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  const name = clean(body?.name);
  const tagline = clean(body?.tagline);
  if (name.length > NAME_LIMITS.name) return Response.json({ error: `The site name can be up to ${NAME_LIMITS.name} characters.` }, { status: 400 });
  if (tagline.length > NAME_LIMITS.tagline) return Response.json({ error: `The tagline can be up to ${NAME_LIMITS.tagline} characters.` }, { status: 400 });
  if (/[<>]/.test(name + tagline)) return Response.json({ error: "The name and tagline can't contain < or >." }, { status: 400 });

  const db = await getDb();
  await ensureIndexes(db);
  const updatedAt = new Date().toISOString();
  await db.collection<BrandingDoc>(COLLECTIONS.settings).updateOne({ key: SITE_BRANDING_KEY }, { $set: { key: SITE_BRANDING_KEY, name, tagline, updatedAt } }, { upsert: true });
  revalidateTag(PRICES_TAG, { expire: 0 });
  return Response.json({ saved: true, name, tagline, updatedAt });
}
