// Date/time helpers. See CLAUDE.md:
// - Partner travel times are local wall-clock times: keep the string, and store the same wall-clock
//   value in a DATETIME (labelled UTC by the driver) only for sorting. Never shift them.
// - Partner system dates are UTC.

const NAIVE_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export interface NaiveDateTime {
  /** Normalised "YYYY-MM-DDTHH:MM:SS" */
  text: string;
  /** Same wall-clock fields in a Date (UTC components). Not a real instant for local times. */
  date: Date;
}

/** Parse "YYYY-MM-DDTHH:MM" or "YYYY-MM-DDTHH:MM:SS" without any timezone shift. Throws on bad input. */
export function parseNaiveDateTime(value: string): NaiveDateTime {
  const m = NAIVE_RE.exec(value.trim());
  if (!m) throw new Error(`Invalid date-time format: expected YYYY-MM-DDTHH:MM[:SS]`);
  const [, y, mo, d, h, mi, s = "00"] = m;
  const date = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  // Reject impossible values (e.g. 2026-02-30) that Date.UTC would roll over.
  if (
    date.getUTCFullYear() !== +y ||
    date.getUTCMonth() !== +mo - 1 ||
    date.getUTCDate() !== +d ||
    date.getUTCHours() !== +h ||
    date.getUTCMinutes() !== +mi ||
    date.getUTCSeconds() !== +s
  ) {
    throw new Error("Invalid date-time value");
  }
  return { text: `${y}-${mo}-${d}T${h}:${mi}:${s}`, date };
}

/** A partner UTC system date ("YYYY-MM-DDTHH:MM[:SS]", no offset) as a real instant. */
export function parseUtc(value: string | null | undefined): Date | null {
  if (value == null) return null;
  return parseNaiveDateTime(value).date;
}

/** Local wall-clock travel time: normalised string plus sortable Date. */
export function parseLocal(value: string | null | undefined): NaiveDateTime | null {
  if (value == null) return null;
  return parseNaiveDateTime(value);
}

/** Format an instant as "YYYY-MM-DDTHH:MM:SS" in UTC (for partner search URLs). */
export function formatNaiveUtc(date: Date): string {
  return date.toISOString().slice(0, 19);
}

/** Today's calendar date in a time zone, as "YYYY-MM-DD". */
export function dateInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Add whole days to a "YYYY-MM-DD" calendar date. */
export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The current wall-clock time in a time zone, as a Date whose UTC fields hold that local time.
 * Comparable with stored travel times (`pickupAt`), which use the same convention.
 */
export function wallClock(date: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")));
}
