"use client";

import { useCallback, useEffect, useState } from "react";
import { getJson, Notice, sendJson } from "./api";
import { ImageUpload } from "./ImageUpload";

type Row = { slug: string; name: string; emoji: string; image: string };

/** One image per liquor category, shown on the category tiles (home, /prices) and the category page. */
export function CategoryImages() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await getJson<{ categories: Row[] }>("/api/admin/categories")).categories);
    } catch (e) {
      setMsg({ kind: "error", text: `Could not load categories: ${(e as Error).message}` });
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    void load();
  }, [load]);

  const save = (slug: string) => async (image: string | null) => {
    await sendJson("/api/admin/categories", "POST", { slug, image });
    setRows((all) => all?.map((r) => (r.slug === slug ? { ...r, image: image ?? "" } : r)) ?? all);
    const name = rows?.find((r) => r.slug === slug)?.name ?? slug;
    setMsg({ kind: "ok", text: image ? `${name} image saved. The category tiles and the ${name} page now show it.` : `${name} image removed. The tiles show the emoji again.` });
  };

  const withImage = rows?.filter((r) => r.image).length ?? 0;

  return (
    <section className="card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Category images</h2>
        <button type="button" onClick={() => setOpen(!open)} className="text-sm font-semibold text-link hover:underline">
          {open ? "Hide" : `Show (${withImage} of ${rows?.length ?? 6} have an image)`}
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">
        Shown on the category tiles (home page and /prices) and at the top of each category page. Without an image the emoji is shown.
      </p>
      {open && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {!rows && !msg && <p className="text-sm text-muted">Loading…</p>}
          {rows?.map((r) => (
            <div key={r.slug} className="rounded-lg border border-line bg-white p-3">
              <ImageUpload
                purpose="category"
                uploadKey={r.slug}
                value={r.image}
                onSave={save(r.slug)}
                size={72}
                label={`${r.emoji} ${r.name}`}
                hint="Square, at least 300 × 300 px."
              />
            </div>
          ))}
        </div>
      )}
      {msg && (
        <div className="mt-3">
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}
    </section>
  );
}
