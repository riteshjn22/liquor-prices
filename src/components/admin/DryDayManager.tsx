"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CLOSED_LABELS, DEFAULT_AREAS, DEFAULT_TIMING, DRY_DAY_STATES, DRY_DAY_YEARS, KIND_LABELS, STATUS_LABELS, weekday } from "@/lib/dry-days";
import type { DryDay, DryDayClosed, DryDayKind, DryDayStatus } from "@/lib/types";
import { getJson, Notice, sendJson } from "./api";
import { DryDaySwitch } from "./DryDaySwitch";

type ListResponse = { entries: DryDay[]; years: number[]; missingStarter: number };
type Msg = { kind: "ok" | "error"; text: string } | null;

const STATE_NAME = new Map(DRY_DAY_STATES.map((s) => [s.slug, s.name]));
const SALE_STATES = DRY_DAY_STATES.filter((s) => !s.prohibition);

/** Admin → Dry Days: manage the dry-day calendar for each state, year by year. */
export function DryDayManager() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [year, setYear] = useState<string>(String(DRY_DAY_YEARS[DRY_DAY_YEARS.length - 1]));
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | DryDayStatus | "hidden">("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<DryDay | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(async () => {
    try {
      setData(await getJson<ListResponse>("/api/admin/dry-days"));
    } catch (e) {
      setMsg({ kind: "error", text: `Could not load dry days: ${(e as Error).message}` });
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (data?.entries ?? []).filter(
      (e) =>
        (!year || e.date.startsWith(`${year}-`)) &&
        (!state || e.state === state) &&
        (!status || (status === "hidden" ? !e.published : e.status === status)) &&
        words.every((w) => `${e.occasion} ${STATE_NAME.get(e.state)} ${e.areas} ${e.date}`.toLowerCase().includes(w)),
    );
  }, [data, year, state, status, q]);

  const yearCount = (y: number) => data?.entries.filter((e) => e.date.startsWith(`${y}-`)).length ?? 0;
  const allShownSelected = shown.length > 0 && shown.every((e) => selected.has(e.id));

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      const text = await action();
      setMsg({ kind: "ok", text });
      await load();
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const loadStarter = () =>
    run(async () => {
      const r = await sendJson<{ inserted: number; kept: number }>("/api/admin/dry-days/seed", "POST");
      return r.inserted ? `Added ${r.inserted} dry days from the starter calendar. ${r.kept ? `${r.kept} already there were kept as they are.` : ""}` : "Everything in the starter calendar is already loaded.";
    });

  const setPublished = (ids: string[], published: boolean) =>
    run(async () => {
      const r = await sendJson<{ updated: number }>("/api/admin/dry-days", "POST", { ids, published });
      return `${published ? "Shown" : "Hidden"}: ${r.updated} entr${r.updated === 1 ? "y" : "ies"}.`;
    });

  const remove = (ids: string[]) => {
    if (!window.confirm(`Delete ${ids.length} dry day${ids.length === 1 ? "" : "s"}? This cannot be undone (you can add them again, or reload the starter calendar).`)) return;
    void run(async () => {
      const r = await sendJson<{ deleted: number }>("/api/admin/dry-days", "DELETE", { ids });
      setSelected(new Set());
      return `Deleted ${r.deleted}.`;
    });
  };

  return (
    <>
      <DryDaySwitch />
      <section className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Dry days calendar</h2>
          <a href="/dry-days" target="_blank" rel="noopener" className="text-sm text-link hover:underline">
            View on site ↗
          </a>
        </div>
        <p className="mt-1 text-sm text-muted">
          One entry per state and date. Entries marked <b>Expected</b> show a “check locally” note on the site; switch them to <b>Confirmed</b> once you have
          seen the state&apos;s excise order. Changes are live immediately.
        </p>

        {data && data.missingStarter > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <span>
              <b>Starter calendar 2026–2027:</b> {data.missingStarter} entries not loaded yet (national days for every state, plus festival dry days for Delhi,
              Tamil Nadu, Maharashtra, Telangana and Kerala). Your own entries are never overwritten.
            </span>
            <button type="button" disabled={busy} onClick={loadStarter} className="rounded-lg bg-gold px-3 py-1.5 font-bold text-navy disabled:opacity-40">
              Load starter calendar
            </button>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Year">
          {[...(data?.years ?? [2026, 2027]).map(String), ""].map((y) => (
            <button
              key={y || "all"}
              type="button"
              role="tab"
              aria-selected={year === y}
              onClick={() => {
                setYear(y);
                setSelected(new Set());
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${year === y ? "bg-navy text-white" : "bg-white text-ink ring-1 ring-line hover:ring-link"}`}
            >
              {y || "All years"}
              {y && data ? <span className="ml-1 opacity-70">({yearCount(Number(y))})</span> : null}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-3">
          <select value={state} onChange={(e) => setState(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm" aria-label="State">
            <option value="">All states</option>
            {DRY_DAY_STATES.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
                {s.prohibition ? " (prohibition)" : ""}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="rounded-lg border border-line px-2 py-1.5 text-sm" aria-label="Status">
            <option value="">Any status</option>
            <option value="confirmed">Confirmed only</option>
            <option value="expected">Expected only</option>
            <option value="hidden">Hidden from site</option>
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, e.g. holi" className="w-48 rounded-lg border border-line px-3 py-1.5 text-sm" />
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing("new")} className="rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white">
              + Add dry day
            </button>
            <a href={`/api/admin/dry-days/excel${year ? `?year=${year}` : ""}`} className="rounded-lg bg-green-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-600">
              ⬇ Excel{year ? ` ${year}` : ""}
            </a>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-tile px-3 py-2 text-sm">
            <b>{selected.size} selected</b>
            <button type="button" disabled={busy} onClick={() => setPublished([...selected], true)} className="rounded-md bg-green-700 px-2.5 py-1 font-semibold text-white disabled:opacity-40">
              Show on site
            </button>
            <button type="button" disabled={busy} onClick={() => setPublished([...selected], false)} className="rounded-md bg-slate-700 px-2.5 py-1 font-semibold text-white disabled:opacity-40">
              Hide
            </button>
            <button type="button" disabled={busy} onClick={() => remove([...selected])} className="rounded-md bg-red-700 px-2.5 py-1 font-semibold text-white disabled:opacity-40">
              Delete
            </button>
            <button type="button" onClick={() => setSelected(new Set())} className="text-link hover:underline">
              Clear
            </button>
          </div>
        )}

        {msg && (
          <div className="mt-3">
            <Notice kind={msg.kind}>{msg.text}</Notice>
          </div>
        )}

        {editing && (
          <DryDayForm
            key={editing === "new" ? "new" : editing.id}
            entry={editing === "new" ? null : editing}
            defaultState={state}
            defaultYear={year}
            onClose={() => setEditing(null)}
            onSaved={(text) => {
              setEditing(null);
              setMsg({ kind: "ok", text });
              void load();
            }}
          />
        )}

        {!data && <p className="mt-4 text-sm text-muted">Loading dry days…</p>}
        {data && (
          <div className="mt-4 max-h-[620px] overflow-auto rounded-xl border border-line">
            <table className="price-table">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all shown"
                      checked={allShownSelected}
                      onChange={(e) => setSelected(e.target.checked ? new Set([...selected, ...shown.map((x) => x.id)]) : new Set([...selected].filter((id) => !shown.some((x) => x.id === id))))}
                    />
                  </th>
                  <th>Date</th>
                  <th>State</th>
                  <th>Occasion</th>
                  <th className="hidden md:table-cell">Closed</th>
                  <th>Status</th>
                  <th>On site</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className={e.published ? "" : "text-muted"}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${e.id}`}
                        checked={selected.has(e.id)}
                        onChange={(ev) => {
                          const next = new Set(selected);
                          if (ev.target.checked) next.add(e.id);
                          else next.delete(e.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                    <td className="whitespace-nowrap">
                      <b>{e.date}</b>
                      <span className="block text-xs text-muted">{weekday(e.date)}</span>
                    </td>
                    <td>{STATE_NAME.get(e.state) ?? e.state}</td>
                    <td>
                      <span className="font-semibold">{e.occasion}</span>
                      <span className="block text-xs text-muted">
                        {KIND_LABELS[e.kind]}
                        {e.areas !== DEFAULT_AREAS && ` · ${e.areas}`}
                        {e.timing !== DEFAULT_TIMING && ` · ${e.timing}`}
                      </span>
                    </td>
                    <td className="hidden text-xs md:table-cell">{CLOSED_LABELS[e.closed]}</td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${e.status === "confirmed" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`}>{STATUS_LABELS[e.status]}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={e.published}
                        aria-label={`${e.published ? "Hide" : "Show"} ${e.occasion} in ${STATE_NAME.get(e.state)}`}
                        disabled={busy}
                        onClick={() => setPublished([e.id], !e.published)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${e.published ? "bg-green-600" : "bg-slate-300"}`}
                      >
                        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${e.published ? "translate-x-5" : "translate-x-0.5"}`} />
                      </button>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <button type="button" onClick={() => setEditing(e)} className="text-sm font-semibold text-link hover:underline">
                        Edit
                      </button>
                      <button type="button" onClick={() => remove([e.id])} className="ml-3 text-sm font-semibold text-red-700 hover:underline">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-muted">
                      {data.entries.length ? "No dry days match these filters." : "No dry days yet. Load the starter calendar above, add one, or upload Excel."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {data && <p className="mt-2 text-xs text-muted">Showing {shown.length} of {data.entries.length} entries.</p>}
      </section>

      <DryDayExcelUpload onApplied={() => void load()} />
    </>
  );
}

// ---------------------------------------------------------------- add / edit form

type FormState = {
  date: string;
  states: string[];
  occasion: string;
  kind: DryDayKind;
  closed: DryDayClosed;
  timing: string;
  areas: string;
  status: DryDayStatus;
  note: string;
  sourceUrl: string;
  published: boolean;
};

function DryDayForm({ entry, defaultState, defaultYear, onClose, onSaved }: { entry: DryDay | null; defaultState: string; defaultYear: string; onClose: () => void; onSaved: (msg: string) => void }) {
  const [f, setF] = useState<FormState>(() =>
    entry
      ? { ...entry, states: [entry.state] }
      : {
          date: defaultYear ? `${defaultYear}-01-01` : "",
          states: defaultState ? [defaultState] : [],
          occasion: "",
          kind: "festival",
          closed: "shops-bars",
          timing: DEFAULT_TIMING,
          areas: DEFAULT_AREAS,
          status: "confirmed",
          note: "",
          sourceUrl: "",
          published: true,
        },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));
  const toggleState = (slug: string) => set("states", f.states.includes(slug) ? f.states.filter((s) => s !== slug) : [...f.states, slug]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { states, ...rest } = f;
      const r = await sendJson<{ saved: number }>(
        "/api/admin/dry-days",
        "POST",
        entry ? { originalId: entry.id, entry: { ...rest, state: states[0] } } : { states, entry: rest },
      );
      onSaved(entry ? "Dry day saved." : `Added ${r.saved} dry day${r.saved === 1 ? "" : "s"}.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full rounded-lg border border-line px-3 py-2 text-sm";
  return (
    <div className="mt-4 rounded-xl border-2 border-navy/20 bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">{entry ? `Edit dry day: ${entry.occasion}` : "Add dry day"}</h3>
        <button type="button" onClick={onClose} className="text-sm text-muted hover:text-ink" aria-label="Close">
          ✕
        </button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Date
          <input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} className={`${input} mt-1`} />
          {f.date && <span className="text-xs font-normal text-muted">{weekday(f.date)}</span>}
        </label>
        <label className="text-sm font-semibold">
          Occasion
          <input value={f.occasion} onChange={(e) => set("occasion", e.target.value)} maxLength={120} placeholder="e.g. Holi, Assembly election (polling)" className={`${input} mt-1`} />
        </label>

        {entry ? (
          <label className="text-sm font-semibold">
            State
            <select value={f.states[0]} onChange={(e) => set("states", [e.target.value])} className={`${input} mt-1`}>
              {DRY_DAY_STATES.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <fieldset className="text-sm sm:col-span-2">
            <legend className="font-semibold">
              States <span className="font-normal text-muted">({f.states.length} chosen: one entry is created for each)</span>
            </legend>
            <div className="mt-1 flex flex-wrap gap-2 text-xs">
              <button type="button" onClick={() => set("states", SALE_STATES.map((s) => s.slug))} className="rounded-md bg-tile px-2 py-1 font-semibold">
                All states with liquor sale
              </button>
              <button type="button" onClick={() => set("states", [])} className="rounded-md bg-tile px-2 py-1 font-semibold">
                None
              </button>
            </div>
            <div className="mt-2 grid max-h-44 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-lg border border-line p-2 sm:grid-cols-3">
              {DRY_DAY_STATES.map((s) => (
                <label key={s.slug} className={`flex items-center gap-1.5 ${s.prohibition ? "text-muted" : ""}`}>
                  <input type="checkbox" checked={f.states.includes(s.slug)} onChange={() => toggleState(s.slug)} />
                  {s.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <label className="text-sm font-semibold">
          Type
          <select value={f.kind} onChange={(e) => set("kind", e.target.value as DryDayKind)} className={`${input} mt-1`}>
            {Object.entries(KIND_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          What&apos;s closed
          <select value={f.closed} onChange={(e) => set("closed", e.target.value as DryDayClosed)} className={`${input} mt-1`}>
            {Object.entries(CLOSED_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Timing
          <input value={f.timing} onChange={(e) => set("timing", e.target.value)} maxLength={160} placeholder="All day / 6 PM on 3 Mar to 6 AM on 5 Mar" className={`${input} mt-1`} />
        </label>
        <label className="text-sm font-semibold">
          Areas
          <input value={f.areas} onChange={(e) => set("areas", e.target.value)} maxLength={300} placeholder="Entire state / Mumbai, Thane" className={`${input} mt-1`} />
        </label>
        <label className="text-sm font-semibold">
          Status
          <select value={f.status} onChange={(e) => set("status", e.target.value as DryDayStatus)} className={`${input} mt-1`}>
            <option value="confirmed">Confirmed: official order seen</option>
            <option value="expected">Expected: usual practice, check locally</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
          Source link <span className="font-normal text-muted">(optional)</span>
          <input value={f.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} maxLength={500} placeholder="https://excise.state.gov.in/notification.pdf" className={`${input} mt-1`} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Note <span className="font-normal text-muted">(optional, shown on the site)</span>
          <textarea value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={600} rows={2} className={`${input} mt-1`} />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} />
          Show on site
        </label>
      </div>
      {error && (
        <div className="mt-3">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <button type="button" disabled={busy || !f.date || !f.occasion.trim() || !f.states.length} onClick={save} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          {busy ? "Saving…" : entry ? "Save" : `Add${f.states.length > 1 ? ` to ${f.states.length} states` : ""}`}
        </button>
        <button type="button" onClick={onClose} className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold">
          Cancel
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Excel upload

type UploadResult = { mode: "preview" | "apply"; fileName: string; rows: number; added: number; changed: number; deleted: number; errors: { row: number; message: string }[]; totalErrors: number; applied: boolean; error?: string };

function DryDayExcelUpload({ onApplied }: { onApplied: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"preview" | "apply" | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(mode: "preview" | "apply") {
    if (!file) return;
    setBusy(mode);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("mode", mode);
      const res = await fetch("/api/admin/dry-days/excel", { method: "POST", body });
      const json = (await res.json().catch(() => ({ error: `Server returned HTTP ${res.status}` }))) as Partial<UploadResult>;
      if (json.error) setError(json.error);
      else setResult(json as UploadResult);
      if (json.applied) onApplied();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const total = result ? result.added + result.changed + result.deleted : 0;
  return (
    <section className="card">
      <h2 className="text-lg font-bold">Upload dry days Excel</h2>
      <p className="mt-1 text-sm text-muted">
        Download the Excel above, edit the yellow columns or add rows (leave ID empty for new ones), then upload it here. Type <b>yes</b> in Delete to remove
        an entry. You see the changes first; nothing is saved until you press Apply.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setResult(null);
            setError(null);
          }}
          className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-navy file:px-3 file:py-2 file:text-white"
        />
        <button type="button" disabled={!file || busy !== null} onClick={() => send("preview")} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          {busy === "preview" ? "Checking…" : "Preview changes"}
        </button>
        {result && result.mode === "preview" && result.totalErrors === 0 && total > 0 && (
          <button type="button" disabled={busy !== null} onClick={() => send("apply")} className="rounded-lg bg-gold px-4 py-2 text-sm font-bold text-navy disabled:opacity-40">
            {busy === "apply" ? "Saving…" : `Apply ${total} change${total === 1 ? "" : "s"}`}
          </button>
        )}
      </div>
      {error && (
        <div className="mt-3">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      {result && (
        <div className="mt-4 space-y-2 text-sm">
          {result.applied ? (
            <Notice kind="ok">
              ✓ Saved: {result.added} added, {result.changed} changed, {result.deleted} deleted. The site is updated.
            </Notice>
          ) : (
            <p>
              <b>{result.fileName}</b>: {result.rows} rows. {total ? `${result.added} new, ${result.changed} changed, ${result.deleted} to delete.` : <b>No changes found.</b>}
            </p>
          )}
          {result.totalErrors > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-900">
              <p className="font-semibold">
                {result.totalErrors} error{result.totalErrors === 1 ? "" : "s"}: fix these in Excel and upload again
              </p>
              <ul className="mt-1 max-h-60 list-disc overflow-y-auto pl-5">
                {result.errors.map((e, i) => (
                  <li key={i}>
                    {e.row > 0 && `Row ${e.row}: `}
                    {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
