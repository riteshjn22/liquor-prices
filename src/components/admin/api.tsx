import type { ReactNode } from "react";

/** Small fetch helpers for the admin screens. The browser re-sends the admin login automatically. */
export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

export async function sendJson<T>(url: string, method: "POST" | "DELETE", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

export type UploadPurpose = "brand" | "category" | "content" | "blog";

/** Send images to ImageKit through /api/admin/upload; returns their paths and resized URLs. */
export async function uploadImages(purpose: UploadPurpose, files: File[], key = ""): Promise<{ path: string; url: string }[]> {
  const body = new FormData();
  body.set("purpose", purpose);
  if (key) body.set("key", key);
  for (const f of files) body.append("file", f);
  const res = await fetch("/api/admin/upload", { method: "POST", body });
  const json = (await res.json().catch(() => ({}))) as { files?: { path: string; url: string }[]; error?: string };
  if (!res.ok || !json.files) throw new Error(json.error || (res.status === 413 ? "The image is too large (4 MB at most)." : `HTTP ${res.status}`));
  return json.files;
}

export function Notice({ kind, children }: { kind: "ok" | "error"; children: ReactNode }) {
  return <p className={`rounded-md px-3 py-2 text-sm ${kind === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>{children}</p>;
}
