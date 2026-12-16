import { adminChallenge, isAdminRequest } from "@/lib/admin-auth";
import { getCategory } from "@/lib/categories";
import { imageKitUrl } from "@/lib/imagekit";
import { fileSlug, uploadImage, UploadError } from "@/lib/imagekit-upload";

const MAX_FILES = 10;

/**
 * Upload images to ImageKit from the admin. multipart/form-data:
 *   file       one or more images (JPG, PNG, WebP, GIF, AVIF; 4 MB each)
 *   purpose    brand | category | content | blog
 *   key        brand key ("rum/old-monk") or category slug ("whisky"), for brand / category
 * Returns { files: [{ path, url }] }: `path` is stored (brand / category / blog cover),
 * `url` is a resized ImageKit address for pasting into page content.
 * Saving the path on a brand or category is a separate call.
 */
export async function POST(request: Request) {
  if (!isAdminRequest(request.headers.get("authorization"))) return adminChallenge();
  const form = await request.formData().catch(() => null);
  if (!form) return Response.json({ error: "Send the image as multipart/form-data." }, { status: 400 });

  const purpose = new URL(request.url).searchParams.get("purpose") || String(form.get("purpose") ?? "");
  const key = String(form.get("key") ?? "");
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return Response.json({ error: "Choose an image to upload." }, { status: 400 });
  if (files.length > MAX_FILES) return Response.json({ error: `Upload at most ${MAX_FILES} images at a time.` }, { status: 400 });

  let folder: string;
  let name: ((f: File) => string) | undefined;
  if (purpose === "brand") {
    const m = key.match(/^([a-z0-9-]+)\/([a-z0-9-]+)$/);
    if (!m || !getCategory(m[1])) return Response.json({ error: "Unknown brand." }, { status: 400 });
    folder = `/uploads/brands/${m[1]}`;
    // A drawn placeholder from the bulk image tool keeps "-placeholder" in its name, so it can be told apart from a photo.
    name = (f) => (/-placeholder\.[a-z0-9]+$/i.test(f.name) ? `${m[2]}-placeholder` : m[2]);
  } else if (purpose === "category") {
    if (!getCategory(key)) return Response.json({ error: "Unknown category." }, { status: 400 });
    folder = "/uploads/categories";
    name = () => key;
  } else if (purpose === "content") {
    folder = `/uploads/content/${new Date().toISOString().slice(0, 7)}`;
  } else if (purpose === "blog") {
    folder = "/uploads/blog";
  } else {
    return Response.json({ error: "purpose must be brand, category, content or blog." }, { status: 400 });
  }

  try {
    const out: { path: string; url: string }[] = [];
    for (const f of files) {
      const path = await uploadImage(f, folder, name ? name(f) : fileSlug(f.name));
      out.push({ path, url: imageKitUrl(path, 1200) });
    }
    return Response.json({ files: out }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    const status = e instanceof UploadError ? e.status : 500;
    return Response.json({ error: e instanceof Error ? e.message : "Upload failed." }, { status });
  }
}
