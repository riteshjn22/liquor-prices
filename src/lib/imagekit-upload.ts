import { imageKitEnabled } from "./imagekit";

/**
 * Uploads from the admin go straight to ImageKit with the private key. Server only: import this
 * from admin API routes, never from a component.
 * IMAGEKIT_UPLOAD_URL is only for testing against a local stand-in; leave it unset.
 */
const UPLOAD_URL = process.env.IMAGEKIT_UPLOAD_URL || "https://upload.imagekit.io/api/v1/files/upload";

/** Vercel refuses request bodies over 4.5 MB, so uploads stay under that. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Photos only: no SVG (it can carry scripts). */
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function uploadsConfigured(): boolean {
  return imageKitEnabled && !!process.env.IMAGEKIT_PRIVATE_KEY;
}

/** "Old Monk (750ml).JPG" -> "old-monk-750ml" */
export function fileSlug(name: string): string {
  return (
    name
      .replace(/\.[a-z0-9]+$/i, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "image"
  );
}

/**
 * Upload one image into an ImageKit folder and return its path ("/uploads/brands/rum/old-monk_x1y2.jpg").
 * ImageKit adds a short unique suffix, so a new upload never shows an old cached picture.
 */
export async function uploadImage(file: File, folder: string, baseName: string): Promise<string> {
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw new UploadError("Use a JPG, PNG, WebP, GIF or AVIF image.", 400);
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("The image is over 4 MB. Make it smaller and try again.", 413);
  if (!uploadsConfigured()) {
    throw new UploadError("Image upload is not set up: add IMAGEKIT_PRIVATE_KEY and NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT to the environment variables.", 503);
  }

  const form = new FormData();
  form.set("file", file, `${baseName}.${ext}`);
  form.set("fileName", `${baseName}.${ext}`);
  form.set("folder", folder);
  form.set("useUniqueFileName", "true");
  const auth = Buffer.from(`${process.env.IMAGEKIT_PRIVATE_KEY}:`).toString("base64");
  const res = await fetch(UPLOAD_URL, { method: "POST", headers: { Authorization: `Basic ${auth}` }, body: form });
  const json = (await res.json().catch(() => ({}))) as { filePath?: string; message?: string };
  if (!res.ok || !json.filePath) throw new UploadError(`ImageKit refused the upload: ${json.message || `HTTP ${res.status}`}`, 502);
  return json.filePath;
}

export class UploadError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** A stored image path we are willing to put on a page: "/folder/name.jpg", nothing else. */
export function isImagePath(v: unknown): v is string {
  return typeof v === "string" && v.length <= 300 && /^\/[A-Za-z0-9/_.\-]+\.[A-Za-z0-9]+$/.test(v) && !v.includes("..");
}
