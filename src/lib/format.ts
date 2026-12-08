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

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "3 adults", "2 adults, 1 child, 1 infant": zero groups left out, adults always shown. */
export function formatPax(adults: number, children: number, infants: number): string {
  const parts = [plural(adults, "adult", "adults")];
  if (children) parts.push(plural(children, "child", "children"));
  if (infants) parts.push(plural(infants, "infant", "infants"));
  return parts.join(", ");
}

/** "7 pax": the total, for cards and tables (the breakdown is in formatPax). */
export function formatPaxTotal(adults: number, children: number, infants: number): string {
  return `${adults + children + infants} pax`;
}

const WJ = "\u2060"; // word joiner: no line break either side of the dash

/** "Private Standard Car 1 - 3" -> "Private Standard Car 1–3", never broken across lines at the range. */
export function formatVehicleName(name: string): string;
export function formatVehicleName(name: string | null): string | null;
export function formatVehicleName(name: string | null): string | null {
  if (!name) return name;
  return name.replace(/(\d+)\s*[-–]\s*(\d+)/g, `$1${WJ}–${WJ}$2`);
}

/**
 * A passenger phone as received from the partner, shown like driver phones: "+44 7700 900204".
 * UK numbers are grouped; others keep their digits with a leading "+"; anything unparseable is shown as is.
 */
export function formatPassengerPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  const e164 = digits.startsWith("+") ? digits : digits.startsWith("00") ? `+${digits.slice(2)}` : digits.startsWith("0") ? `+44${digits.slice(1)}` : `+${digits}`;
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) return raw;
  const uk = /^\+44(\d{4})(\d{6})$/.exec(e164);
  return uk ? `+44 ${uk[1]} ${uk[2]}` : e164;
}

/** Dialable form for tel: links. */
export function telHref(raw: string): string {
  return `tel:${raw.replace(/[^\d+]/g, "")}`;
}
