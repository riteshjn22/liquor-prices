"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";

// Jodit needs the browser (window/document), so it is loaded only on the client, only in the admin.
const JoditEditor = dynamic(() => import("jodit-react"), {
  ssr: false,
  loading: () => <div className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-muted">Loading editor…</div>,
});

/** Editor images: stored in ImageKit under /uploads/content/<year-month>/ (see /api/admin/upload). */
const UPLOAD_URL = "/api/admin/upload?purpose=content";
type UploadAnswer = { files?: { path: string; url: string }[]; error?: string };

/**
 * Full HTML editor (Jodit) used everywhere in the admin: brand content, page sections, law page, blog.
 * It keeps whatever HTML you write or paste (tables, divs, classes, styles, embeds…) and has a
 * source view. The server still cleans the HTML on save: scripts, event handlers and unknown
 * iframes are removed (see src/lib/rich-text.ts).
 * Remount with a different `key` to load another item.
 */
export function RichEditor({ value, onChange, minHeight = 260, images = false }: { value: string; onChange: (html: string) => void; minHeight?: number; images?: boolean }) {
  // Jodit owns the text while typing; feeding every change back in would move the cursor.
  const [initial] = useState(value);

  const config = useMemo(
    () => ({
      readonly: false,
      minHeight,
      height: "auto",
      toolbarAdaptive: false,
      toolbarSticky: false,
      placeholder: "Start writing, or switch to source view (<>) to paste HTML…",
      buttons: [
        "source",
        "|",
        "paragraph",
        "fontsize",
        "brush",
        "|",
        "bold",
        "italic",
        "underline",
        "strikethrough",
        "superscript",
        "subscript",
        "eraser",
        "|",
        "ul",
        "ol",
        "indent",
        "outdent",
        "align",
        "|",
        "link",
        ...(images ? ["image", "video"] : []),
        "table",
        "hr",
        "symbols",
        "|",
        "undo",
        "redo",
        "|",
        "fullsize",
        "preview",
      ],
      // Keep pasted HTML as it is (no "keep / clean?" dialog).
      askBeforePasteHTML: false,
      askBeforePasteFromWord: false,
      defaultActionOnPaste: "insert_as_html" as const,
      // Images go to ImageKit (Upload tab in the image dialog, drag and drop, paste) and are
      // inserted by address; no base64 blobs stored in the database.
      uploader: images
        ? {
            url: UPLOAD_URL,
            insertImageAsBase64URI: false,
            imagesExtensions: ["jpg", "jpeg", "png", "gif", "webp", "avif"],
            filesVariableName: () => "file",
            customUploadFunction: async (form: FormData) => {
              const res = await fetch(UPLOAD_URL, { method: "POST", body: form });
              const json = (await res.json().catch(() => ({}))) as UploadAnswer;
              if (!res.ok && !json.error) json.error = res.status === 413 ? "The image is too large (4 MB at most)." : `Upload failed (HTTP ${res.status}).`;
              return json as never;
            },
            isSuccess: (resp: unknown) => Array.isArray((resp as UploadAnswer).files),
            getMessage: (resp: unknown) => (resp as UploadAnswer).error || "Upload failed.",
            process: (resp: unknown) => {
              const files = (resp as UploadAnswer).files ?? [];
              return { files: files.map((f) => f.url), isImages: files.map(() => true), baseurl: "", path: "" };
            },
          }
        : { insertImageAsBase64URI: false },
      // Plain textarea for the source view, and no HTML beautifier: both would otherwise load scripts from a CDN.
      sourceEditor: "area" as const,
      beautifyHTML: false,
      cleanHTML: { removeEmptyElements: false, fillEmptyParagraph: false },
      link: { openInNewTabCheckbox: true, noFollowCheckbox: true },
      showCharsCounter: false,
      showWordsCounter: false,
      showXPathInStatusbar: false,
      disablePlugins: ["speech-recognize", "ai-assistant", "powered-by-jodit", "about"],
    }),
    [minHeight, images],
  );

  return (
    <div className="rich-editor overflow-hidden rounded-xl border border-line bg-white">
      <JoditEditor value={initial} config={config} onChange={(html: string) => onChange(isBlank(html) ? "" : html)} />
    </div>
  );
}

/** An empty Jodit editor still produces markup such as "<p><br></p>". */
function isBlank(html: string): boolean {
  return !/<(img|iframe|video|audio|table|hr)\b/i.test(html) && !html.replace(/<[^>]*>/g, "").replace(/&nbsp;| /g, " ").trim();
}
