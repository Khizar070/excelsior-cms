// "What changed" for an amended HolidayTaxis booking: field-level diff of two stored payloads
// (booking_versions.raw_json, the `booking` object of 2.6) turned into labelled, formatted rows.
// The diff itself is partner-agnostic (modules/bookings/diff.ts); labels and paths are HolidayTaxis'.

import { formatMoney, formatTravel } from "@/lib/format";
import { parseNaiveDateTime } from "@/lib/time";
import { diffJson } from "@/modules/bookings/diff";

export interface ChangeRow {
  label: string;
  before: string;
  after: string;
}

/** Fields that change on every amendment or carry no meaning for the driver plan. */
const IGNORE = [
  "general.status",
  "general.datebooked",
  "general.datelastmodified",
  "general.datecancelled",
  "notes",
  "hasopenquery",
];

const SECTION: Record<string, string> = { arrival: "Arrival", departure: "Departure", tailormade: "Transfer" };

const LEAF: Record<string, string> = {
  "pickup.arrivaldate": "arrival time",
  "pickup.pickupdate": "pickup time",
  "pickup.transferdate": "pickup time",
  "dropoff.departuredate": "flight departure time",
  "pickup.flightnumber": "flight number",
  "dropoff.flightnumber": "flight number",
  "pickup.trainnumber": "train number",
  "dropoff.trainnumber": "train number",
  "pickup.shipname": "ship",
  "dropoff.shipname": "ship",
  "pickup.gateway.name": "pickup point",
  "dropoff.gateway.name": "drop-off point",
  "pickup.flightorigingateway.name": "flight from",
  "dropoff.flightdestinationgateway.name": "flight to",
  "pickup.accommodation.name": "pickup accommodation",
  "dropoff.accommodation.name": "drop-off accommodation",
  "pickup.newpickupaddress.location": "new pickup location",
  "additionalinfo": "additional info",
};

const GENERAL: Record<string, string> = {
  "general.passengers.adults": "Adults",
  "general.passengers.children": "Children",
  "general.passengers.infants": "Infants",
  "general.vehicle.name": "Vehicle",
  "general.vehicle.unitcount": "Vehicle count",
  "general.vehicle.unittype": "Unit type",
  "general.bookingtype": "Booking type",
  "general.leadpassenger.name": "Lead passenger",
  "general.leadpassenger.telephone": "Passenger phone",
  "general.language": "Language",
  "costs.transfer": "Transfer price",
  "costs.optionalextras": "Extras price",
  "costs.credits": "Credits",
  "costs.currencycode": "Currency",
};

const TIME_LEAVES = /(arrivaldate|pickupdate|transferdate|departuredate)$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function get(obj: unknown, path: string[]): unknown {
  return path.reduce<unknown>((o, k) => (isRecord(o) ? o[k] : undefined), obj);
}

function plain(v: unknown): string {
  if (v === null || v === undefined || v === "") return "none";
  return String(v);
}

function time(v: unknown): string {
  if (typeof v !== "string" || !v) return "none";
  try {
    return formatTravel(parseNaiveDateTime(v).date);
  } catch {
    return v;
  }
}

function extras(section: unknown): string {
  const list = isRecord(section) ? section.optionalextras : null;
  const items = Array.isArray(list) ? list : isRecord(list) ? Object.values(list) : [];
  const text = items
    .filter(isRecord)
    .map((e) => `${e.quantity ?? 1} x ${e.extra ?? "extra"}`)
    .join(", ");
  return text || "none";
}

function addressLabel(path: string): string | null {
  // e.g. dropoff.accommodation.address1, tailormade pickup.address.line1
  const m = /^(pickup|dropoff)\.(accommodation|address|newpickupaddress)\.(address\d|line\d|city|postcode)$/.exec(path);
  if (!m) return null;
  return `${m[1] === "pickup" ? "pickup" : "drop-off"} address`;
}

/**
 * Labelled changes from `before` to `after`. Address lines are merged into one row per address,
 * extras into one row, and times/money are formatted. Unknown paths keep a readable fallback label.
 */
export function describeChanges(before: unknown, after: unknown): ChangeRow[] {
  const rows: ChangeRow[] = [];
  const seen = new Set<string>();
  const add = (key: string, row: ChangeRow) => {
    if (seen.has(key) || row.before === row.after) return;
    seen.add(key);
    rows.push(row);
  };

  const decimals = Number(get(after, ["costs", "decimalplaces"]) ?? 2) || 2;
  const currency = (get(after, ["costs", "currencycode"]) as string | null) ?? null;

  for (const c of diffJson(before, after, { ignore: IGNORE })) {
    const [head, ...rest] = c.path.split(".");
    const sub = rest.join(".");

    if (head in SECTION) {
      const section = SECTION[head];
      if (sub.startsWith("optionalextras")) {
        add(`${head}.extras`, { label: `${section} extras`, before: extras(get(before, [head])), after: extras(get(after, [head])) });
        continue;
      }
      const addr = addressLabel(sub);
      if (addr) {
        const base = sub.split(".").slice(0, 2);
        const join = (root: unknown) => {
          const o = get(root, [head, ...base]);
          if (!isRecord(o)) return "none";
          const text = ["address1", "address2", "address3", "line1", "line2", "city", "postcode"]
            .map((k) => o[k])
            .filter((v) => typeof v === "string" && v)
            .join(", ");
          return text || "none";
        };
        add(`${head}.${base.join(".")}`, { label: `${section} ${addr}`, before: join(before), after: join(after) });
        continue;
      }
      const leaf = LEAF[sub] ?? sub.replace(/[._]/g, " ");
      const fmt = TIME_LEAVES.test(sub) ? time : plain;
      add(c.path, { label: `${section} ${leaf}`, before: fmt(c.before), after: fmt(c.after) });
      continue;
    }

    const label = GENERAL[c.path] ?? c.path.replace(/^general\./, "").replace(/[._]/g, " ");
    const isMoney = c.path.startsWith("costs.") && c.path !== "costs.currencycode" && c.path !== "costs.decimalplaces";
    const fmt = (v: unknown) => (isMoney && typeof v === "number" ? formatMoney(v, decimals, currency) : plain(v));
    add(c.path, { label: label.charAt(0).toUpperCase() + label.slice(1), before: fmt(c.before), after: fmt(c.after) });
  }
  return rows;
}

/** The status in a stored payload (general.status). */
export function payloadStatus(raw: unknown): string | null {
  const s = get(raw, ["general", "status"]);
  return typeof s === "string" ? s : null;
}
