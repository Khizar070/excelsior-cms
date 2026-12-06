import { db } from "@/lib/db";
import { diffJson, type FieldChange } from "./diff";
import type { NormalizedBooking, NormalizedNote, SaveOutcome } from "./types";

const PENDING = new Set(["PCON", "PAMM", "PCAN"]);

export async function ensurePartner(code: string, name: string) {
  return db.partner.upsert({ where: { code }, create: { code, name }, update: {} });
}

/** What we hold for a booking (last action and payload hash), or null if we have never seen it. */
export async function getStoredState(partnerId: string, partnerRef: string) {
  return db.booking.findUnique({
    where: { partnerId_partnerRef: { partnerId, partnerRef } },
    select: { lastActionUtc: true, rawHash: true },
  });
}

export interface SaveBookingOptions {
  /** From the partner's search summary (UTC). Only moves forward. */
  lastActionUtc?: Date | null;
  /** Partner notes; when given they replace this booking's api notes. */
  notes?: NormalizedNote[];
  now?: Date;
}

/**
 * Upsert a booking by partner + ref. When the raw payload hash changes (or the booking is new):
 * store a booking_versions row, replace journeys, replace api notes and log a `synced` event.
 */
export async function saveBooking(
  partnerId: string,
  nb: NormalizedBooking,
  opts: SaveBookingOptions = {},
): Promise<SaveOutcome> {
  const now = opts.now ?? new Date();

  return db.$transaction(async (tx) => {
    const existing = await tx.booking.findUnique({
      where: { partnerId_partnerRef: { partnerId, partnerRef: nb.ref } },
      select: { id: true, rawHash: true, status: true, lastActionUtc: true },
    });

    const lastActionUtc =
      opts.lastActionUtc && (!existing?.lastActionUtc || opts.lastActionUtc > existing.lastActionUtc)
        ? opts.lastActionUtc
        : (existing?.lastActionUtc ?? opts.lastActionUtc ?? null);

    if (existing && existing.rawHash === nb.rawHash) {
      await tx.booking.update({ where: { id: existing.id }, data: { syncedAt: now, lastActionUtc } });
      return "unchanged";
    }

    const status = nb.fields.status;
    const pickups = nb.journeys
      .map((j) => j.pickupAt)
      .filter((d): d is Date => d instanceof Date)
      .map((d) => d.getTime());
    const data = {
      ...nb.fields,
      firstPickupAt: pickups.length ? new Date(Math.min(...pickups)) : null,
      rawJson: nb.raw,
      rawHash: nb.rawHash,
      syncedAt: now,
      lastActionUtc,
      // A new pending state needs a fresh manual acknowledgement.
      ...(PENDING.has(status) ? { ackStatus: "none" as const } : {}),
    };

    const booking = existing
      ? await tx.booking.update({ where: { id: existing.id }, data })
      : await tx.booking.create({ data: { ...data, partnerId, partnerRef: nb.ref } });

    await tx.bookingVersion.create({
      data: { bookingId: booking.id, rawJson: nb.raw, rawHash: nb.rawHash, capturedAt: now },
    });

    const kinds = nb.journeys.map((j) => j.kind);
    await tx.journey.deleteMany({ where: { bookingId: booking.id, kind: { notIn: kinds } } });
    for (const j of nb.journeys) {
      await tx.journey.upsert({
        where: { bookingId_kind: { bookingId: booking.id, kind: j.kind } },
        create: { ...j, bookingId: booking.id },
        update: j,
      });
    }

    if (opts.notes) {
      await tx.note.deleteMany({ where: { bookingId: booking.id, source: "api" } });
      if (opts.notes.length) {
        await tx.note.createMany({
          data: opts.notes.map((n) => ({ ...n, bookingId: booking.id, source: "api" as const })),
        });
      }
    }

    const change: SaveOutcome = existing ? "updated" : "created";
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "synced",
        payload: { change, status, previousStatus: existing?.status ?? null },
      },
    });
    return change;
  });
}

/** Field-level changes between the two most recent versions of a booking (for the Amended view). */
export async function getLatestChanges(bookingId: string): Promise<FieldChange[] | null> {
  const [latest, previous] = await db.bookingVersion.findMany({
    where: { bookingId },
    orderBy: { capturedAt: "desc" },
    take: 2,
  });
  if (!latest || !previous) return null;
  return diffJson(previous.rawJson, latest.rawJson);
}

