import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Faq } from "@/components/Blocks";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { defaultStateFaqs, DRY_DAY_DISCLAIMER, DryDaysComingSoon, DryDayYearTable, StateGrid, yearsLabel, yearsOf } from "@/components/DryDayBlocks";
import { StateToday } from "@/components/DryDayLive";
import { JsonLd } from "@/components/JsonLd";
import { PageSkeleton } from "@/components/PageSkeleton";
import { SITE_URL } from "@/lib/config";
import { getDryDays, getDryDaysEnabled, getFaqs } from "@/lib/data";
import { DRY_DAY_STATES, DRY_DAY_YEARS, getDryDayState, longDate, type StateDryProfile } from "@/lib/dry-days";
import { pageMetadata, webPageLd } from "@/lib/seo";
import type { PublicDryDay } from "@/lib/data";

// Crawlers always get complete HTML.
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return DRY_DAY_STATES.map((s) => ({ state: s.slug }));
}

type Props = PageProps<"/dry-days/[state]">;

function pageYears(entries: PublicDryDay[]): number[] {
  const ys = yearsOf(entries);
  return ys.length ? ys : [...DRY_DAY_YEARS];
}

function titleFor(s: StateDryProfile, entries: PublicDryDay[]) {
  return s.prohibition ? `Is ${s.name} a Dry State? Liquor Rules & Prohibition` : `Dry Days in ${s.name} ${yearsLabel(pageYears(entries))}: Full List & Dates`;
}

function descriptionFor(s: StateDryProfile, entries: PublicDryDay[]) {
  if (s.prohibition) return `${s.name} has prohibition: liquor sale is banned. ${s.note}`.slice(0, 300);
  const occasions = [...new Set(entries.filter((e) => e.kind !== "national").map((e) => e.occasion))].slice(0, 4);
  return `Dry days in ${s.name} for ${yearsLabel(pageYears(entries))}: dates when liquor shops and bars stay closed${
    occasions.length ? `, including ${occasions.join(", ")}` : ", including Republic Day, Independence Day and Gandhi Jayanti"
  }. Is today a dry day? Legal drinking age: ${s.drinkingAge || "see page"}.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { state } = await params;
  const s = getDryDayState(state);
  if (!s) return {};
  // Switched off in the admin: a "Coming soon" page that search engines skip.
  if (!(await getDryDaysEnabled())) return pageMetadata({ title: `Dry Days in ${s.name}: Coming Soon`, description: `The dry-day calendar for ${s.name} is coming soon.`, path: `/dry-days/${state}`, noindex: true });
  const entries = await getDryDays(state);
  return pageMetadata({ title: titleFor(s, entries), description: descriptionFor(s, entries), path: `/dry-days/${state}` });
}

export default function StateDryDaysPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StateContent params={params} />
    </Suspense>
  );
}

async function StateContent({ params }: Pick<Props, "params">) {
  const { state } = await params;
  const s = getDryDayState(state);
  if (!s) notFound();
  if (!(await getDryDaysEnabled())) {
    return (
      <div>
        <Breadcrumbs items={[{ name: "Dry Days", href: "/dry-days" }, { name: s.name, href: `/dry-days/${state}` }]} />
        <DryDaysComingSoon stateName={s.name} />
      </div>
    );
  }
  const [entries, all, adminFaqs] = await Promise.all([getDryDays(state), getDryDays(), getFaqs(`dry-days:${state}`)]);
  const years = pageYears(entries);
  const faqs = adminFaqs.length ? adminFaqs : defaultStateFaqs(s, entries);
  const title = titleFor(s, entries);

  return (
    <div>
      <Breadcrumbs items={[{ name: "Dry Days", href: "/dry-days" }, { name: s.name, href: `/dry-days/${state}` }]} />
      <section className="pt-5 pb-4">
        <h1 className="text-[clamp(27px,4vw,40px)] font-extrabold leading-tight text-navy">{s.prohibition ? `Is ${s.name} a Dry State?` : `Dry Days in ${s.name} ${yearsLabel(years)}`}</h1>
        <p className="mt-2 max-w-3xl text-muted">
          {s.prohibition
            ? `${s.name} has prohibition, so there is no dry-day calendar: liquor is not sold on any day.`
            : `The full list of dry days in ${s.name}, when liquor shops and bars are closed, with dates for ${yearsLabel(years)}.`}
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <StateToday stateName={s.name} entries={entries} prohibition={s.prohibition} />
        <aside className="card space-y-3 text-sm">
          <div>
            <p className="text-muted">Legal drinking age</p>
            <p className="text-xl font-extrabold text-navy">{s.prohibition ? "Not applicable" : s.drinkingAge || "Check local rules"}</p>
          </div>
          {!s.prohibition && (
            <div>
              <p className="text-muted">Dry days listed</p>
              <p className="font-semibold">
                {years.map((y) => (
                  <a key={y} href={`#year-${y}`} className="mr-3 text-link hover:underline">
                    {y}: {entries.filter((e) => e.date.startsWith(`${y}-`)).length}
                  </a>
                ))}
              </p>
            </div>
          )}
          {s.note && <p className="text-muted">{s.note}</p>}
        </aside>
      </div>

      {!s.prohibition && years.map((y) => <DryDayYearTable key={y} year={y} entries={entries} stateName={s.name} />)}

      <div className="note mt-6">
        <strong>Please note:</strong> {DRY_DAY_DISCLAIMER}
      </div>

      <p className="mt-4 text-sm text-muted">
        Planning a party? See{" "}
        <Link href="/prices" className="font-semibold text-link hover:underline">
          liquor prices
        </Link>{" "}
        and the{" "}
        <Link href="/law" className="font-semibold text-link hover:underline">
          liquor laws
        </Link>
        .
      </p>

      <Faq items={faqs} />

      <section className="mt-8">
        <h2 className="mb-3 text-2xl font-bold">Dry Days in Other States</h2>
        <StateGrid entries={all} year={years.at(-1)!} current={state} />
      </section>

      <JsonLd
        data={webPageLd({
          type: "CollectionPage",
          path: `/dry-days/${state}`,
          name: title,
          description: descriptionFor(s, entries),
          hasBreadcrumb: true,
          extra: { about: { "@type": "AdministrativeArea", name: s.name, containedInPlace: { "@type": "Country", name: "India" } } },
          ...(entries.length
            ? {
                mainEntity: {
                  "@type": "ItemList",
                  name: `Dry days in ${s.name}`,
                  numberOfItems: entries.length,
                  itemListElement: entries.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: `${e.occasion}: ${longDate(e.date)}`, url: `${SITE_URL}/dry-days/${state}#year-${e.date.slice(0, 4)}` })),
                },
              }
            : {}),
        })}
      />
    </div>
  );
}
