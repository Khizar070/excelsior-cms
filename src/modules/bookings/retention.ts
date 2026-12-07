import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { acquireLock } from "@/lib/job-lock";
import { SettingKey } from "@/lib/settings";
import { wallClock } from "@/lib/time";

// Data retention (06-security.md, Data minimisation and retention). Nightly:
// - Bookings whose every journey is older than DATA_RETENTION_MONTHS: remove passenger name and
//   phone, address lines, the raw payload, notes and request bodies of reconfirm/query events;
//   delete all their booking_versions. Refs, dates, status, route (gateways, city) and prices stay
//   for accounting.
// - Other bookings: delete booking_versions older than the period, keeping the latest two (they
//   give the Amended diff).
// - api_calls older than 90 days and sync_runs older than the period are deleted.

export const DEFAULT_RETENTION_MONTHS = 12;
export const API_CALL_RETENTION_DAYS = 90;
const BATCH = 200;
/** Safety stop per run; the next night continues. */
const MAX_BATCHES = 50;

export function retentionMonths(value = process.env.DATA_RETENTION_MONTHS): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : DEFAULT_RETENTION_MONTHS;
}

/** `date` minus whole calendar months (day clamped to the month's length). */
export function subtractMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** Travel times are UK wall-clock values (journeys.pickup_at); system times are UTC. */
export function retentionCutoffs(now: Date, months: number) {
  return {
    travel: subtractMonths(wallClock(now, "Europe/London"), months),
    system: subtractMonths(now, months),
  };
}

export interface RetentionResult {
  status: "success" | "locked";
  months: number;
  bookingsAnonymised: number;
  versionsDeleted: number;
  apiCallsDeleted: number;
  syncRunsDeleted: number;
  /** True when the batch limit stopped the run early; the next run continues. */
  more: boolean;
}

/** Fields cleared on every journey of an anonymised booking. Gateways and city stay. */
const JOURNEY_PERSONAL: Prisma.JourneyUpdateManyMutationInput = {
  pickupAccomName: null,
  pickupAccomAddress1: null,
  pickupAccomAddress2: null,
  pickupAccomAddress3: null,
  pickupAccomTelephone: null,
  pickupAddressLine1: null,
  pickupAddressLine2: null,
  pickupAddressPostcode: null,
  dropoffAccomName: null,
  dropoffAccomAddress1: null,
  dropoffAccomAddress2: null,
  dropoffAccomAddress3: null,
  dropoffAccomTelephone: null,
  dropoffAddressLine1: null,
  dropoffAddressLine2: null,
  dropoffAddressPostcode: null,
  newPickupLocation: null,
  newPickupAddress1: null,
  newPickupAddress2: null,
  newPickupAddress3: null,
  additionalInfo: null,
};

async function anonymiseBatch(travelCutoff: Date, systemCutoff: Date): Promise<number> {
  const due = await db.booking.findMany({
    where: {
      anonymisedAt: null,
      OR: [{ firstPickupAt: { lt: travelCutoff } }, { firstPickupAt: null, createdAt: { lt: systemCutoff } }],
      journeys: { none: { pickupAt: { gte: travelCutoff } } },
    },
    select: { id: true, partnerRef: true },
    take: BATCH,
  });
  if (!due.length) return 0;
  const ids = due.map((b) => b.id);
  const now = new Date();

  await db.$transaction([
    ...due.map((b) =>
      db.booking.update({
        where: { id: b.id },
        data: {
          leadTitle: null,
          leadFirst: null,
          leadLast: null,
          leadName: null,
          leadPhone: null,
          // raw_hash is kept, so an unchanged re-download is not stored again.
          rawJson: { anonymised: true, ref: b.partnerRef, at: now.toISOString() },
          anonymisedAt: now,
        },
      }),
    ),
    db.journey.updateMany({ where: { bookingId: { in: ids } }, data: JOURNEY_PERSONAL }),
    db.bookingVersion.deleteMany({ where: { bookingId: { in: ids } } }),
    db.note.deleteMany({ where: { bookingId: { in: ids } } }),
    db.bookingEvent.updateMany({
      where: { bookingId: { in: ids }, type: { in: ["reconfirm", "query"] } },
      data: { payload: Prisma.DbNull },
    }),
  ]);
  return due.length;
}

/**
 * Old versions of bookings that are kept: delete those older than the cutoff except the latest
 * two. Pages through bookings by id (after `afterId`); returns the deletions and the last id seen.
 */
async function pruneVersionsBatch(systemCutoff: Date, afterId: string | null) {
  const groups = await db.bookingVersion.groupBy({
    by: ["bookingId"],
    where: { capturedAt: { lt: systemCutoff }, ...(afterId ? { bookingId: { gt: afterId } } : {}) },
    orderBy: { bookingId: "asc" },
    take: BATCH,
  });
  let deleted = 0;
  for (const g of groups) {
    const keep = await db.bookingVersion.findMany({
      where: { bookingId: g.bookingId },
      orderBy: { capturedAt: "desc" },
      take: 2,
      select: { id: true },
    });
    const { count } = await db.bookingVersion.deleteMany({
      where: { bookingId: g.bookingId, capturedAt: { lt: systemCutoff }, id: { notIn: keep.map((k) => k.id) } },
    });
    deleted += count;
  }
  return { deleted, lastId: groups.length === BATCH ? groups[groups.length - 1].bookingId : null };
}

export async function runRetention(now = new Date()): Promise<RetentionResult> {
  const months = retentionMonths();
  const empty: RetentionResult = {
    status: "locked",
    months,
    bookingsAnonymised: 0,
    versionsDeleted: 0,
    apiCallsDeleted: 0,
    syncRunsDeleted: 0,
    more: false,
  };
  const lock = await acquireLock(SettingKey.retentionLock, "retention");
  if (!lock) return empty;

  try {
    const result: RetentionResult = { ...empty, status: "success" };
    const { travel, system } = retentionCutoffs(now, months);

    let batches = 0;
    for (;;) {
      const n = await anonymiseBatch(travel, system);
      result.bookingsAnonymised += n;
      if (n < BATCH) break;
      if (++batches >= MAX_BATCHES) {
        result.more = true;
        break;
      }
      await lock.refresh();
    }

    let afterId: string | null = null;
    for (let i = 0; i < MAX_BATCHES; i++) {
      const page: { deleted: number; lastId: string | null } = await pruneVersionsBatch(system, afterId);
      result.versionsDeleted += page.deleted;
      if (!page.lastId) break;
      afterId = page.lastId;
      if (i === MAX_BATCHES - 1) result.more = true;
      await lock.refresh();
    }

    const apiCutoff = new Date(now.getTime() - API_CALL_RETENTION_DAYS * 86_400_000);
    result.apiCallsDeleted = (await db.apiCall.deleteMany({ where: { createdAt: { lt: apiCutoff } } })).count;
    result.syncRunsDeleted = (
      await db.syncRun.deleteMany({ where: { startedAt: { lt: system }, status: { not: "running" } } })
    ).count;

    console.info(
      `[retention] months=${months} anonymised=${result.bookingsAnonymised} versions=${result.versionsDeleted} api_calls=${result.apiCallsDeleted} sync_runs=${result.syncRunsDeleted}`,
    );
    return result;
  } finally {
    await lock.release();
  }
}
