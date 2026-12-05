import { DEFAULT_AREAS, DEFAULT_TIMING, DRY_DAY_STATES, dryDayId } from "./dry-days";
import type { DryDay, DryDayKind } from "./types";

/**
 * Starter dry-day calendar for 2026 and 2027, loaded from the admin (Dry Days → "Load starter calendar")
 * or with `npm run dry-days:seed`. Loading never overwrites entries that already exist, so your edits are safe.
 *
 * How sure each entry is:
 * - Republic Day, Independence Day and Gandhi Jayanti are fixed dry days in every state that allows sale:
 *   status "confirmed".
 * - Festival dates follow the lunar calendar. 2026 dates follow the central government holiday list;
 *   2027 dates are worked out from the 2027 lunar calendar. Which festivals a state closes on comes from
 *   its usual excise orders. These are all status "expected": check each state's notification and switch
 *   an entry to "confirmed" in the admin once you have.
 * - Election dry days are not included: add them when the Election Commission announces polling dates.
 */

type Festival =
  | "thiruvalluvar"
  | "vallalar"
  | "ravidas"
  | "dayanand"
  | "shivratri"
  | "holi"
  | "eidFitr"
  | "ramNavami"
  | "mahavir"
  | "goodFriday"
  | "ambedkar"
  | "mayDay"
  | "eidAdha"
  | "muharram"
  | "miladUnNabi"
  | "janmashtami"
  | "anantChaturdashi"
  | "dussehra"
  | "valmiki"
  | "diwali"
  | "guruNanak";

const NAMES: Record<Festival, string> = {
  thiruvalluvar: "Thiruvalluvar Day",
  vallalar: "Vallalar Ninaivu Naal (Thai Poosam)",
  ravidas: "Guru Ravidas Jayanti",
  dayanand: "Swami Dayanand Saraswati Jayanti",
  shivratri: "Maha Shivratri",
  holi: "Holi",
  eidFitr: "Id-ul-Fitr",
  ramNavami: "Ram Navami",
  mahavir: "Mahavir Jayanti",
  goodFriday: "Good Friday",
  ambedkar: "Dr. B.R. Ambedkar Jayanti",
  mayDay: "May Day",
  eidAdha: "Id-ul-Zuha (Bakrid)",
  muharram: "Muharram",
  miladUnNabi: "Id-e-Milad (Milad-un-Nabi)",
  janmashtami: "Janmashtami",
  anantChaturdashi: "Anant Chaturdashi (Ganesh immersion)",
  dussehra: "Dussehra",
  valmiki: "Maharishi Valmiki Jayanti",
  diwali: "Diwali",
  guruNanak: "Guru Nanak Jayanti",
};

/** Festival dates. Islamic dates can move by a day with the moon sighting. */
const DATES: Record<number, Record<Festival, string>> = {
  2026: {
    thiruvalluvar: "2026-01-16",
    vallalar: "2026-02-01",
    ravidas: "2026-02-01",
    dayanand: "2026-02-12",
    shivratri: "2026-02-15",
    holi: "2026-03-04",
    eidFitr: "2026-03-21",
    ramNavami: "2026-03-26",
    mahavir: "2026-03-31",
    goodFriday: "2026-04-03",
    ambedkar: "2026-04-14",
    mayDay: "2026-05-01",
    eidAdha: "2026-05-27",
    muharram: "2026-06-26",
    miladUnNabi: "2026-08-26",
    janmashtami: "2026-09-04",
    anantChaturdashi: "2026-09-25",
    dussehra: "2026-10-20",
    valmiki: "2026-10-26",
    diwali: "2026-11-08",
    guruNanak: "2026-11-24",
  },
  2027: {
    thiruvalluvar: "2027-01-16",
    vallalar: "2027-01-22",
    ravidas: "2027-02-20",
    dayanand: "2027-03-02",
    shivratri: "2027-03-06",
    holi: "2027-03-22",
    eidFitr: "2027-03-10",
    ramNavami: "2027-04-15",
    mahavir: "2027-04-18",
    goodFriday: "2027-03-26",
    ambedkar: "2027-04-14",
    mayDay: "2027-05-01",
    eidAdha: "2027-05-17",
    muharram: "2027-06-15",
    miladUnNabi: "2027-08-16",
    janmashtami: "2027-08-25",
    anantChaturdashi: "2027-09-14",
    dussehra: "2027-10-09",
    valmiki: "2027-10-15",
    diwali: "2027-10-29",
    guruNanak: "2027-11-14",
  },
};

const NATIONAL: { md: string; name: string }[] = [
  { md: "01-26", name: "Republic Day" },
  { md: "08-15", name: "Independence Day" },
  { md: "10-02", name: "Gandhi Jayanti" },
];

type Extra = { festival: Festival; areas?: string; note?: string; kind?: DryDayKind };

/** Extra (state-specific) dry days on top of the three national ones. */
const STATE_EXTRAS: Record<string, Extra[]> = {
  delhi: (
    ["ravidas", "dayanand", "shivratri", "holi", "eidFitr", "ramNavami", "mahavir", "goodFriday", "eidAdha", "muharram", "janmashtami", "miladUnNabi", "dussehra", "valmiki", "diwali", "guruNanak"] as Festival[]
  ).map((festival) => ({ festival })),
  "tamil-nadu": (["thiruvalluvar", "vallalar", "mahavir", "mayDay", "miladUnNabi"] as Festival[]).map((festival) => ({ festival })),
  maharashtra: [
    { festival: "ambedkar" },
    { festival: "anantChaturdashi", areas: "Cities with Ganesh immersion processions, as ordered by the District Collector", kind: "local" },
  ],
  telangana: [
    { festival: "holi", areas: "Hyderabad, Cyberabad and Rachakonda police limits", kind: "local" },
    { festival: "ramNavami", areas: "Hyderabad, Cyberabad and Rachakonda police limits", kind: "local" },
    { festival: "anantChaturdashi", areas: "Hyderabad, Cyberabad and Rachakonda police limits", kind: "local", note: "Shops usually close from 6 AM on immersion day to 6 AM the next day." },
  ],
};

/** Kerala: outlets traditionally closed on the 1st of every month. */
const FIRST_OF_MONTH_STATES = new Set(["kerala"]);

const UPDATED_AT = "2026-12-05T00:00:00.000Z";

/** The full starter calendar. Two dry days on the same date and state are merged into one entry. */
export function seedDryDays(years: number[] = Object.keys(DATES).map(Number)): DryDay[] {
  const byId = new Map<string, DryDay>();
  const add = (state: string, date: string, occasion: string, opts: Partial<DryDay> = {}) => {
    const id = dryDayId(state, date);
    const prev = byId.get(id);
    if (prev) {
      if (!prev.occasion.includes(occasion)) prev.occasion = `${prev.occasion} / ${occasion}`;
      // Keep the strongest status: a fixed national day stays confirmed.
      if (opts.status === "confirmed") prev.status = "confirmed";
      return;
    }
    byId.set(id, {
      id,
      state,
      date,
      occasion,
      kind: "festival",
      closed: "shops-bars",
      timing: DEFAULT_TIMING,
      areas: DEFAULT_AREAS,
      status: "expected",
      note: "",
      sourceUrl: "",
      published: true,
      updatedAt: UPDATED_AT,
      ...opts,
    });
  };

  for (const year of years) {
    const dates = DATES[year];
    if (!dates) continue;
    for (const st of DRY_DAY_STATES) {
      if (st.prohibition) continue;
      for (const n of NATIONAL) add(st.slug, `${year}-${n.md}`, n.name, { kind: "national", status: "confirmed" });
      for (const x of STATE_EXTRAS[st.slug] ?? [])
        add(st.slug, dates[x.festival], NAMES[x.festival], { kind: x.kind ?? "festival", ...(x.areas ? { areas: x.areas } : {}), ...(x.note ? { note: x.note } : {}) });
      if (FIRST_OF_MONTH_STATES.has(st.slug))
        for (let m = 1; m <= 12; m++)
          add(st.slug, `${year}-${String(m).padStart(2, "0")}-01`, "First of the month", { kind: "other", note: "Monthly dry day: BEVCO and Consumerfed outlets and bars closed." });
    }
  }
  return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date) || a.state.localeCompare(b.state));
}
