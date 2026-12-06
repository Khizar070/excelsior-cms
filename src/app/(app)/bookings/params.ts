// URL <-> filters for /bookings. Client-safe (type-only import of the server module).
import type { BookingFilters } from "@/modules/bookings/search";

type SP = Record<string, string | string[] | undefined>;

export const STATUS_OPTIONS = [
  { value: "pending", label: "Pending (any)" },
  { value: "PCON", label: "New (PCON)" },
  { value: "ACON", label: "Accepted (ACON)" },
  { value: "PAMM", label: "Amended (PAMM)" },
  { value: "AAMM", label: "Amendment accepted (AAMM)" },
  { value: "PCAN", label: "Cancellation (PCAN)" },
  { value: "ACAN", label: "Cancelled (ACAN)" },
] as const;

export const TYPE_OPTIONS = [
  { value: "Arrival", label: "Arrival" },
  { value: "Departure", label: "Departure" },
  { value: "ReturnTransfer", label: "Return transfer" },
  { value: "Tailormade", label: "Tailormade" },
] as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function one(sp: SP, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

function pick<T extends string>(value: string, allowed: readonly { value: T }[]): T | null {
  return allowed.some((a) => a.value === value) ? (value as T) : null;
}

export function parseFilters(sp: SP): BookingFilters {
  const page = Number.parseInt(one(sp, "page"), 10);
  const from = one(sp, "from");
  const to = one(sp, "to");
  return {
    q: one(sp, "q").slice(0, 100),
    from: DAY.test(from) ? from : null,
    to: DAY.test(to) ? to : null,
    status: pick(one(sp, "status"), STATUS_OPTIONS),
    type: pick(one(sp, "type"), TYPE_OPTIONS),
    gateway: one(sp, "gw").slice(0, 20) || null,
    driver: pick(one(sp, "driver"), [{ value: "yes" }, { value: "no" }] as const),
    openQuery: one(sp, "query") === "1",
    sort: one(sp, "sort") === "desc" ? "desc" : "asc",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

/** Query string for filters (defaults left out). Page resets to 1 unless given. */
export function filtersToSearch(f: Partial<BookingFilters>): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.status) p.set("status", f.status);
  if (f.type) p.set("type", f.type);
  if (f.gateway) p.set("gw", f.gateway);
  if (f.driver) p.set("driver", f.driver);
  if (f.openQuery) p.set("query", "1");
  if (f.sort === "desc") p.set("sort", "desc");
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** How many filters (not search or sort) are active, for the mobile "Filters (n)" button. */
export function activeFilterCount(f: BookingFilters): number {
  return [f.from || f.to, f.status, f.type, f.gateway, f.driver, f.openQuery].filter(Boolean).length;
}
