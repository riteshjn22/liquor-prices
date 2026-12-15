import { revalidateTag } from "next/cache";
import { adminChallenge, isAdminRequest } from "@/lib/admin-auth";
import { CATEGORIES, getCategory } from "@/lib/categories";
import { PRICES_TAG } from "@/lib/config";
import { CATEGORY_IMAGES_KEY } from "@/lib/data";
import { isImagePath } from "@/lib/imagekit-upload";
import { COLLECTIONS, ensureIndexes, getDb } from "@/lib/mongodb";

type ImagesDoc = { key: string; images: Record<string, string>; updatedAt: string };

/** Every category with its uploaded image ("" when none). */
export async function GET(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const db = await getDb();
  const doc = await db.collection<ImagesDoc>(COLLECTIONS.settings).findOne({ key: CATEGORY_IMAGES_KEY });
  const images = doc?.images ?? {};
  return Response.json(
    { categories: CATEGORIES.map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, image: images[c.slug] ?? "" })) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/** { slug: "whisky", image: "/uploads/categories/whisky_x1.jpg" } or { slug, image: null } to go back to the emoji. */
export async function POST(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const body = (await request.json().catch(() => null)) as { slug?: unknown; image?: unknown } | null;
  const slug = typeof body?.slug === "string" ? body.slug : "";
  if (!getCategory(slug)) return Response.json({ error: "Unknown category." }, { status: 400 });
  if (body?.image !== null && !isImagePath(body?.image)) return Response.json({ error: "image must be an ImageKit path like /uploads/categories/whisky.jpg, or null." }, { status: 400 });

  const db = await getDb();
  await ensureIndexes(db);
  const field = `images.${slug}`;
  await db
    .collection<ImagesDoc>(COLLECTIONS.settings)
    .updateOne(
      { key: CATEGORY_IMAGES_KEY },
      body.image === null ? { $unset: { [field]: "" }, $set: { updatedAt: new Date().toISOString() } } : { $set: { key: CATEGORY_IMAGES_KEY, [field]: body.image, updatedAt: new Date().toISOString() } },
      { upsert: true },
    );
  revalidateTag(PRICES_TAG, { expire: 0 });
  return Response.json({ saved: true, slug, image: body.image ?? "" });
}
