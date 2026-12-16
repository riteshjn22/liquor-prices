"use client";

/**
 * Bulk brand image import for the Liquor Trends admin.
 *
 * Drop a folder (or pick files), and each image is:
 *   1. matched to a brand by its file name / category folder,
 *   2. turned into a square PNG with the white background made transparent (in the browser),
 *   3. uploaded with the same calls the single "Upload image" button uses:
 *        POST /api/admin/upload   FormData { purpose: "brand", key, file } -> { files: [{ path }] }
 *        POST /api/admin/brands   JSON { keys: [key], image: path }
 *
 * File naming that matches automatically (case and spaces don't matter):
 *   beer/bira-91.png        a "beer" folder with "bira-91.png" (or "Bira 91.jpg") inside
 *   beer__bira-91.png       category, two underscores (or two hyphens), then the brand
 *   bira-91.png             the brand alone, when only one category has that brand
 * Anything that doesn't match can be assigned from the dropdown on its row.
 *
 * "Add from links": paste lines of   brand | image link | credit
 *   e.g.  beer/kingfisher | https://upload.wikimedia.org/.../Kingfisher.jpg | Photo: Jane Doe, CC BY-SA 4.0, via Wikimedia Commons
 * The photo is downloaded in the browser (the site must allow it, as Wikimedia Commons does),
 * converted the same way, and listed for upload. Credits are collected so you can publish them.
 *
 * "Make placeholders": draws a plain bottle (shape by category) with the brand name underneath for every
 * brand that has no image yet. Placeholder files are saved as <slug>-placeholder.png, so the tool still
 * counts those brands as missing a photo and a real photo uploaded later replaces the placeholder.
 *
 * Usage: render <BulkBrandImages onDone={reloadBrands} /> in the Brands tab of the admin.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, DragEvent } from "react";
import { isPlaceholderImage } from "@/lib/imagekit";

type Brand = {
  key: string;
  name: string;
  category: string;
  image?: string;
};

type Status = "preparing" | "ready" | "uploading" | "done" | "error";

type Item = {
  id: string;
  path: string; // relative path as dropped, e.g. "beer/Bira 91.jpg"
  png: Blob | null;
  previewUrl: string;
  brandKey: string; // "" when not matched yet
  candidates: string[]; // brand keys when the name fits more than one category
  status: Status;
  message: string;
  source?: string; // link the photo came from
  credit?: string; // attribution line for that photo
  placeholder?: boolean; // drawn here, saved as <slug>-placeholder.png
};

const MAX_SIDE = 1000; // px, final PNG is at most 1000 x 1000
const WORK_SIDE = 1600; // px, photos are scaled to this before background removal
const MAX_BYTES = 3_900_000; // the upload route allows 4 MB
const WHITE_TOLERANCE = 22; // a pixel counts as background when every channel is >= 255 - this
const IMAGE_RE = /\.(jpe?g|png|webp|gif|avif)$/i;
const CATEGORY_ALIASES: Record<string, string> = {
  whiskey: "whisky",
  whiskies: "whisky",
  whiskys: "whisky",
  beers: "beer",
  wines: "wine",
  vodkas: "vodka",
  rums: "rum",
  brandies: "brandy",
};

/* ------------------------------------------------------------------ */
/* Name matching                                                       */
/* ------------------------------------------------------------------ */

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function categoryOf(folder: string): string {
  const s = slugify(folder);
  return CATEGORY_ALIASES[s] ?? s;
}

type Index = { byKey: Map<string, Brand>; bySlug: Map<string, string[]> };

function buildIndex(brands: Brand[]): Index {
  const byKey = new Map<string, Brand>();
  const bySlug = new Map<string, string[]>();
  const add = (slug: string, key: string) => {
    if (!slug) return;
    const list = bySlug.get(slug) ?? [];
    if (!list.includes(key)) list.push(key);
    bySlug.set(slug, list);
  };
  for (const b of brands) {
    byKey.set(b.key, b);
    add(b.key.split("/").pop() ?? "", b.key);
    add(slugify(b.name), b.key);
  }
  return { byKey, bySlug };
}

export function matchBrand(path: string, index: Index): { key: string; candidates: string[] } {
  const parts = path.split("/").filter(Boolean);
  const base = (parts[parts.length - 1] ?? "").replace(/\.[^.]+$/, "");
  const folder = parts.length > 1 ? categoryOf(parts[parts.length - 2]) : "";

  // "beer__bira-91" or "beer--bira-91"
  const split = base.match(/^(.+?)(?:__|--)(.+)$/);
  if (split) {
    const key = `${categoryOf(split[1])}/${slugify(split[2])}`;
    if (index.byKey.has(key)) return { key, candidates: [] };
  }

  const slug = slugify(base);

  // "beer/Bira 91.jpg"
  if (folder) {
    const key = `${folder}/${slug}`;
    if (index.byKey.has(key)) return { key, candidates: [] };
  }

  // "bira-91.png" when only one brand has that name
  const candidates = index.bySlug.get(slug) ?? [];
  if (folder) {
    const inFolder = candidates.filter((k) => k.startsWith(`${folder}/`));
    if (inFolder.length === 1) return { key: inFolder[0], candidates: [] };
  }
  if (candidates.length === 1) return { key: candidates[0], candidates: [] };
  return { key: "", candidates };
}

/* ------------------------------------------------------------------ */
/* Image processing                                                    */
/* ------------------------------------------------------------------ */

/** Makes the white background that touches the edges transparent. Returns false if the edges aren't mostly white. */
function removeEdgeBackground(img: ImageData): boolean {
  const { width: w, height: h, data } = img;
  const minAt = (i: number) => Math.min(data[i], data[i + 1], data[i + 2]);
  const isBg = (p: number) => {
    const i = p * 4;
    return data[i + 3] < 16 || minAt(i) >= 255 - WHITE_TOLERANCE;
  };

  // Only remove the background when most of the border is white (or already transparent).
  let borderBg = 0;
  let borderAll = 0;
  for (let x = 0; x < w; x++) {
    borderAll += 2;
    if (isBg(x)) borderBg++;
    if (isBg((h - 1) * w + x)) borderBg++;
  }
  for (let y = 1; y < h - 1; y++) {
    borderAll += 2;
    if (isBg(y * w)) borderBg++;
    if (isBg(y * w + w - 1)) borderBg++;
  }
  if (borderBg / borderAll < 0.6) return false;

  // Flood fill from every white edge pixel (4-connected), so white labels inside the bottle stay.
  const bg = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let top = 0;
  const push = (p: number) => {
    if (!bg[p] && isBg(p)) {
      bg[p] = 1;
      stack[top++] = p;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (top > 0) {
    const p = stack[--top];
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < w * (h - 1)) push(p + w);
  }

  // Clear the background, and soften light pixels right next to it so there is no white halo.
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (bg[p]) {
      data[i + 3] = 0;
      continue;
    }
    const x = p % w;
    const touches =
      (x > 0 && bg[p - 1]) || (x < w - 1 && bg[p + 1]) || (p >= w && bg[p - w]) || (p < w * (h - 1) && bg[p + w]);
    if (touches) {
      const m = minAt(i);
      if (m > 200) data[i + 3] = Math.min(data[i + 3], Math.round(((255 - m) * 255) / 55));
    }
  }
  return true;
}

function opaqueBox(img: ImageData) {
  const { width: w, height: h, data } = img;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w, h };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Any photo -> square PNG, white background made transparent, at most 1000 px and under 4 MB. */
export async function toBrandPng(file: File, removeWhite: boolean): Promise<Blob> {
  const src = await decode(file);
  const k0 = Math.min(1, WORK_SIDE / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * k0));
  const h = Math.max(1, Math.round(src.height * k0));
  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser can't process images.");
  ctx.drawImage(src, 0, 0, w, h);
  if ("close" in src && typeof src.close === "function") src.close();

  const pixels = ctx.getImageData(0, 0, w, h);
  if (removeWhite && removeEdgeBackground(pixels)) ctx.putImageData(pixels, 0, 0);
  const box = opaqueBox(pixels);

  const side = Math.ceil(Math.max(box.w, box.h) * 1.08); // 4% margin each side
  let out = Math.min(MAX_SIDE, side);
  for (let attempt = 0; attempt < 5; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const octx = canvas.getContext("2d");
    if (!octx) throw new Error("This browser can't process images.");
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    const k = out / side;
    const dw = box.w * k;
    const dh = box.h * k;
    octx.drawImage(work, box.x, box.y, box.w, box.h, (out - dw) / 2, (out - dh) / 2, dw, dh);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Couldn't make a PNG from this file.");
    if (blob.size <= MAX_BYTES) return blob;
    out = Math.round(out * 0.75);
  }
  throw new Error("Still over 4 MB after shrinking.");
}

/* ------------------------------------------------------------------ */
/* Placeholders                                                        */
/* ------------------------------------------------------------------ */

/** True when a saved image is one of the drawn placeholders, not a real photo. Shared with the site pages. */
const isPlaceholder = isPlaceholderImage;

type BottleShape = {
  color: string;
  edge: string;
  bodyW: number;
  bodyTop: number;
  neckW: number;
  neckTop: number;
  capH: number;
  radius: number;
  cap: string;
};

const BOTTLES: Record<string, BottleShape> = {
  whisky: { color: "#a0612a", edge: "#6b3d14", bodyW: 270, bodyTop: 330, neckW: 74, neckTop: 170, capH: 62, radius: 26, cap: "#2b2118" },
  rum: { color: "#6b3118", edge: "#3f1a0b", bodyW: 250, bodyTop: 350, neckW: 70, neckTop: 160, capH: 60, radius: 60, cap: "#1f1a17" },
  brandy: { color: "#b5522a", edge: "#7a3214", bodyW: 300, bodyTop: 380, neckW: 70, neckTop: 190, capH: 58, radius: 110, cap: "#3a1d10" },
  vodka: { color: "#dde8ee", edge: "#8ea4b1", bodyW: 190, bodyTop: 300, neckW: 64, neckTop: 120, capH: 56, radius: 22, cap: "#58707e" },
  beer: { color: "#7d4a12", edge: "#4d2c08", bodyW: 170, bodyTop: 420, neckW: 58, neckTop: 170, capH: 34, radius: 22, cap: "#b8a26a" },
  wine: { color: "#4a1020", edge: "#2a0711", bodyW: 190, bodyTop: 390, neckW: 58, neckTop: 110, capH: 120, radius: 20, cap: "#8c6b2e" },
};

function wrapName(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxW || !line) line = test;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length <= maxLines ? lines : [];
}

/** Draws a 1000 x 1000 placeholder: a plain bottle for the category (blank label) with the brand name below. */
export async function makePlaceholderPng(name: string, category: string): Promise<Blob> {
  const S = 1000;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw images.");
  const b = BOTTLES[category] ?? BOTTLES.whisky;
  const cx = S / 2;
  const bottom = 740;
  const halfB = b.bodyW / 2;
  const halfN = b.neckW / 2;
  const shoulder = Math.min(140, (b.bodyTop - b.neckTop) * 0.55);
  const r = Math.min(b.radius, halfB);

  // bottle outline
  const path = new Path2D();
  path.moveTo(cx - halfN, b.neckTop);
  path.lineTo(cx - halfN, b.bodyTop - shoulder);
  path.bezierCurveTo(cx - halfN, b.bodyTop - shoulder * 0.35, cx - halfB, b.bodyTop - shoulder * 0.45, cx - halfB, b.bodyTop);
  path.lineTo(cx - halfB, bottom - r);
  path.quadraticCurveTo(cx - halfB, bottom, cx - halfB + r, bottom);
  path.lineTo(cx + halfB - r, bottom);
  path.quadraticCurveTo(cx + halfB, bottom, cx + halfB, bottom - r);
  path.lineTo(cx + halfB, b.bodyTop);
  path.bezierCurveTo(cx + halfB, b.bodyTop - shoulder * 0.45, cx + halfN, b.bodyTop - shoulder * 0.35, cx + halfN, b.bodyTop - shoulder);
  path.lineTo(cx + halfN, b.neckTop);
  path.closePath();

  // soft shadow on the ground
  ctx.fillStyle = "rgba(0,0,0,0.08)";
  ctx.beginPath();
  ctx.ellipse(cx, bottom + 6, halfB * 1.05, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(cx - halfB, 0, cx + halfB, 0);
  grad.addColorStop(0, b.edge);
  grad.addColorStop(0.35, b.color);
  grad.addColorStop(0.7, b.color);
  grad.addColorStop(1, b.edge);
  ctx.fillStyle = grad;
  ctx.fill(path);
  ctx.lineWidth = 4;
  ctx.strokeStyle = b.edge;
  ctx.stroke(path);

  // glass highlight
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(cx - halfB + b.bodyW * 0.14, b.bodyTop - shoulder * 0.6, b.bodyW * 0.07, bottom - b.bodyTop + shoulder * 0.4);
  ctx.restore();

  // cap
  ctx.fillStyle = b.cap;
  ctx.beginPath();
  ctx.roundRect(cx - halfN - 6, b.neckTop - 10, b.neckW + 12, b.capH, 8);
  ctx.fill();

  // blank label (deliberately no text, so it is not mistaken for the real label)
  const labelW = b.bodyW * 0.8;
  const labelTop = b.bodyTop + (bottom - b.bodyTop) * 0.22;
  const labelH = (bottom - b.bodyTop) * 0.42;
  ctx.fillStyle = "#f4ede0";
  ctx.strokeStyle = "rgba(0,0,0,0.15)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx - labelW / 2, labelTop, labelW, labelH, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(cx - labelW * 0.3, labelTop + labelH * 0.35, labelW * 0.6, 10);
  ctx.fillRect(cx - labelW * 0.2, labelTop + labelH * 0.55, labelW * 0.4, 8);

  // brand name under the bottle
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#1f2937";
  const fontFor = (px: number) => `700 ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  let size = 88;
  let lines: string[] = [];
  // one line if it fits at 56 px or more, otherwise two lines at up to 64 px
  for (size = 88; size >= 56; size -= 4) {
    ctx.font = fontFor(size);
    lines = wrapName(ctx, name, 900, 1);
    if (lines.length) break;
  }
  if (!lines.length) {
    for (size = 64; size >= 36; size -= 4) {
      ctx.font = fontFor(size);
      lines = wrapName(ctx, name, 900, 2);
      if (lines.length) break;
    }
  }
  if (!lines.length) {
    size = 36;
    ctx.font = fontFor(size);
    lines = [name];
  }
  const lineH = size * 1.1;
  const first = 770 + size * 0.9;
  lines.forEach((l, i) => ctx.fillText(l, cx, first + i * lineH, 920));
  ctx.font = `500 30px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = "#6b7280";
  ctx.fillText("Bottle photo coming soon", cx, first + (lines.length - 1) * lineH + 46);

  const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't make a PNG.");
  return blob;
}

/* ------------------------------------------------------------------ */
/* Files from a drop or a picker                                       */
/* ------------------------------------------------------------------ */

type Picked = { file: File; path: string };

async function readEntry(entry: FileSystemEntry, prefix: string, out: Picked[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    out.push({ file, path: prefix + file.name });
    return;
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (batch.length === 0) break;
      for (const child of batch) await readEntry(child, `${prefix}${entry.name}/`, out);
    }
  }
}

/** The file name at the end of a link, decoded. Never throws, even for a stray "%". */
function linkFileName(link: string): string {
  const last = link.split(/[?#]/)[0].split("/").pop() || link;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

/** Downloads an image link in the browser. Only works for sites that allow it (CORS), such as Wikimedia Commons. */
async function fileFromLink(link: string): Promise<File> {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    throw new Error("Not a valid link.");
  }
  if (url.protocol !== "https:") throw new Error("Use an https link.");
  let res: Response;
  try {
    res = await fetch(url.toString(), { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
  } catch {
    throw new Error("That site doesn't allow loading its images here. Use a Wikimedia Commons file link.");
  }
  if (!res.ok) throw new Error(`Couldn't download the image (HTTP ${res.status}).`);
  const blob = await res.blob();
  if (!blob.type.startsWith("image/")) throw new Error("That link isn't an image.");
  if (blob.size > 25_000_000) throw new Error("That image is over 25 MB.");
  const name = linkFileName(url.pathname) || "image";
  return new File([blob], name, { type: blob.type });
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

async function fetchBrands(): Promise<Brand[]> {
  const res = await fetch("/api/admin/brands", { cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return (json.brands ?? []) as Brand[];
}

async function uploadBrandImage(brandKey: string, png: Blob, placeholder = false): Promise<string> {
  const form = new FormData();
  form.set("purpose", "brand");
  form.set("key", brandKey);
  const slug = brandKey.split("/").pop() || "brand";
  form.append("file", new File([png], `${slug}${placeholder ? "-placeholder" : ""}.png`, { type: "image/png" }));
  const up = await fetch("/api/admin/upload", { method: "POST", body: form });
  const upJson = await up.json().catch(() => ({}));
  const path: string | undefined = upJson.files?.[0]?.path;
  if (!up.ok || !path) {
    throw new Error(upJson.error || (up.status === 413 ? "The image is too large (4 MB at most)." : `Upload failed: HTTP ${up.status}`));
  }
  const save = await fetch("/api/admin/brands", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keys: [brandKey], image: path }),
  });
  const saveJson = await save.json().catch(() => ({}));
  if (!save.ok) throw new Error(saveJson.error || `Saving failed: HTTP ${save.status}`);
  return path;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

const CHECKER: CSSProperties = {
  backgroundImage: "conic-gradient(#e5e7eb 25%, #fff 0 50%, #e5e7eb 0 75%, #fff 0)",
  backgroundSize: "12px 12px",
};

export default function BulkBrandImages({ onDone }: { onDone?: () => void }) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loadError, setLoadError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [removeWhite, setRemoveWhite] = useState(true);
  const [skipExisting, setSkipExisting] = useState(true);
  const [busy, setBusy] = useState<"" | "preparing" | "uploading">("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [dragOver, setDragOver] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState("");
  const folderInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  const reload = useCallback(() => {
    fetchBrands()
      .then((b) => {
        setBrands(b);
        setLoadError("");
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  useEffect(reload, [reload]);
  useEffect(() => {
    folderInput.current?.setAttribute("webkitdirectory", "");
    folderInput.current?.setAttribute("directory", "");
  }, []);
  useEffect(() => () => itemsRef.current.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl)), []);

  const index = useMemo(() => buildIndex(brands), [brands]);
  const grouped = useMemo(() => {
    const g = new Map<string, Brand[]>();
    for (const b of [...brands].sort((a, z) => a.name.localeCompare(z.name))) {
      g.set(b.category, [...(g.get(b.category) ?? []), b]);
    }
    return [...g.entries()].sort(([a], [z]) => a.localeCompare(z));
  }, [brands]);

  const keyCounts = useMemo(() => {
    const c = new Map<string, number>();
    for (const i of items) if (i.brandKey && i.status !== "done") c.set(i.brandKey, (c.get(i.brandKey) ?? 0) + 1);
    return c;
  }, [items]);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const addFiles = useCallback(
    async (picked: Picked[]) => {
      const images = picked.filter((p) => IMAGE_RE.test(p.file.name) && !p.file.name.startsWith("."));
      if (images.length === 0) return;
      const fresh: Item[] = images.map((p, n) => {
        const m = matchBrand(p.path, index);
        return {
          id: `${Date.now()}-${n}-${p.path}`,
          path: p.path,
          png: null,
          previewUrl: "",
          brandKey: m.key,
          candidates: m.candidates,
          status: "preparing",
          message: "",
        };
      });
      setItems((list) => [...list, ...fresh]);
      setBusy("preparing");
      setProgress({ done: 0, total: fresh.length });
      for (let n = 0; n < fresh.length; n++) {
        try {
          const png = await toBrandPng(images[n].file, removeWhite);
          update(fresh[n].id, { png, previewUrl: URL.createObjectURL(png), status: "ready" });
        } catch (e) {
          update(fresh[n].id, { status: "error", message: (e as Error).message });
        }
        setProgress({ done: n + 1, total: fresh.length });
      }
      setBusy("");
    },
    [index, removeWhite],
  );

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    // Entries must be read before the first await, while the drop data is still available.
    const entries = Array.from(e.dataTransfer.items)
      .map((i) => i.webkitGetAsEntry?.())
      .filter((x): x is FileSystemEntry => !!x);
    const loose = Array.from(e.dataTransfer.files).map((file) => ({ file, path: file.name }));
    (async () => {
      if (entries.length === 0) return addFiles(loose);
      const out: Picked[] = [];
      for (const entry of entries) await readEntry(entry, "", out);
      return addFiles(out);
    })().catch((err: Error) => setLoadError(err.message));
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    addFiles(files.map((file) => ({ file, path: file.webkitRelativePath || file.name })));
  };

  const addLinks = async () => {
    setLinkError("");
    const lines = linkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    if (lines.length === 0) return;
    const bad: string[] = [];
    const parsed = lines.map((line, n) => {
      const [brand = "", link = "", ...rest] = line.split("|").map((x) => x.trim());
      const m = matchBrand(brand, index);
      if (!link) bad.push(`Line ${n + 1}: no image link`);
      return { brand, link, credit: rest.join(" | "), key: m.key, candidates: m.candidates };
    });
    if (bad.length) return setLinkError(bad.join(" · "));
    const fresh: Item[] = parsed.map((p, n) => ({
      id: `${Date.now()}-link-${n}`,
      path: p.brand,
      png: null,
      previewUrl: "",
      brandKey: p.key,
      candidates: p.candidates,
      status: "preparing",
      message: "",
      source: p.link,
      credit: p.credit,
    }));
    setItems((list) => [...list, ...fresh]);
    setLinkText("");
    setBusy("preparing");
    setProgress({ done: 0, total: fresh.length });
    let done = 0;
    const queueLinks = fresh.map((item, n) => ({ item, link: parsed[n].link }));
    const worker = async () => {
      for (;;) {
        const next = queueLinks.shift();
        if (!next) return;
        try {
          const file = await fileFromLink(next.link);
          const png = await toBrandPng(file, removeWhite);
          update(next.item.id, { png, previewUrl: URL.createObjectURL(png), status: "ready" });
        } catch (e) {
          update(next.item.id, { status: "error", message: (e as Error).message });
        }
        done++;
        setProgress({ done, total: fresh.length });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy("");
  };

  const credits = items
    .filter((i) => i.status === "done" && i.credit)
    .map((i) => `${index.byKey.get(i.brandKey)?.name ?? i.brandKey}: ${i.credit}${i.source ? ` (${i.source})` : ""}`);

  const currentImage = (key: string) => index.byKey.get(key)?.image || "";
  const existing = (key: string) => {
    const img = currentImage(key);
    return !!img && !isPlaceholder(img);
  };

  const makePlaceholders = async () => {
    const queued = new Set(items.filter((i) => i.status !== "error").map((i) => i.brandKey));
    const targets = brands.filter((b) => !b.image && !queued.has(b.key));
    if (targets.length === 0) return;
    const fresh: Item[] = targets.map((b, n) => ({
      id: `${Date.now()}-ph-${n}`,
      path: `${b.name} (placeholder)`,
      png: null,
      previewUrl: "",
      brandKey: b.key,
      candidates: [],
      status: "preparing",
      message: "",
      placeholder: true,
    }));
    setItems((list) => [...list, ...fresh]);
    setBusy("preparing");
    setProgress({ done: 0, total: fresh.length });
    for (let n = 0; n < fresh.length; n++) {
      try {
        const png = await makePlaceholderPng(targets[n].name, targets[n].category);
        update(fresh[n].id, { png, previewUrl: URL.createObjectURL(png), status: "ready" });
      } catch (e) {
        update(fresh[n].id, { status: "error", message: (e as Error).message });
      }
      setProgress({ done: n + 1, total: fresh.length });
    }
    setBusy("");
  };
  const blockedReason = (i: Item): string => {
    if (!i.brandKey) return i.candidates.length > 1 ? "Pick which brand" : "No brand matched";
    if ((keyCounts.get(i.brandKey) ?? 0) > 1) return "Two files for this brand";
    if (i.placeholder && currentImage(i.brandKey)) return "Brand already has an image";
    if (skipExisting && existing(i.brandKey)) return "Brand already has an image";
    return "";
  };
  const queue = items.filter((i) => i.status === "ready" && i.png && !blockedReason(i));

  const uploadAll = async () => {
    const todo = [...queue];
    const total = todo.length;
    if (total === 0) return;
    setBusy("uploading");
    setProgress({ done: 0, total });
    let done = 0;
    const worker = async () => {
      for (;;) {
        const item = todo.shift();
        if (!item) return;
        update(item.id, { status: "uploading", message: "" });
        try {
          await uploadBrandImage(item.brandKey, item.png as Blob, !!item.placeholder);
          update(item.id, { status: "done", message: "Saved" });
        } catch (e) {
          update(item.id, { status: "error", message: (e as Error).message });
        }
        done++;
        setProgress({ done, total });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy("");
    reload();
    onDone?.();
  };

  const removeItem = (id: string) =>
    setItems((list) => {
      const gone = list.find((i) => i.id === id);
      if (gone?.previewUrl) URL.revokeObjectURL(gone.previewUrl);
      return list.filter((i) => i.id !== id);
    });

  const clearAll = () => {
    items.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl));
    setItems([]);
  };

  const downloadChecklist = () => {
    const missing = brands.filter((b) => !b.image || isPlaceholder(b.image));
    const csvCell = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = [
      ["brand", "category", "key", "file name to use"],
      ...missing.map((b) => [b.name, b.category, b.key, `${b.category}/${b.key.split("/").pop()}.png`]),
    ];
    const blob = new Blob([rows.map((r) => r.map(csvCell).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "brands-without-image.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const withImage = brands.filter((b) => b.image && !isPlaceholder(b.image)).length;
  const withPlaceholder = brands.filter((b) => isPlaceholder(b.image)).length;
  const noImage = brands.filter((b) => !b.image).length;
  const finished = items.filter((i) => i.status === "done").length;
  const failed = items.filter((i) => i.status === "error").length;

  return (
    <section className="card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Bulk brand images</h2>
        <span className="text-sm text-muted">
          {withImage} of {brands.length} brands have a photo
          {withPlaceholder ? ` · ${withPlaceholder} placeholders` : ""}
          {" · "}
          <button type="button" onClick={downloadChecklist} className="text-link hover:underline">
            Download list of brands without a photo
          </button>
        </span>
      </div>
      <p className="mt-1 text-xs text-muted">
        Drop a folder of bottle photos. Name them like <b>beer/bira-91.jpg</b> (a folder per category),{" "}
        <b>beer__bira-91.jpg</b>, or just <b>bira-91.jpg</b> when only one category has that brand. Each one becomes a
        square PNG, up to 1000 px, and is saved to its brand.
      </p>

      {loadError && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{loadError}</p>}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`mt-3 grid place-items-center rounded-lg border-2 border-dashed px-4 py-8 text-center text-sm ${
          dragOver ? "border-navy bg-tile" : "border-line"
        }`}
      >
        <p className="font-semibold">Drop a folder or images here</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => folderInput.current?.click()}
            disabled={!!busy || brands.length === 0}
            className="rounded-lg bg-navy px-3 py-1.5 font-semibold text-white disabled:opacity-40"
          >
            Choose folder
          </button>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={!!busy || brands.length === 0}
            className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold text-ink disabled:opacity-40"
          >
            Choose images
          </button>
        </div>
        <input ref={folderInput} type="file" multiple className="hidden" onChange={onPick} />
        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="hidden"
          onChange={onPick}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={removeWhite} onChange={(e) => setRemoveWhite(e.target.checked)} />
          Make a white background transparent (applies to images added after this)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={skipExisting} onChange={(e) => setSkipExisting(e.target.checked)} />
          Skip brands that already have an image
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          onClick={makePlaceholders}
          disabled={!!busy || noImage === 0}
          className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold text-ink disabled:opacity-40"
        >
          Make placeholders for {noImage} brand{noImage === 1 ? "" : "s"} without an image
        </button>
        <span className="text-xs text-muted">
          A plain bottle for the category with the brand name underneath. A real photo uploaded later replaces it.
        </span>
      </div>

      <details className="mt-3 rounded-lg border border-line p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Add from links</summary>
        <p className="mt-2 text-xs text-muted">
          One per line: <b>brand | image link | credit</b>. The brand can be its key (<b>beer/kingfisher</b>) or name.
          The link must allow downloads from other sites, as Wikimedia Commons file links do
          (upload.wikimedia.org/…). Lines starting with # are ignored.
        </p>
        <textarea
          value={linkText}
          onChange={(e) => setLinkText(e.target.value)}
          rows={6}
          spellCheck={false}
          placeholder="beer/kingfisher | https://upload.wikimedia.org/wikipedia/commons/… | Photo: Name, CC BY-SA 4.0, via Wikimedia Commons"
          className="mt-2 w-full rounded border border-line bg-white p-2 font-mono text-xs"
        />
        {linkError && <p className="mt-1 text-xs text-red-700">{linkError}</p>}
        <button
          type="button"
          onClick={addLinks}
          disabled={!!busy || brands.length === 0 || !linkText.trim()}
          className="mt-2 rounded-lg bg-navy px-3 py-1.5 font-semibold text-white disabled:opacity-40"
        >
          Fetch images
        </button>
      </details>

      {items.length > 0 && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={uploadAll}
              disabled={!!busy || queue.length === 0}
              className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {busy === "uploading" ? "Uploading…" : `Upload ${queue.length} image${queue.length === 1 ? "" : "s"}`}
            </button>
            <button
              type="button"
              onClick={clearAll}
              disabled={!!busy}
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-ink disabled:opacity-40"
            >
              Clear list
            </button>
            <span className="text-sm text-muted">
              {busy
                ? `${busy === "preparing" ? "Preparing" : "Uploading"} ${progress.done} of ${progress.total}`
                : `${items.length} files · ${finished} saved${failed ? ` · ${failed} failed` : ""}`}
            </span>
          </div>

          <div className="mt-3 max-h-[60vh] overflow-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-tile text-left">
                <tr>
                  <th className="px-2 py-1.5">Image</th>
                  <th className="px-2 py-1.5">File</th>
                  <th className="px-2 py-1.5">Brand</th>
                  <th className="px-2 py-1.5">Status</th>
                  <th className="px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const reason = i.status === "ready" ? blockedReason(i) : "";
                  return (
                    <tr key={i.id} className="border-t border-line align-middle">
                      <td className="px-2 py-1.5">
                        <div className="h-14 w-14 overflow-hidden rounded border border-line" style={CHECKER}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a blob, not a site image */}
                          {i.previewUrl && <img src={i.previewUrl} alt="" className="h-full w-full object-contain" />}
                        </div>
                      </td>
                      <td className="max-w-[14rem] px-2 py-1.5">
                        <div className="truncate" title={i.source || i.path}>
                          {i.source ? linkFileName(i.source) : i.path}
                        </div>
                        {i.credit && (
                          <div className="truncate text-xs text-muted" title={i.credit}>
                            {i.credit}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={i.brandKey}
                          disabled={i.status === "uploading" || i.status === "done"}
                          onChange={(e) => update(i.id, { brandKey: e.target.value })}
                          className="max-w-[15rem] rounded border border-line bg-white px-1 py-1"
                        >
                          <option value="">— choose a brand —</option>
                          {grouped.map(([cat, list]) => (
                            <optgroup key={cat} label={cat}>
                              {list.map((b) => (
                                <option key={b.key} value={b.key}>
                                  {b.name}
                                  {b.image ? (isPlaceholder(b.image) ? " (placeholder)" : " (has image)") : ""}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        {!i.brandKey && i.candidates.length > 1 && (
                          <p className="mt-0.5 text-xs text-muted">Fits: {i.candidates.join(", ")}</p>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        {i.status === "preparing" && <span className="text-muted">Preparing…</span>}
                        {i.status === "uploading" && <span className="text-muted">Uploading…</span>}
                        {i.status === "done" && <span className="text-green-700">Saved</span>}
                        {i.status === "error" && <span className="text-red-700">{i.message}</span>}
                        {i.status === "ready" &&
                          (reason ? (
                            <span className="text-amber-700">{reason}</span>
                          ) : (
                            <span className="text-ink">
                              Ready
                              {existing(i.brandKey)
                                ? " (replaces current image)"
                                : currentImage(i.brandKey)
                                  ? " (replaces placeholder)"
                                  : ""}
                            </span>
                          ))}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {i.status !== "uploading" && (
                          <button
                            type="button"
                            onClick={() => removeItem(i.id)}
                            disabled={!!busy}
                            className="text-xs text-red-700 hover:underline disabled:opacity-40"
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {credits.length > 0 && (
            <div className="mt-3 rounded-lg border border-line bg-tile p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <b>Photo credits for the images just saved ({credits.length})</b>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(credits.join("\n"))}
                  className="text-link hover:underline"
                >
                  Copy
                </button>
              </div>
              <p className="mt-1 text-xs text-muted">
                Freely licensed photos (CC BY, CC BY-SA) must credit the author and licence. Add these to an image
                credits page or to each brand page.
              </p>
              <textarea readOnly value={credits.join("\n")} rows={Math.min(8, credits.length + 1)} className="mt-2 w-full rounded border border-line bg-white p-2 font-mono text-xs" />
            </div>
          )}
        </>
      )}
    </section>
  );
}
