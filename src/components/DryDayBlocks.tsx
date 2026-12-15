import Link from "next/link";
import { CLOSED_LABELS, DEFAULT_AREAS, DRY_DAY_STATES, longDate, weekday, type StateDryProfile } from "@/lib/dry-days";
import type { PublicDryDay } from "@/lib/data";

/** Years present in a list of dry days, oldest first. */
export function yearsOf(entries: { date: string }[]): number[] {
  return [...new Set(entries.map((e) => Number(e.date.slice(0, 4))))].sort();
}

/** "2026 & 2027", "2027" */
export function yearsLabel(years: number[]): string {
  return years.length > 1 ? `${years.slice(0, -1).join(", ")} & ${years.at(-1)}` : String(years[0] ?? "");
}

/** Full-year table of one state's dry days. */
export function DryDayYearTable({ year, entries, stateName }: { year: number; entries: PublicDryDay[]; stateName: string }) {
  const rows = entries.filter((e) => e.date.startsWith(`${year}-`));
  return (
    <section id={`year-${year}`} className="mt-8 scroll-mt-4">
      <h2 className="text-2xl font-bold">
        {stateName} Dry Days {year}
      </h2>
      <p className="mt-1 mb-3 text-muted">
        {rows.length} dry day{rows.length === 1 ? "" : "s"} listed for {year}.
      </p>
      {rows.length === 0 ? (
        <p className="card text-sm text-muted">No dry days are listed for {year} yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="price-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day</th>
                <th>Occasion</th>
                <th className="hidden sm:table-cell">What&apos;s closed</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.date}>
                  <td className="whitespace-nowrap font-semibold">{longDate(d.date)}</td>
                  <td className="text-muted">{weekday(d.date)}</td>
                  <td>
                    <span className="font-semibold">{d.occasion}</span>
                    {d.status === "expected" && (
                      <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900" title="Usual practice; the official order may differ">
                        Expected
                      </span>
                    )}
                    {d.areas !== DEFAULT_AREAS && <span className="block text-xs text-muted">Areas: {d.areas}</span>}
                    {d.note && <span className="block text-xs text-muted">{d.note}</span>}
                    {d.sourceUrl && (
                      <a href={d.sourceUrl} target="_blank" rel="nofollow noopener" className="block text-xs text-link hover:underline">
                        Official order ↗
                      </a>
                    )}
                    <span className="block text-xs text-muted sm:hidden">
                      {CLOSED_LABELS[d.closed]} · {d.timing}
                    </span>
                  </td>
                  <td className="hidden text-sm sm:table-cell">
                    {CLOSED_LABELS[d.closed]}
                    <span className="block text-xs text-muted">{d.timing}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Links to every state's dry-day page with how many dry days each has in `year`. */
export function StateGrid({ entries, year, current }: { entries: PublicDryDay[]; year: number; current?: string }) {
  const counts = new Map<string, number>();
  for (const e of entries) if (e.date.startsWith(`${year}-`)) counts.set(e.state, (counts.get(e.state) ?? 0) + 1);
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {DRY_DAY_STATES.filter((s) => s.slug !== current).map((s) => (
        <li key={s.slug}>
          <Link href={`/dry-days/${s.slug}`} className="card-hover block h-full rounded-xl border border-line bg-white px-3 py-2.5">
            <span className="block text-sm font-bold text-ink">{s.name}</span>
            <span className="text-xs text-muted">{s.prohibition ? "Dry state (prohibition)" : `${counts.get(s.slug) ?? 0} dry days in ${year}`}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** FAQs written for a state page when none were added in the admin. */
export function defaultStateFaqs(s: StateDryProfile, entries: PublicDryDay[]): { q: string; a: string }[] {
  const years = yearsOf(entries);
  const faqs: { q: string; a: string }[] = [];
  faqs.push({
    q: `Is ${s.name} a dry state?`,
    a: s.prohibition
      ? s.note || `Yes. ${s.name} has prohibition, so liquor is not sold.`
      : `No. Liquor is sold in ${s.name} through licensed shops, bars and restaurants. They close on the dry days listed on this page.`,
  });
  if (s.drinkingAge) faqs.push({ q: `What is the legal drinking age in ${s.name}?`, a: `The legal drinking age in ${s.name} is ${s.drinkingAge}. You may be asked for ID when buying liquor.` });
  if (!s.prohibition && years.length)
    faqs.push({
      q: `How many dry days are there in ${s.name}?`,
      a: `${years.map((y) => `${entries.filter((e) => e.date.startsWith(`${y}-`)).length} in ${y}`).join(", ")}, as listed here. Election dry days are added when polling dates are announced, and the district administration can order extra closures at short notice.`,
    });
  if (!s.prohibition) {
    faqs.push({
      q: `Are bars and restaurants open on dry days in ${s.name}?`,
      a: `Usually not: on a dry day, liquor shops and bars stop selling alcohol. Some states let licensed hotels and clubs serve on certain dry days. Each entry on this page says what is closed.`,
    });
    faqs.push({
      q: `Are dry days the same every year?`,
      a: `National dry days (26 January, 15 August and 2 October) fall on the same date every year. Festival dry days follow the lunar calendar and change every year, and election dry days depend on polling dates.`,
    });
  }
  return faqs;
}

export const DRY_DAY_DISCLAIMER =
  "Dry days are set by each state's excise department and district administration, and can change at short notice. Entries marked Expected follow the usual practice; check the official order or your local liquor shop before you plan around them.";

/** Shown on /dry-days and every state page while the section is switched off in the admin. */
export function DryDaysComingSoon({ stateName }: { stateName?: string }) {
  return (
    <section className="card mx-auto mt-6 max-w-2xl py-10 text-center">
      <p className="text-sm font-bold uppercase tracking-wider text-gold">Coming soon</p>
      <h1 className="mt-2 text-[clamp(26px,4vw,38px)] font-extrabold leading-tight text-navy">{stateName ? `Dry Days in ${stateName}` : "Dry Days in India"}</h1>
      <p className="mx-auto mt-3 max-w-lg text-muted">
        We are preparing the dry-day calendar{stateName ? ` for ${stateName}` : " for every state"}: the dates when liquor shops and bars are closed. Please check
        back soon.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm font-semibold">
        <Link href="/prices" className="rounded-lg bg-navy px-4 py-2 text-white hover:opacity-90">
          Liquor prices
        </Link>
        <Link href="/law" className="rounded-lg border border-line bg-white px-4 py-2 text-ink hover:border-link">
          Liquor laws
        </Link>
        <Link href="/" className="rounded-lg border border-line bg-white px-4 py-2 text-ink hover:border-link">
          Home
        </Link>
      </div>
    </section>
  );
}
