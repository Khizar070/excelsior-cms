// Accept a pending booking (manual admin action only, never automatic).
//
// 1. Claim the booking (ack_status -> sending) so a double click, a second tab or a bulk run
//    cannot send the same status twice. A claim older than 2 minutes counts as abandoned.
// 2. PUT the target status (PCON->ACON, PAMM->AAMM, PCAN->ACAN) for this one booking.
// 3. Record the outcome in booking_events (status_ack) and update the booking.
// 4. For an accepted cancellation with a driver: de-allocate at HolidayTaxis (if the allocation
//    was ever sent there), then end the local allocations, recorded as a `deallocation` event.

import { db } from "@/lib/db";
import { ACK_TARGET, deallocateAll, describeFailure, isPendingStatus, sendStatus, type AckTarget, type HtxWriteResult, type PendingStatus } from "./actions";
import type { HtxClient } from "./client";
import { htx } from "./client";

const STALE_CLAIM_MS = 2 * 60 * 1000;

export interface AcceptInput {
  bookingId: string;
  /** The status the user saw in the confirmation dialog. */
  expectedStatus: PendingStatus;
  userId: string;
}

export type AcceptResult =
  | {
      ok: true;
      ref: string;
      from: PendingStatus;
      to: AckTarget;
      /** Set when the booking had a driver and the cancellation was accepted. */
      driverRemoval?: { ok: boolean; message: string };
    }
  | { ok: false; ref: string | null; message: string };

function jsonResult(r: HtxWriteResult) {
  return { ok: r.ok, httpStatus: r.httpStatus, category: r.category, errors: r.errors, warnings: r.warnings };
}

export async function acceptBooking(input: AcceptInput, client?: HtxClient): Promise<AcceptResult> {
  const booking = await db.booking.findUnique({
    where: { id: input.bookingId },
    select: {
      id: true,
      partnerRef: true,
      status: true,
      allocations: { where: { deallocatedAt: null }, select: { id: true, sentAt: true, driverId: true } },
    },
  });
  if (!booking) return { ok: false, ref: null, message: "This booking no longer exists. Refresh the list." };

  const ref = booking.partnerRef;
  if (booking.status !== input.expectedStatus) {
    return {
      ok: false,
      ref,
      message: `Booking ${ref} changed since the list loaded (it is now ${booking.status}). Refresh and check it again.`,
    };
  }
  if (!isPendingStatus(booking.status)) {
    return { ok: false, ref, message: `Booking ${ref} does not need accepting.` };
  }
  const from = booking.status;
  const to = ACK_TARGET[from];

  const claimed = await db.booking.updateMany({
    where: {
      id: booking.id,
      status: from,
      OR: [
        { ackStatus: { in: ["none", "failed"] } },
        { ackStatus: "sending", updatedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) } },
      ],
    },
    data: { ackStatus: "sending" },
  });
  if (claimed.count === 0) {
    return { ok: false, ref, message: `Booking ${ref} is already being accepted. Wait a moment and refresh.` };
  }

  let http: HtxClient;
  try {
    http = client ?? htx();
  } catch {
    await db.booking.update({ where: { id: booking.id }, data: { ackStatus: "failed" } });
    return { ok: false, ref, message: "The HolidayTaxis connection is not configured on the server. Nothing was sent." };
  }

  const result = await sendStatus(ref, to, http);

  if (!result.ok) {
    await db.$transaction([
      db.booking.update({ where: { id: booking.id }, data: { ackStatus: "failed" } }),
      db.bookingEvent.create({
        data: { bookingId: booking.id, type: "status_ack", userId: input.userId, payload: { from, to }, result: jsonResult(result) },
      }),
    ]);
    return { ok: false, ref, message: describeFailure(result, `set ${to}`) };
  }

  await db.$transaction([
    db.booking.update({ where: { id: booking.id }, data: { status: to, ackStatus: "sent" } }),
    db.bookingEvent.create({
      data: { bookingId: booking.id, type: "status_ack", userId: input.userId, payload: { from, to }, result: jsonResult(result) },
    }),
  ]);

  const withDriver = booking.allocations.filter((a) => a.driverId);
  if (to !== "ACAN" || withDriver.length === 0) return { ok: true, ref, from, to };

  // Cancellation accepted: remove the driver. Only call HolidayTaxis if it ever received the allocation.
  const sentToPartner = booking.allocations.some((a) => a.sentAt);
  const removal = sentToPartner ? await deallocateAll(ref, http) : null;

  if (removal && !removal.ok) {
    await db.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "deallocation",
        userId: input.userId,
        payload: { reason: "cancellation accepted", scope: "all" },
        result: jsonResult(removal),
      },
    });
    return {
      ok: true,
      ref,
      from,
      to,
      driverRemoval: {
        ok: false,
        message: `Cancellation accepted, but removing the driver failed. ${describeFailure(removal, "remove the driver")} The driver is still assigned here.`,
      },
    };
  }

  await db.$transaction([
    db.allocation.updateMany({
      where: { bookingId: booking.id, deallocatedAt: null },
      data: { deallocatedAt: new Date(), ...(removal ? { httpStatus: removal.httpStatus } : {}) },
    }),
    db.bookingEvent.create({
      data: {
        bookingId: booking.id,
        type: "deallocation",
        userId: input.userId,
        payload: { reason: "cancellation accepted", scope: "all", sentToPartner },
        result: removal ? jsonResult(removal) : { ok: true, localOnly: true },
      },
    }),
  ]);
  return {
    ok: true,
    ref,
    from,
    to,
    driverRemoval: {
      ok: true,
      message: sentToPartner ? "Driver removed at HolidayTaxis." : "Driver removed (it had not been sent to HolidayTaxis).",
    },
  };
}
