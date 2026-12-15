"use client";

import { useCallback, useEffect, useState } from "react";
import { NAME_LIMITS, splitSiteName } from "@/lib/config";
import { getJson, Notice, sendJson } from "./api";

type Branding = { name: string; tagline: string; updatedAt: string | null; defaults: { name: string; tagline: string } };

/** Site name and tagline: shown in the header, footer, page titles, share previews and search results. */
export function SiteBrandingEditor() {
  const [data, setData] = useState<Branding | null>(null);
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await getJson<Branding>("/api/admin/branding");
      setData(r);
      setName(r.name);
      setTagline(r.tagline);
    } catch (e) {
      setMsg({ kind: "error", text: `Could not load the site name: ${(e as Error).message}` });
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    void load();
  }, [load]);

  const shownName = name.trim() || data?.defaults.name || "";
  const shownTagline = tagline.trim() || data?.defaults.tagline || "";
  const [first, rest] = splitSiteName(shownName);
  const dirty = !!data && (name.trim() !== data.name || tagline.trim() !== data.tagline);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await sendJson<{ name: string; tagline: string; updatedAt: string }>("/api/admin/branding", "POST", { name, tagline });
      setData((d) => (d ? { ...d, name: r.name, tagline: r.tagline, updatedAt: r.updatedAt } : d));
      setName(r.name);
      setTagline(r.tagline);
      setMsg({ kind: "ok", text: "Saved. The header, footer, page titles and share previews now use this name." });
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2 className="text-lg font-bold">Site name</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Shown in the header and footer, at the end of every page title (e.g. “Old Monk Price in India | {shownName}”), in share previews and in Google results.
        The first word shows in white and the rest in gold. Leave a box empty to use the default.
      </p>

      {!data && !msg && <p className="mt-3 text-sm text-muted">Loading…</p>}
      {data && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Site name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={NAME_LIMITS.name}
                placeholder={data.defaults.name}
                className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-semibold">
              Tagline <span className="font-normal text-muted">(under the name in the header)</span>
              <input
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                maxLength={NAME_LIMITS.tagline}
                placeholder={data.defaults.tagline}
                className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </label>
          </div>

          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Preview</p>
          <div className="bg-navy-gradient mt-1 rounded-xl px-5 py-4 text-white">
            <span className="block text-2xl font-extrabold tracking-tight sm:text-[30px]">
              {first} {rest && <span className="text-gold">{rest}</span>}
            </span>
            <span className="block text-xs text-slate-200 sm:text-sm">{shownTagline}</span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || !dirty} onClick={save} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              {busy ? "Saving…" : "Save site name"}
            </button>
            {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
            {data.updatedAt && !dirty && <span className="text-xs text-muted">Last changed {new Date(data.updatedAt).toLocaleString("en-IN")}</span>}
          </div>
        </>
      )}
      {msg && (
        <div className="mt-3">
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}
    </section>
  );
}
