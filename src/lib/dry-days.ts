import { INDIAN_STATES } from "./states";
import type { DryDay, DryDayClosed, DryDayKind, DryDayStatus } from "./types";

/**
 * Dry days: shared labels, state facts and validation. Safe to import in the browser
 * (no database code here; reads are in data.ts, writes in the admin API).
 */

/** Years the admin works with by default. Any year from MIN_YEAR to MAX_YEAR is accepted. */
export const DRY_DAY_YEARS = [2026, 2027] as const;
export const MIN_YEAR = 2024;
export const MAX_YEAR = 2035;

export const KIND_LABELS: Record<DryDayKind, string> = {
  national: "National day",
  festival: "Festival / jayanti",
  election: "Election",
  local: "Local order",
  other: "Other",
};

export const CLOSED_LABELS: Record<DryDayClosed, string> = {
  "shops-bars": "Liquor shops & bars",
  shops: "Liquor shops only",
  all: "All sale, incl. hotels & clubs",
};

export const STATUS_LABELS: Record<DryDayStatus, string> = {
  confirmed: "Confirmed",
  expected: "Expected",
};

export const DEFAULT_AREAS = "Entire state";
export const DEFAULT_TIMING = "All day";

export type StateDryProfile = {
  slug: string;
  name: string;
  /** Minimum legal drinking age, as text ("25", "21 (25 for spirits)"); empty for prohibition states. */
  drinkingAge: string;
  /** Sale and drinking of alcohol is banned (no dry-day calendar needed). */
  prohibition: boolean;
  /** One line shown on the state page. */
  note: string;
};

const PROFILE: Record<string, Omit<StateDryProfile, "slug" | "name">> = {
  "andhra-pradesh": { drinkingAge: "21", prohibition: false, note: "" },
  "arunachal-pradesh": { drinkingAge: "21", prohibition: false, note: "" },
  assam: { drinkingAge: "21", prohibition: false, note: "" },
  bihar: { drinkingAge: "", prohibition: true, note: "Bihar has had full prohibition since April 2016 under the Bihar Prohibition and Excise Act. Liquor cannot be sold, bought or consumed anywhere in the state." },
  chhattisgarh: { drinkingAge: "21", prohibition: false, note: "" },
  goa: { drinkingAge: "18", prohibition: false, note: "" },
  gujarat: { drinkingAge: "", prohibition: true, note: "Gujarat is a dry state. Liquor is sold only to holders of a health or visitor permit at licensed permit shops, and in designated zones such as GIFT City." },
  haryana: { drinkingAge: "21", prohibition: false, note: "" },
  "himachal-pradesh": { drinkingAge: "18", prohibition: false, note: "" },
  jharkhand: { drinkingAge: "21", prohibition: false, note: "" },
  karnataka: { drinkingAge: "21", prohibition: false, note: "" },
  kerala: { drinkingAge: "23", prohibition: false, note: "BEVCO and Consumerfed outlets have traditionally stayed shut on the 1st of every month. Check for changes in the state's current abkari policy." },
  "madhya-pradesh": { drinkingAge: "21", prohibition: false, note: "" },
  maharashtra: { drinkingAge: "25 (21 for beer and wine)", prohibition: false, note: "Wardha, Gadchiroli and some other areas have local prohibition." },
  manipur: { drinkingAge: "21", prohibition: false, note: "Manipur lifted its full prohibition in stages from 2022. Sale is allowed only through licensed outlets in notified areas." },
  meghalaya: { drinkingAge: "25", prohibition: false, note: "" },
  mizoram: { drinkingAge: "", prohibition: true, note: "Mizoram brought back prohibition in 2019 under the Mizoram Liquor (Prohibition) Act. Sale of liquor is banned." },
  nagaland: { drinkingAge: "", prohibition: true, note: "Nagaland has had prohibition since 1989 under the Nagaland Liquor Total Prohibition Act." },
  odisha: { drinkingAge: "21", prohibition: false, note: "" },
  punjab: { drinkingAge: "25", prohibition: false, note: "" },
  rajasthan: { drinkingAge: "18", prohibition: false, note: "" },
  sikkim: { drinkingAge: "18", prohibition: false, note: "" },
  "tamil-nadu": { drinkingAge: "21", prohibition: false, note: "TASMAC shops and attached bars close on the state's notified dry days." },
  telangana: { drinkingAge: "21", prohibition: false, note: "Hyderabad's police commissionerates often order extra closures for festivals and processions." },
  tripura: { drinkingAge: "21", prohibition: false, note: "" },
  "uttar-pradesh": { drinkingAge: "21", prohibition: false, note: "" },
  uttarakhand: { drinkingAge: "21", prohibition: false, note: "" },
  "west-bengal": { drinkingAge: "21", prohibition: false, note: "" },
  "andaman-and-nicobar-islands": { drinkingAge: "21", prohibition: false, note: "" },
  chandigarh: { drinkingAge: "25", prohibition: false, note: "" },
  "dadra-and-nagar-haveli-and-daman-and-diu": { drinkingAge: "21", prohibition: false, note: "" },
  delhi: { drinkingAge: "25", prohibition: false, note: "The Delhi Excise Department notifies dry days every quarter. Licensed hotels and clubs may still serve on some of them." },
  "jammu-and-kashmir": { drinkingAge: "21", prohibition: false, note: "" },
  ladakh: { drinkingAge: "21", prohibition: false, note: "" },
  lakshadweep: { drinkingAge: "", prohibition: true, note: "Lakshadweep has prohibition. Liquor is allowed only at the resort on Bangaram island." },
  puducherry: { drinkingAge: "18", prohibition: false, note: "" },
};

export const DRY_DAY_STATES: StateDryProfile[] = INDIAN_STATES.map((s) => ({
  slug: s.slug,
  name: s.name,
  ...(PROFILE[s.slug] ?? { drinkingAge: "", prohibition: false, note: "" }),
}));

const BY_SLUG = new Map(DRY_DAY_STATES.map((s) => [s.slug, s]));

export function getDryDayState(slug: string): StateDryProfile | undefined {
  return BY_SLUG.get(slug);
}

export const dryDayId = (state: string, date: string) => `${state}:${date}`;

// ---------------------------------------------------------------- dates

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2027-01-26" -> a valid calendar date? */
export function isIsoDate(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** "2027-01-26" -> "Tuesday" (no time zone involved). */
export function weekday(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** "2027-01-26" -> "26 January 2027" */
export function longDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "2027-01-26" -> "26 Jan" */
export function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

/** Add days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Today's date in India (IST, UTC+5:30), YYYY-MM-DD. Call only in the browser or at request time. */
export function indiaToday(now = Date.now()): string {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- validation

const KINDS = Object.keys(KIND_LABELS) as DryDayKind[];
const CLOSED = Object.keys(CLOSED_LABELS) as DryDayClosed[];
const STATUSES = Object.keys(STATUS_LABELS) as DryDayStatus[];

export const isKind = (v: unknown): v is DryDayKind => typeof v === "string" && (KINDS as string[]).includes(v);
export const isClosed = (v: unknown): v is DryDayClosed => typeof v === "string" && (CLOSED as string[]).includes(v);
export const isStatus = (v: unknown): v is DryDayStatus => typeof v === "string" && (STATUSES as string[]).includes(v);

export type DryDayInput = Omit<DryDay, "id" | "updatedAt">;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Check and clean one entry from the admin form or Excel. Returns the entry or an error message. */
export function cleanDryDay(raw: Record<string, unknown>): { entry: DryDayInput } | { error: string } {
  const state = str(raw.state, 80);
  const date = str(raw.date, 10);
  const occasion = str(raw.occasion, 120);
  if (!getDryDayState(state)) return { error: `Unknown state "${state}".` };
  if (!isIsoDate(date)) return { error: `Date "${date}" is not a valid YYYY-MM-DD date.` };
  const year = Number(date.slice(0, 4));
  if (year < MIN_YEAR || year > MAX_YEAR) return { error: `Year ${year} is outside ${MIN_YEAR}-${MAX_YEAR}.` };
  if (!occasion) return { error: "The occasion is missing." };
  const sourceUrl = str(raw.sourceUrl, 500);
  if (sourceUrl && !/^https?:\/\/[^\s]+$/.test(sourceUrl)) return { error: "The source link must start with http:// or https://." };
  return {
    entry: {
      state,
      date,
      occasion,
      kind: isKind(raw.kind) ? raw.kind : "festival",
      closed: isClosed(raw.closed) ? raw.closed : "shops-bars",
      timing: str(raw.timing, 160) || DEFAULT_TIMING,
      areas: str(raw.areas, 300) || DEFAULT_AREAS,
      status: isStatus(raw.status) ? raw.status : "expected",
      note: str(raw.note, 600),
      sourceUrl,
      published: raw.published !== false,
    },
  };
}
