// Everything about one booking for the detail page (docs/08-screens.md section 5).
import { cache } from "react";
import { db } from "@/lib/db";
import { LOCAL_NOTE_MAX } from "./limits";

export const getBookingDetail = cache(async (ref: string) => {
  return db.booking.findFirst({
    where: { partnerRef: ref },
    include: {
      journeys: { orderBy: { pickupAt: "asc" } },
      allocations: {
        where: { deallocatedAt: null },
        include: {
          driver: { select: { name: true, phoneE164: true } },
          vehicle: { select: { make: true, model: true, colour: true, registration: true } },
        },
      },
      events: { orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true } } } },
    },
  });
});

export type BookingDetail = NonNullable<Awaited<ReturnType<typeof getBookingDetail>>>;

export async function getNotes(bookingId: string) {
  return db.note.findMany({ where: { bookingId }, orderBy: { noteDateUtc: "desc" } });
}


/** Add a local (staff-only) note. Not sent to HolidayTaxis. */
export async function addLocalNote(bookingId: string, text: string, author: { id: string; name: string }) {
  const clean = text.trim();
  if (!clean) return { ok: false as const, message: "Write a note first." };
  if (clean.length > LOCAL_NOTE_MAX) return { ok: false as const, message: `Notes can be ${LOCAL_NOTE_MAX} characters at most.` };
  const exists = await db.booking.count({ where: { id: bookingId } });
  if (!exists) return { ok: false as const, message: "This booking no longer exists." };
  await db.$transaction([
    db.note.create({ data: { bookingId, noteDateUtc: new Date(), author: author.name, text: clean, source: "local" } }),
    db.bookingEvent.create({ data: { bookingId, type: "note", userId: author.id, payload: { length: clean.length } } }),
  ]);
  return { ok: true as const, message: "Note added." };
}
