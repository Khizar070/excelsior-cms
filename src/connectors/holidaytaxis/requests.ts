// Request bodies for PUT /bookings/{ref} (schema `booking-request-update-individual`, 2026-A).
// Pure and client-safe: the confirmation dialogs preview exactly what the server builds and sends.
// Rules: docs/02-holidaytaxis-api.md 2.8 (pickup) and 2.9 (queries).

// ───────────────────────── Reconfirm pickup ─────────────────────────

export interface ReconfirmInput {
  /** Local UK pickup time, "YYYY-MM-DDTHH:MM" (from date + time inputs) */
  pickupLocal: string;
  accommodation: string;
  address1: string;
  address2: string;
  address3: string;
}

export interface ReconfirmBody {
  newpickupaccom: string;
  newpickupaddress1: string;
  newpickupaddress2: string | null;
  newpickupaddress3: string | null;
  departure: { pickupdate: string };
}

const LOCAL_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Problems with the form, or an empty list. Accommodation and address line 1 are required because omitted fields become null at HolidayTaxis. */
export function reconfirmProblems(i: ReconfirmInput): string[] {
  const p: string[] = [];
  if (!LOCAL_MINUTE.test(i.pickupLocal)) p.push("Enter the pickup date and time.");
  if (!i.accommodation.trim()) p.push("Enter the pickup accommodation or building name.");
  if (!i.address1.trim()) p.push("Enter the first line of the pickup address.");
  for (const [k, v] of Object.entries(i)) if (v.length > 255) p.push(`${k} is too long (255 characters at most).`);
  return p;
}

/** The pickup fields are always sent together (2.8): accommodation, address lines 1-3 and departure.pickupdate. */
export function buildReconfirmBody(i: ReconfirmInput): ReconfirmBody {
  const opt = (v: string) => (v.trim() ? v.trim() : null);
  return {
    newpickupaccom: i.accommodation.trim(),
    newpickupaddress1: i.address1.trim(),
    newpickupaddress2: opt(i.address2),
    newpickupaddress3: opt(i.address3),
    departure: { pickupdate: `${i.pickupLocal}:00` },
  };
}

// ───────────────────────── Booking queries ─────────────────────────

export const QUERY_TYPES = [
  { value: "general", label: "General query", note: "required", hint: "Opens a general query with your note. Use only when HolidayTaxis must act." },
  { value: "flightnoquery", label: "Flight number wrong or missing", note: "optional" },
  { value: "wrongresort", label: "Wrong resort", note: "required", hint: "Explain what is wrong with the resort." },
  { value: "ratediscrepancy", label: "Rate discrepancy", note: "required", hint: "Explain what is wrong with the rate." },
  { value: "mandatorychildseat", label: "Mandatory child seat missing", note: "optional" },
  { value: "missingaccommodation", label: "Accommodation missing", note: "optional" },
  { value: "missingcruiseshipname", label: "Cruise ship name missing", note: "optional" },
  { value: "shuttletoprivateaddress", label: "Shuttle booked to a private address", note: "optional" },
  { value: "noshowarrival", label: "No-show on arrival", note: "optional", hint: "Only after the arrival pickup time." },
  { value: "noshowdeparture", label: "No-show on departure", note: "optional", hint: "Only after the departure pickup time." },
] as const;

export type QueryType = (typeof QUERY_TYPES)[number]["value"];
export type QueryFlag = Exclude<QueryType, "general">;

/** Single update: `notes` is an array (the batch update uses `notes.note` instead). One element, one query type. */
export interface QueryBody {
  notes: [Partial<Record<QueryFlag, 1>> & { notecontent?: string }];
}

export const QUERY_NOTE_MAX = 2000;

export function queryType(value: string) {
  return QUERY_TYPES.find((q) => q.value === value);
}

export interface QueryContext {
  /** Local pickup times (wall clock); null when the booking has no such journey */
  arrivalPickupAt: Date | null;
  departurePickupAt: Date | null;
  hasArrival: boolean;
  hasDeparture: boolean;
  /** Local UK wall-clock now */
  nowLocal: Date;
}

/** Why this query type cannot be raised now, or null when it can. */
export function queryBlocked(type: QueryType, ctx: QueryContext): string | null {
  if (type === "noshowarrival") {
    if (!ctx.hasArrival) return "This booking has no arrival journey.";
    if (!ctx.arrivalPickupAt || ctx.arrivalPickupAt > ctx.nowLocal) return "Allowed only after the arrival pickup time.";
  }
  if (type === "noshowdeparture") {
    if (!ctx.hasDeparture) return "This booking has no departure journey.";
    if (!ctx.departurePickupAt || ctx.departurePickupAt > ctx.nowLocal) return "Allowed only after the departure pickup time.";
  }
  return null;
}

export function queryProblems(type: string, note: string, ctx: QueryContext): string[] {
  const q = queryType(type);
  if (!q) return ["Choose a query type."];
  const p: string[] = [];
  const blocked = queryBlocked(q.value, ctx);
  if (blocked) p.push(blocked);
  if (q.note === "required" && !note.trim()) p.push("A note is required for this query type.");
  if (note.length > QUERY_NOTE_MAX) p.push(`The note is too long (${QUERY_NOTE_MAX} characters at most).`);
  return p;
}

/** One query type per request (2.9). A note without a flag opens a general query. */
export function buildQueryBody(type: QueryType, note: string): QueryBody {
  const text = note.trim();
  if (type === "general") return { notes: [{ notecontent: text }] };
  return { notes: [{ [type]: 1, ...(text ? { notecontent: text } : {}) }] };
}
