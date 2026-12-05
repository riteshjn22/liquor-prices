"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { addDays, CLOSED_LABELS, DEFAULT_AREAS, DRY_DAY_STATES, indiaToday, longDate, shortDate, weekday } from "@/lib/dry-days";
import type { PublicDryDay } from "@/lib/data";

/**
 * The parts of the dry-day pages that depend on today's date. Pages are static, so "today"
 * is worked out here in the browser, in India time. The server renders a placeholder.
 */

const STATE_NAME = new Map(DRY_DAY_STATES.map((s) => [s.slug, s.name]));
const noop = () => () => {};

/** Today's date in India, or null while rendering on the server. */
function useIndiaToday(): string | null {
  return useSyncExternalStore(noop, () => indiaToday(), () => null);
}

function Placeholder({ className = "h-40" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-tile ${className}`} aria-hidden />;
}

function Expected({ d }: { d: PublicDryDay }) {
  return d.status === "expected" ? <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">Expected</span> : null;
}

function areaText(d: PublicDryDay): string {
  return [CLOSED_LABELS[d.closed], d.timing, d.areas !== DEFAULT_AREAS ? d.areas : ""].filter(Boolean).join(" · ");
}

// ---------------------------------------------------------------- one state

/** "Is today a dry day in Delhi?" with tomorrow and the next few dry days. */
export function StateToday({ stateName, entries, prohibition }: { stateName: string; entries: PublicDryDay[]; prohibition: boolean }) {
  const today = useIndiaToday();
  if (prohibition)
    return (
      <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-5">
        <p className="text-sm font-semibold uppercase tracking-wide text-red-800">Is it a dry day in {stateName}?</p>
        <p className="mt-1 text-3xl font-extrabold text-red-700">Every day</p>
        <p className="mt-1 text-red-900">{stateName} has prohibition: liquor is not sold in shops or bars.</p>
      </div>
    );
  if (!today) return <Placeholder className="h-44" />;

  const tomorrow = addDays(today, 1);
  const todays = entries.find((e) => e.date === today);
  const tomorrows = entries.find((e) => e.date === tomorrow);
  const upcoming = entries.filter((e) => e.date > today).slice(0, 5);

  return (
    <div className={`rounded-2xl border-2 p-5 ${todays ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"}`}>
      <p className={`text-sm font-semibold uppercase tracking-wide ${todays ? "text-red-800" : "text-green-800"}`}>
        Is today a dry day in {stateName}? · {weekday(today)}, {longDate(today)}
      </p>
      <p className={`mt-1 text-4xl font-extrabold ${todays ? "text-red-700" : "text-green-700"}`}>{todays ? "Yes" : "No"}</p>
      {todays ? (
        <p className="mt-1 text-red-900">
          <b>{todays.occasion}</b>
          <Expected d={todays} /> · {areaText(todays)}
        </p>
      ) : (
        <p className="mt-1 text-green-900">Liquor shops and bars are open as usual today{entries.length ? "" : " (no dry days listed)"}.</p>
      )}
      {tomorrows && (
        <p className="mt-3 rounded-lg bg-white/70 px-3 py-2 text-sm font-semibold text-amber-900">
          ⚠ Tomorrow ({shortDate(tomorrow)}) is a dry day: {tomorrows.occasion}
          {tomorrows.areas !== DEFAULT_AREAS && ` (${tomorrows.areas})`}
        </p>
      )}
      {upcoming.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-bold text-ink">Next dry days</p>
          <ul className="mt-1 divide-y divide-black/5 text-sm">
            {upcoming.map((d) => (
              <li key={d.date} className="flex flex-wrap justify-between gap-x-3 py-1.5">
                <span>
                  <b>{d.occasion}</b>
                  <Expected d={d} />
                </span>
                <span className="text-muted">
                  {weekday(d.date)}, {longDate(d.date)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- all states

type Group = { date: string; occasions: { occasion: string; states: string[] }[] };

function groupByDate(entries: PublicDryDay[]): Group[] {
  const map = new Map<string, Map<string, string[]>>();
  for (const e of entries) {
    const byOcc = map.get(e.date) ?? new Map<string, string[]>();
    byOcc.set(e.occasion, [...(byOcc.get(e.occasion) ?? []), e.state]);
    map.set(e.date, byOcc);
  }
  return [...map.entries()].map(([date, byOcc]) => ({ date, occasions: [...byOcc.entries()].map(([occasion, states]) => ({ occasion, states })) }));
}

function StateList({ states, max = 8 }: { states: string[]; max?: number }) {
  if (states.length >= DRY_DAY_STATES.filter((s) => !s.prohibition).length) return <span>All states (where liquor is sold)</span>;
  const shown = states.slice(0, max);
  return (
    <span>
      {shown.map((s, i) => (
        <span key={s}>
          {i > 0 && ", "}
          <Link href={`/dry-days/${s}`} className="text-link hover:underline">
            {STATE_NAME.get(s) ?? s}
          </Link>
        </span>
      ))}
      {states.length > max && ` and ${states.length - max} more`}
    </span>
  );
}

/** Where it's a dry day today and tomorrow, then the next `days` days grouped by date. */
export function IndiaToday({ entries, days = 30 }: { entries: PublicDryDay[]; days?: number }) {
  const today = useIndiaToday();
  if (!today) return <Placeholder className="h-64" />;
  const tomorrow = addDays(today, 1);
  const until = addDays(today, days);
  const todays = groupByDate(entries.filter((e) => e.date === today));
  const tomorrows = groupByDate(entries.filter((e) => e.date === tomorrow));
  const ahead = groupByDate(entries.filter((e) => e.date > tomorrow && e.date <= until));

  const dayBox = (label: string, date: string, groups: Group[], tone: "today" | "tomorrow") => (
    <div className={`rounded-2xl border-2 p-4 ${groups.length ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"}`}>
      <p className="text-sm font-semibold uppercase tracking-wide text-muted">
        {label} · {weekday(date)}, {longDate(date)}
      </p>
      {groups.length ? (
        groups[0].occasions.map((o) => (
          <p key={o.occasion} className="mt-1.5">
            <b className="text-red-700">{o.occasion}</b>: dry day in <StateList states={o.states} />
          </p>
        ))
      ) : (
        <p className="mt-1.5 font-bold text-green-700">{tone === "today" ? "No dry day today in any state we track." : "No dry day tomorrow."}</p>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        {dayBox("Today", today, todays, "today")}
        {dayBox("Tomorrow", tomorrow, tomorrows, "tomorrow")}
      </div>
      <div className="rounded-2xl border border-line bg-white">
        <h3 className="border-b border-line px-4 py-3 font-bold">Dry days in the next {days} days</h3>
        {ahead.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted">No dry days in the next {days} days.</p>
        ) : (
          <ul className="divide-y divide-line">
            {ahead.map((g) => (
              <li key={g.date} className="grid gap-1 px-4 py-3 sm:grid-cols-[150px_minmax(0,1fr)]">
                <span className="font-bold">
                  {shortDate(g.date)} <span className="font-normal text-muted">{weekday(g.date).slice(0, 3)}</span>
                </span>
                <span className="space-y-0.5 text-sm">
                  {g.occasions.map((o) => (
                    <span key={o.occasion} className="block">
                      <b>{o.occasion}</b>: <StateList states={o.states} />
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Home page: the next few dry-day dates across India. */
export function UpcomingDryDays({ entries, limit = 5 }: { entries: PublicDryDay[]; limit?: number }) {
  const today = useIndiaToday();
  if (!today) return <Placeholder className="h-48" />;
  const groups = groupByDate(entries.filter((e) => e.date >= today)).slice(0, limit);
  if (!groups.length) return <p className="rounded-xl bg-tile px-4 py-6 text-sm text-muted">No upcoming dry days listed.</p>;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {groups.map((g) => (
        <li key={g.date} className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3 px-3 py-3 sm:px-4">
          <span className={`rounded-xl px-1 py-1.5 text-center ${g.date === today ? "bg-red-600 text-white" : "bg-tile text-ink"}`}>
            <span className="block text-xl font-extrabold leading-none">{Number(g.date.slice(8))}</span>
            <span className="block text-[11px] font-semibold uppercase">{shortDate(g.date).split(" ")[1]}</span>
          </span>
          <span className="min-w-0 text-sm">
            {g.date === today && <b className="mr-1 text-red-700">Today:</b>}
            {g.occasions.map((o) => (
              <span key={o.occasion} className="block">
                <b>{o.occasion}</b> <span className="text-muted">· </span>
                <StateList states={o.states} max={4} />
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
