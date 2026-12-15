"use client";

import { useRef, useState } from "react";
import { imageKitEnabled, imageKitUrl } from "@/lib/imagekit";
import { uploadImages, type UploadPurpose } from "./api";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * One image stored as an ImageKit path: preview, Upload / Replace and Remove.
 * `onSave` stores the new path (or null) and throws to show an error.
 */
export function ImageUpload({
  purpose,
  uploadKey = "",
  value,
  onSave,
  label = "Image",
  hint,
  size = 96,
}: {
  purpose: UploadPurpose;
  uploadKey?: string;
  value: string;
  onSave: (path: string | null) => Promise<void>;
  label?: string;
  hint?: string;
  size?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (file.size > MAX_BYTES) return setError("The image is over 4 MB. Make it smaller and try again.");
    setBusy("upload");
    setError(null);
    try {
      const [up] = await uploadImages(purpose, [file], uploadKey);
      await onSave(up.path);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!window.confirm("Remove this image? The page goes back to the default picture. The file stays in ImageKit.")) return;
    setBusy("remove");
    setError(null);
    try {
      await onSave(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white" style={{ width: size, height: size }}>
        {value && imageKitEnabled ? (
          // eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes
          <img src={imageKitUrl(value, size * 2, size * 2)} alt="" width={size} height={size} className="h-full w-full object-contain" />
        ) : (
          <span className="px-2 text-center text-xs text-muted">{value ? "Saved" : "No image"}</span>
        )}
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{label}</p>
        {hint && <p className="text-xs text-muted">{hint}</p>}
        {value && <p className="truncate text-xs text-muted" title={value}>{value}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <button type="button" disabled={busy !== null} onClick={() => input.current?.click()} className="rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">
            {busy === "upload" ? "Uploading…" : value ? "Replace image" : "Upload image"}
          </button>
          {value && (
            <button type="button" disabled={busy !== null} onClick={remove} className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold text-ink disabled:opacity-40">
              {busy === "remove" ? "Removing…" : "Remove"}
            </button>
          )}
        </div>
        {error && <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      </div>
    </div>
  );
}
