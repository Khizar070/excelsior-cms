// Display formatting (docs/07-design-system.md, Formatting). Pure functions: safe on server and client.
//
// Travel times are local wall-clock values stored with the same fields in UTC (see time.ts), so
// they are formatted in the UTC zone, which shows them exactly as received. System times are real
// instants and are shown in Europe/London.

const UK = "Europe/London";

const travelFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const travelTimeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const travelDayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const systemFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const longDayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: UK, weekday: "long", day: "numeric", month: "long" });

/** "Sat 6 Dec, 14:35" for a local travel time (as received, no conversion). */
export function formatTravel(d: Date | null | undefined): string {
  if (!d) return "Time not set";
  const parts = travelFmt.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}, ${get("hour")}:${get("minute")}`;
}

/** "14:35" for a local travel time. */
export function formatTravelTime(d: Date | null | undefined): string {
  return d ? travelTimeFmt.format(d) : "--:--";
}

/** "Sat 6 Dec" for a local travel time. */
export function formatTravelDay(d: Date | null | undefined): string {
  return d ? travelDayFmt.format(d) : "";
}

/** "Sat 6 Dec, 14:35" for a UTC system instant, shown in UK time. */
export function formatSystem(d: Date | null | undefined): string {
  if (!d) return "";
  const parts = systemFmt.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}, ${get("hour")}:${get("minute")}`;
}

/** "Saturday 6 December" for today's UK date. */
export function formatUkLongDay(d: Date): string {
  return longDayFmt.format(d);
}

/** Money from minor units, e.g. (12780, 2, "EUR") -> "€127.80". */
export function formatMoney(minor: number, decimalPlaces: number, currency: string | null): string {
  const value = minor / 10 ** decimalPlaces;
  if (!currency) return value.toFixed(decimalPlaces);
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    }).format(value);
  } catch {
    return `${value.toFixed(decimalPlaces)} ${currency}`;
  }
}

/** "2 A, 1 C, 1 I" (adults, children, infants; zero groups left out except adults). */
export function formatPax(adults: number, children: number, infants: number): string {
  const parts = [`${adults} A`];
  if (children) parts.push(`${children} C`);
  if (infants) parts.push(`${infants} I`);
  return parts.join(", ");
}
