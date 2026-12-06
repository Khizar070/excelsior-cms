// Booking actions from the detail page (manual admin actions only):
// reconfirm pickup (2.8), raise a query (2.9) and refresh notes on open.
// Inputs are validated again here; the request body is built by requests.ts (same as the preview).
// Every attempt is recorded in booking_events with the HolidayTaxis result.

import { db } from "@/lib/db";
import { wallClock } from "@/lib/time";
import { saveBooking } from "@/modules/bookings/repo";
import { describeFailure, fetchNotes, sendUpdate, type HtxUpdateResult, type HtxWriteResult } from "./actions";
import { htx, isMockMode, type HtxClient } from "./client";
import { mapBookingResponse, mapNotesResponse } from "./mapper";
import {
  buildQueryBody,
  buildReconfirmBody,
  queryProblems,
  queryType,
  reconfirmProblems,
  type QueryContext,
  type QueryType,
  type ReconfirmInput,
} from "./requests";

export type OpResult = { ok: true; message: string } | { ok: false; message: string };

function jsonResult(r: HtxWriteResult) {
  return { ok: r.ok, httpStatus: r.httpStatus, category: r.category, errors: r.errors, warnings: r.warnings };
}

function client(): HtxClient | null {
  try {
    return htx();
  } catch {
    return null;
  }
}

const NOT_CONFIGURED: OpResult = { ok: false, message: "The HolidayTaxis connection is not configured on the server. Nothing was sent." };

async function loadBooking(bookingId: string) {
  return db.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      partnerId: true,
      partnerRef: true,
      status: true,
      journeys: { select: { kind: true, pickupAt: true } },
    },
  });
}

/**
 * HolidayTaxis answers an update with the full booking. Store it when it is the booking we
 * asked about, so the page shows the new state before the next sync. The Prism mock returns an
 * example booking with another ref, which is not stored.
 */
async function storeReturned(partnerId: string, ref: string, r: HtxUpdateResult): Promise<boolean> {
  if (!r.ok || !r.data) return false;
  try {
    const { booking } = mapBookingResponse(r.data);
    if (booking.ref !== ref) return false;
    await saveBooking(partnerId, booking);
    return true;
  } catch {
    return false;
  }
}

export function queryContext(journeys: { kind: string; pickupAt: Date | null }[], now = new Date()): QueryContext {
  const arrival = journeys.find((j) => j.kind === "arrival");
  const departure = journeys.find((j) => j.kind === "departure");
  return {
    hasArrival: !!arrival,
    hasDeparture: !!departure,
    arrivalPickupAt: arrival?.pickupAt ?? null,
    departurePickupAt: departure?.pickupAt ?? null,
    nowLocal: wallClock(now, "Europe/London"),
  };
}

// ───────────────────────── Reconfirm pickup ─────────────────────────

export async function reconfirmPickup(bookingId: string, input: ReconfirmInput, userId: string, http?: HtxClient): Promise<OpResult> {
  const b = await loadBooking(bookingId);
  if (!b) return { ok: false, message: "This booking no longer exists." };
  if (!b.journeys.some((j) => j.kind === "departure")) {
    return { ok: false, message: "Only bookings with a departure journey have a pickup to reconfirm." };
  }
  if (b.status === "PCAN" || b.status === "ACAN") return { ok: false, message: "This booking is cancelled." };
  const problems = reconfirmProblems(input);
  if (problems.length) return { ok: false, message: problems.join(" ") };

  const c = http ?? client();
  if (!c) return NOT_CONFIGURED;
  const body = buildReconfirmBody(input);
  const r = await sendUpdate(b.partnerRef, body, c);
  const stored = await storeReturned(b.partnerId, b.partnerRef, r);
  await db.bookingEvent.create({
    data: { bookingId: b.id, type: "reconfirm", userId, payload: { ...body }, result: { ...jsonResult(r), stored } },
  });
  if (!r.ok) return { ok: false, message: describeFailure(r, "reconfirm the pickup") };
  return {
    ok: true,
    message: stored
      ? `Pickup reconfirmed for ${b.partnerRef}.`
      : `Pickup reconfirmed for ${b.partnerRef}. The booking details update at the next sync.`,
  };
}

// ───────────────────────── Raise a query ─────────────────────────

export async function raiseQuery(bookingId: string, type: string, note: string, userId: string, http?: HtxClient): Promise<OpResult> {
  const b = await loadBooking(bookingId);
  if (!b) return { ok: false, message: "This booking no longer exists." };
  const problems = queryProblems(type, note, queryContext(b.journeys));
  if (problems.length) return { ok: false, message: problems.join(" ") };

  const c = http ?? client();
  if (!c) return NOT_CONFIGURED;
  const body = buildQueryBody(type as QueryType, note);
  const r = await sendUpdate(b.partnerRef, body, c);
  const stored = await storeReturned(b.partnerId, b.partnerRef, r);
  await db.bookingEvent.create({
    data: { bookingId: b.id, type: "query", userId, payload: { queryType: type, ...body }, result: { ...jsonResult(r), stored } },
  });
  if (!r.ok) return { ok: false, message: describeFailure(r, "raise the query") };
  return { ok: true, message: `${queryType(type)?.label ?? "Query"} raised for ${b.partnerRef}.` };
}

// ───────────────────────── Notes ─────────────────────────

const NOTES_FRESH_MS = 60_000;
const lastNotesRefresh = new Map<string, number>();

export type NotesRefresh = "refreshed" | "recent" | "failed" | "not_configured";

/**
 * Replace this booking's HolidayTaxis notes with a fresh copy (GET /bookings/notes/{ref}).
 * Skipped when refreshed in the last minute (reloads, back/forward), to save API calls.
 * Local notes are never touched.
 */
export async function refreshNotes(bookingId: string, ref: string, http?: HtxClient): Promise<NotesRefresh> {
  const last = lastNotesRefresh.get(bookingId);
  if (last && Date.now() - last < NOTES_FRESH_MS) return "recent";
  const c = http ?? client();
  if (!c) return "not_configured";

  const r = await fetchNotes(ref, c);
  if (!r.ok) return "failed";
  const { notes } = mapNotesResponse(r.data);
  lastNotesRefresh.set(bookingId, Date.now());
  // The Prism mock returns example notes for every ref; keep the demo notes in mock mode.
  if (isMockMode() && ref.startsWith("DEMO-")) return "refreshed";

  await db.$transaction([
    db.note.deleteMany({ where: { bookingId, source: "api" } }),
    ...(notes.length ? [db.note.createMany({ data: notes.map((n) => ({ ...n, bookingId, source: "api" as const })) })] : []),
  ]);
  return "refreshed";
}
