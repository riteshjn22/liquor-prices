import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/Blocks";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { DRY_DAY_DISCLAIMER, DryDaysComingSoon, StateGrid, yearsLabel, yearsOf } from "@/components/DryDayBlocks";
import { IndiaToday } from "@/components/DryDayLive";
import { JsonLd } from "@/components/JsonLd";
import { RichText } from "@/components/RichText";
import { SITE_URL } from "@/lib/config";
import { getDryDays, getDryDaysEnabled, getFaqs, getPageContent, type PublicDryDay } from "@/lib/data";
import { DRY_DAY_STATES, DRY_DAY_YEARS, longDate, weekday } from "@/lib/dry-days";
import { pageMetadata, webPageLd } from "@/lib/seo";

const years = (entries: PublicDryDay[]) => {
  const ys = yearsOf(entries);
  return ys.length ? ys : [...DRY_DAY_YEARS];
};
const titleFor = (entries: PublicDryDay[]) => `Dry Days in India ${yearsLabel(years(entries))}: State-wise List`;
const DESCRIPTION =
  "Is today a dry day? State-wise list of dry days in India when liquor shops and bars are closed: national holidays, festivals and elections, plus the legal drinking age in every state.";

export async function generateMetadata(): Promise<Metadata> {
  // Switched off in the admin: a "Coming soon" page that search engines skip.
  if (!(await getDryDaysEnabled())) return pageMetadata({ title: "Dry Days in India: Coming Soon", description: DESCRIPTION, path: "/dry-days", noindex: true });
  return pageMetadata({ title: titleFor(await getDryDays()), description: DESCRIPTION, path: "/dry-days" });
}

const DEFAULT_FAQS = [
  { q: "What is a dry day?", a: "A dry day is a day when the sale of alcohol is not allowed. Liquor shops close, and usually bars and restaurants stop serving alcohol too. States declare dry days for national holidays, major festivals and elections." },
  { q: "Which dry days apply across India?", a: "Republic Day (26 January), Independence Day (15 August) and Gandhi Jayanti (2 October) are dry days in every state and union territory where liquor is sold." },
  { q: "Why are there dry days during elections?", a: "Under Section 135C of the Representation of the People Act, 1951, liquor sale is banned in a polling area for the 48 hours before polling ends. States usually also close shops on counting day." },
  { q: "Which states in India are dry states?", a: `${DRY_DAY_STATES.filter((s) => s.prohibition).map((s) => s.name).join(", ")} have prohibition, so liquor is not sold there (Gujarat allows sale only to permit holders).` },
  { q: "Can I buy liquor in a hotel on a dry day?", a: "It depends on the state. Some allow licensed hotels and clubs to serve on certain dry days, while election dry days usually close every outlet. Each state page says what is closed." },
];

export default async function DryDaysPage() {
  if (!(await getDryDaysEnabled())) {
    return (
      <div>
        <Breadcrumbs items={[{ name: "Dry Days", href: "/dry-days" }]} />
        <DryDaysComingSoon />
      </div>
    );
  }
  const [entries, about, adminFaqs] = await Promise.all([getDryDays(), getPageContent("dry-days:about"), getFaqs("dry-days")]);
  const ys = years(entries);
  const latest = ys.at(-1)!;
  const national = new Map<string, string>();
  for (const e of entries) if (e.kind === "national") national.set(e.date, e.occasion);
  const title = titleFor(entries);

  return (
    <div>
      <Breadcrumbs items={[{ name: "Dry Days", href: "/dry-days" }]} />
      <section className="pt-5 pb-4">
        <h1 className="text-[clamp(27px,4vw,40px)] font-extrabold leading-tight text-navy">Dry Days in India {yearsLabel(ys)}</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Is today a dry day? Check where liquor shops and bars are closed today and in the coming weeks, then open your state for its full {yearsLabel(ys)} list.
        </p>
      </section>

      <IndiaToday entries={entries} />

      <section className="mt-8">
        <h2 className="mb-1 text-2xl font-bold">Dry Days by State</h2>
        <p className="mb-3 text-muted">Choose a state for its full list of dry days, drinking age and liquor rules.</p>
        <StateGrid entries={entries} year={latest} />
      </section>

      {national.size > 0 && (
        <section className="mt-8">
          <h2 className="mb-1 text-2xl font-bold">National Dry Days</h2>
          <p className="mb-3 text-muted">Dry days in every state and union territory where liquor is sold.</p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="price-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Day</th>
                  <th>Occasion</th>
                </tr>
              </thead>
              <tbody>
                {[...national.entries()].map(([date, occasion]) => (
                  <tr key={date}>
                    <td className="font-semibold">{longDate(date)}</td>
                    <td className="text-muted">{weekday(date)}</td>
                    <td>{occasion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-1 text-2xl font-bold">Legal Drinking Age by State</h2>
        <p className="mb-3 text-muted">The minimum age to buy and drink alcohol is set by each state.</p>
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="price-table">
            <thead>
              <tr>
                <th>State / UT</th>
                <th>Legal drinking age</th>
              </tr>
            </thead>
            <tbody>
              {DRY_DAY_STATES.map((s) => (
                <tr key={s.slug}>
                  <td>
                    <Link href={`/dry-days/${s.slug}`} className="font-semibold text-link hover:underline">
                      {s.name}
                    </Link>
                  </td>
                  <td>{s.prohibition ? "Prohibition (no legal sale)" : s.drinkingAge || "Check local rules"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {about && (
        <section className="card mt-8">
          <RichText html={about.html} />
        </section>
      )}

      <div className="note mt-6">
        <strong>Please note:</strong> {DRY_DAY_DISCLAIMER}
      </div>

      <Faq items={adminFaqs.length ? adminFaqs : DEFAULT_FAQS} />

      <JsonLd
        data={webPageLd({
          type: "CollectionPage",
          path: "/dry-days",
          name: title,
          description: DESCRIPTION,
          hasBreadcrumb: true,
          mainEntity: {
            "@type": "ItemList",
            name: "Dry days by state in India",
            numberOfItems: DRY_DAY_STATES.length,
            itemListElement: DRY_DAY_STATES.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: `Dry days in ${s.name}`, url: `${SITE_URL}/dry-days/${s.slug}` })),
          },
        })}
      />
    </div>
  );
}
