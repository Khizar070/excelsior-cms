// Dashboard data (docs/08-screens.md section 2). All counts come from our database.
import { db } from "@/lib/db";
import { addDays, dateInZone, wallClock } from "@/lib/time";
import { jobsOnDay, type Job } from "@/modules/bookings/jobs";
import { listPending, travelsWithin } from "@/modules/bookings/pending";

const UK = "Europe/London";

export interface DaySummary {
  date: string;
  jobs: Job[];
  withoutDriver: number;
}

export interface OpenQuery {
  bookingId: string;
  ref: string;
  firstPickupAt: Date | null;
  /** Most recent HolidayTaxis note, which normally explains the query */
  latestNote: string | null;
  latestNoteAt: Date | null;
}

export interface DashboardData {
  /** Local UK wall-clock time when the data was read */
  nowLocal: Date;
  today: DaySummary;
  tomorrow: DaySummary;
  needs: { PCON: number; PAMM: number; PCAN: number; cancelWithDriver: number };
  /** Pending bookings travelling within 24 h (or already past their pickup) */
  urgent: number;
  /** Urgent pending bookings per status, for the red highlight on the tiles */
  urgentByStatus: { PCON: number; PAMM: number; PCAN: number };
  openQueries: OpenQuery[];
  sync: {
    lastRun: { startedAt: Date; finishedAt: Date | null; status: string; bookingsChanged: number; bookingsSeen: number } | null;
    lastSuccessAt: Date | null;
  };
}

function summary(date: string, jobs: Job[]): DaySummary {
  return { date, jobs, withoutDriver: jobs.filter((j) => !j.driverName).length };
}

export async function getDashboard(now = new Date()): Promise<DashboardData> {
  const todayYmd = dateInZone(now, UK);
  const tomorrowYmd = addDays(todayYmd, 1);
  const nowLocal = wallClock(now, UK);

  const [todayJobs, tomorrowJobs, pending, queries, lastRun, lastSuccess] = await Promise.all([
    jobsOnDay(todayYmd),
    jobsOnDay(tomorrowYmd),
    listPending(),
    db.booking.findMany({
      where: { hasOpenQuery: true, status: { not: "ACAN" } },
      select: {
        id: true,
        partnerRef: true,
        journeys: { select: { pickupAt: true }, orderBy: { pickupAt: "asc" }, take: 1 },
        notes: { where: { source: "api" }, orderBy: { noteDateUtc: "desc" }, take: 1, select: { text: true, noteDateUtc: true } },
      },
      take: 20,
    }),
    db.syncRun.findFirst({
      orderBy: { startedAt: "desc" },
      select: { startedAt: true, finishedAt: true, status: true, bookingsChanged: true, bookingsSeen: true },
    }),
    db.syncRun.findFirst({ where: { status: "success", kind: { not: "reconcile" } }, orderBy: { startedAt: "desc" }, select: { startedAt: true, finishedAt: true } }),
  ]);

  const urgentList = pending.filter((p) => travelsWithin(p.firstPickupAt, nowLocal));
  const count = (s: string) => pending.filter((p) => p.status === s).length;

  return {
    nowLocal,
    today: summary(todayYmd, todayJobs),
    tomorrow: summary(tomorrowYmd, tomorrowJobs),
    needs: {
      PCON: count("PCON"),
      PAMM: count("PAMM"),
      PCAN: count("PCAN"),
      cancelWithDriver: pending.filter((p) => p.status === "PCAN" && p.drivers.length > 0).length,
    },
    urgent: urgentList.length,
    urgentByStatus: {
      PCON: urgentList.filter((p) => p.status === "PCON").length,
      PAMM: urgentList.filter((p) => p.status === "PAMM").length,
      PCAN: urgentList.filter((p) => p.status === "PCAN").length,
    },
    openQueries: queries
      .map((q) => ({
        bookingId: q.id,
        ref: q.partnerRef,
        firstPickupAt: q.journeys[0]?.pickupAt ?? null,
        latestNote: q.notes[0]?.text ?? null,
        latestNoteAt: q.notes[0]?.noteDateUtc ?? null,
      }))
      .sort((a, b) => (a.firstPickupAt?.getTime() ?? Infinity) - (b.firstPickupAt?.getTime() ?? Infinity)),
    sync: {
      lastRun,
      lastSuccessAt: lastSuccess ? (lastSuccess.finishedAt ?? lastSuccess.startedAt) : null,
    },
  };
}
