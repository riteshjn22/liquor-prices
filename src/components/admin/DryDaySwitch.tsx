"use client";

import { useCallback, useEffect, useState } from "react";
import { getJson, Notice, sendJson } from "./api";

/** On: the dry-day pages work as usual. Off: every dry-day page shows "Coming soon". */
export function DryDaySwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await getJson<{ enabled: boolean; updatedAt: string | null }>("/api/admin/dry-days/switch");
      setEnabled(r.enabled);
      setUpdatedAt(r.updatedAt);
    } catch (e) {
      setMsg({ kind: "error", text: `Could not load the switch: ${(e as Error).message}` });
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    void load();
  }, [load]);

  const change = async (next: boolean) => {
    const question = next
      ? "Turn the Dry Days section on? The dry-day pages, the home page list and the sitemap entries come back straight away."
      : "Turn the Dry Days section off? /dry-days and every state page will show “Coming soon”, the home page hides its dry-day list, and the pages leave the sitemap. Your calendar is kept.";
    if (!window.confirm(question)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await sendJson<{ enabled: boolean; updatedAt: string }>("/api/admin/dry-days/switch", "POST", { enabled: next });
      setEnabled(r.enabled);
      setUpdatedAt(r.updatedAt);
      setMsg({ kind: "ok", text: r.enabled ? "Saved. The Dry Days section is live." : "Saved. Dry-day pages now show “Coming soon”." });
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Dry Days section</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">Switch the whole section off while you check the dates. The calendar below is kept either way.</p>
        </div>
        {enabled !== null && (
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${enabled ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
            {enabled ? "● On: live" : "● Off: coming soon"}
          </span>
        )}
      </div>

      {enabled === null && !msg && <p className="mt-3 text-sm text-muted">Loading…</p>}
      {enabled !== null && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Dry Days section">
          {[
            { value: true, title: "On", text: "The dry-day pages, the home page list and the sitemap entries work as usual." },
            { value: false, title: "Off (coming soon)", text: "/dry-days and every state page show “Coming soon” and are hidden from Google. The home page hides its dry-day list." },
          ].map((o) => {
            const active = enabled === o.value;
            return (
              <button
                key={String(o.value)}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={busy || active}
                onClick={() => change(o.value)}
                className={`rounded-xl border-2 p-3 text-left text-sm disabled:cursor-default ${active ? (o.value ? "border-green-600 bg-green-50" : "border-amber-500 bg-amber-50") : "border-line bg-white hover:border-link"}`}
              >
                <span className="block font-bold text-ink">
                  {active ? "◉" : "○"} {o.title}
                </span>
                <span className="mt-1 block text-muted">{o.text}</span>
              </button>
            );
          })}
        </div>
      )}
      {updatedAt && <p className="mt-2 text-xs text-muted">Last changed {new Date(updatedAt).toLocaleString("en-IN")}</p>}
      {msg && (
        <div className="mt-3">
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}
    </section>
  );
}
