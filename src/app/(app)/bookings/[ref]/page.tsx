import { Baby, CalendarClock, MessageSquareWarning, Phone, Plane, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { StatusBadge } from "@/components/bookings/status-badge";
import { CopyButton } from "@/components/copy-button";
import { AssignButton } from "@/components/dispatch/assign-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { refreshNotes, queryContext } from "@/connectors/holidaytaxis/booking-ops";
import { queryType } from "@/connectors/holidaytaxis/requests";
import { requireUser } from "@/lib/auth/session";
import { formatMoney, formatPassengerPhone, formatPax, formatPaxTotal, formatSystem, formatTravel, formatVehicleName, telHref } from "@/lib/format";
import { getBookingDetail, getNotes, type BookingDetail } from "@/modules/bookings/detail";
import { journeyAssignModels } from "@/modules/dispatch/assign-model";
import { fleetOptions, type FleetOptions } from "@/modules/dispatch/fleet";
import { sendState } from "@/modules/dispatch/status";
import type { AssignModel } from "@/modules/dispatch/assign-model";
import { BOOKING_TYPE_LABEL, JOURNEY_LABEL, dropoffPlace, extrasOf, formatExtras, pickupPlace, seatCount, transportLine } from "@/modules/bookings/present";
import { AddNote } from "./add-note";
import { BookingActions, type ActionsModel } from "./booking-actions";

export async function generateMetadata({ params }: PageProps<"/bookings/[ref]">): Promise<Metadata> {
  const { ref } = await params;
  return { title: `${decodeURIComponent(ref)} · Excelsior` };
}

export default function BookingPage({ params }: PageProps<"/bookings/[ref]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}

type Journey = BookingDetail["journeys"][number];
type Allocation = BookingDetail["allocations"][number];

const PENDING = ["PCON", "PAMM", "PCAN"] as const;
type PendingStatus = (typeof PENDING)[number];
const isPending = (s: string): s is PendingStatus => (PENDING as readonly string[]).includes(s);

async function Detail({ params }: { params: PageProps<"/bookings/[ref]">["params"] }) {
  await requireUser();
  const { ref: rawRef } = await params;
  const ref = decodeURIComponent(rawRef);
  const b = await getBookingDetail(ref);
  if (!b) notFound();

  const [assign, fleet] = await Promise.all([journeyAssignModels(b.id), fleetOptions()]);
  const departure = b.journeys.find((j) => j.kind === "departure");
  const qc = queryContext(b.journeys);
  const drivers = b.allocations.flatMap((a) => (a.driver ? [a.driver.name] : []));
  const first = b.journeys[0];

  const model: ActionsModel = {
    id: b.id,
    ref: b.partnerRef,
    accept: isPending(b.status)
      ? {
          id: b.id,
          ref: b.partnerRef,
          status: b.status,
          typeLabel: BOOKING_TYPE_LABEL[b.bookingType] ?? b.bookingType,
          leadName: b.leadName,
          pax: formatPaxTotal(b.adults, b.children, b.infants),
          paxDetail: formatPax(b.adults, b.children, b.infants),
          vehicleName: formatVehicleName(b.vehicleName),
          pickupLabel: formatTravel(b.firstPickupAt),
          urgent: false,
          passed: false,
          journeys: first
            ? [{ kindLabel: JOURNEY_LABEL[first.kind], pickupLabel: formatTravel(first.pickupAt), from: pickupPlace(first), to: dropoffPlace(first), transport: null }]
            : [],
          drivers,
          changes: null,
        }
      : null,
    reconfirm:
      departure && b.status !== "PCAN" && b.status !== "ACAN"
        ? {
            pickupLocal: (departure.pickupLocal ?? "").slice(0, 16),
            accommodation: departure.newPickupLocation ?? departure.pickupAccomName ?? "",
            address1: departure.newPickupAddress1 ?? departure.pickupAccomAddress1 ?? departure.pickupAddressLine1 ?? "",
            address2: departure.newPickupAddress2 ?? departure.pickupAccomAddress2 ?? departure.pickupAddressLine2 ?? "",
            address3: departure.newPickupAddress3 ?? departure.pickupAccomAddress3 ?? departure.pickupAddressCity ?? "",
          }
        : null,
    query: {
      hasArrival: qc.hasArrival,
      hasDeparture: qc.hasDeparture,
      arrivalPickupAt: qc.arrivalPickupAt?.toISOString() ?? null,
      departurePickupAt: qc.departurePickupAt?.toISOString() ?? null,
      nowLocal: qc.nowLocal.toISOString(),
    },
    assign,
    canAssign: b.status !== "PCAN" && b.status !== "ACAN",
  };

  return (
    // data-bottom-nav: keeps the bottom tab bar (and the room for it) up to lg on this page; see BottomTabs.
    <div data-bottom-nav className="flex flex-col gap-4 pb-24 lg:pb-0">
      <Header b={b} actions={<BookingActions model={model} fleet={fleet} />} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          {b.journeys.length ? (
            b.journeys.map((j) => (
              <JourneyCard
                key={j.id}
                j={j}
                allocations={b.allocations.filter((a) => a.journeyId === j.id || a.journeyId === null)}
                assign={assign.find((a) => a.journeyId === j.id)}
                fleet={fleet}
              />
            ))
          ) : (
            <Card>
              <CardContent className="text-sm text-muted-foreground">No journeys on this booking.</CardContent>
            </Card>
          )}
          <Passengers b={b} />
          <VehicleExtras b={b} />
          <Price b={b} />
        </div>
        {/* Notes, history and dates stay in view while the journeys scroll (desktop). */}
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100svh-6rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:p-px">
          <Suspense fallback={<NotesSkeleton />}>
            <Notes bookingId={b.id} bookingRef={b.partnerRef} />
          </Suspense>
          <History b={b} />
          <Dates b={b} />
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Header ─────────────────────────

function Header({ b, actions }: { b: BookingDetail; actions: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Link href="/bookings" className="w-fit text-sm text-link hover:underline">
          ← Bookings
        </Link>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <h1 className="font-mono text-xl font-bold break-all lg:text-2xl">{b.partnerRef}</h1>
          <CopyButton value={b.partnerRef} label={`Copy ref ${b.partnerRef}`} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={b.status} />
          <Badge variant="outline">{BOOKING_TYPE_LABEL[b.bookingType] ?? b.bookingType}</Badge>
          {b.hasOpenQuery ? (
            <Badge variant="outline" className="border-status-query-foreground/40 bg-status-query text-status-query-foreground">
              <MessageSquareWarning aria-hidden />
              Open query
            </Badge>
          ) : null}
          {b.ackStatus === "failed" ? (
            <Badge variant="destructive">Last accept failed</Badge>
          ) : null}
        </div>
        {b.bookingReference || b.orderRef ? (
          <p className="text-sm text-muted-foreground">
            {b.bookingReference ? (
              <>
                Booking reference <span className="font-mono text-foreground">{b.bookingReference}</span>
              </>
            ) : null}
            {b.bookingReference && b.orderRef ? " · " : null}
            {b.orderRef ? (
              <>
                Order <span className="font-mono text-foreground">{b.orderRef}</span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      {actions}
    </header>
  );
}

// ───────────────────────── Sections ─────────────────────────

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">
          <h2>{title}</h2>
        </CardTitle>
        {action}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">{children}</CardContent>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  // Below sm the label sits above a full-width value; side by side from sm.
  return (
    <div className="grid gap-0.5 sm:grid-cols-[7.5rem_1fr] sm:gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function lines(...parts: (string | null | undefined)[]) {
  const shown = parts.filter(Boolean);
  return shown.length ? shown.join(", ") : null;
}

function pickupAddress(j: Journey) {
  return lines(
    j.pickupAccomAddress1, j.pickupAccomAddress2, j.pickupAccomAddress3,
    j.pickupAddressLine1, j.pickupAddressLine2, j.pickupAddressCity, j.pickupAddressPostcode,
  );
}

function dropoffAddress(j: Journey) {
  return lines(
    j.dropoffAccomAddress1, j.dropoffAccomAddress2, j.dropoffAccomAddress3,
    j.dropoffAddressLine1, j.dropoffAddressLine2, j.dropoffAddressCity, j.dropoffAddressPostcode,
  );
}

function gateway(name: string | null, code: string | null) {
  if (!name && !code) return null;
  return (
    <>
      {name}
      {code ? <span className="font-mono text-muted-foreground"> {code}</span> : null}
    </>
  );
}

/** A local "YYYY-MM-DDTHH:MM:SS" as received, shown like other travel times (no time-zone conversion). */
function localText(s: string) {
  const d = new Date(`${s.slice(0, 19)}Z`);
  return Number.isNaN(d.getTime()) ? s : formatTravel(d);
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono">{children}</span>;
}

function JourneyCard({ j, allocations, assign, fleet }: { j: Journey; allocations: Allocation[]; assign?: AssignModel; fleet: FleetOptions }) {
  const transport = transportLine(j);
  const newPickup = !!(j.newPickupLocation || j.newPickupAddress1);
  const extras = extrasOf(j.optionalExtrasJson);

  return (
    <Section title={JOURNEY_LABEL[j.kind]} action={assign ? <AssignButton model={assign} fleet={fleet} size="sm" /> : undefined}>
      <dl className="flex flex-col gap-2">
        <Row label={j.kind === "arrival" ? "Arrival pickup" : "Pickup"}>
          <span className={newPickup && j.kind === "departure" ? "rounded bg-status-amended px-1.5 py-0.5 font-semibold text-status-amended-foreground" : "font-semibold"}>
            {formatTravel(j.pickupAt)}
          </span>
          {newPickup && j.kind === "departure" ? <span className="ml-2 text-xs text-muted-foreground">Reconfirmed pickup</span> : null}
        </Row>
        {j.kind === "arrival" ? (
          <>
            <Row label="Gateway">{gateway(j.pickupGatewayName, j.pickupGatewayCode) ?? "Not given"}</Row>
            {transport ? (
              <Row label="Flight">
                <Plane className="mr-1 inline size-3.5" aria-hidden />
                <Mono>{transport}</Mono>
              </Row>
            ) : null}
            {j.flightTimeLocal ? <Row label="Lands">{localText(j.flightTimeLocal)}</Row> : null}
            <Row label="Drop-off">{dropoffPlace(j)}</Row>
            {dropoffAddress(j) ? <Row label="Address">{dropoffAddress(j)}</Row> : null}
          </>
        ) : j.kind === "departure" ? (
          <>
            <Row label="Pickup from">{pickupPlace(j)}</Row>
            {newPickup ? (
              <Row label="New address">{lines(j.newPickupAddress1, j.newPickupAddress2, j.newPickupAddress3) ?? "Not given"}</Row>
            ) : pickupAddress(j) ? (
              <Row label="Address">{pickupAddress(j)}</Row>
            ) : null}
            <Row label="Gateway">{gateway(j.dropoffGatewayName, j.dropoffGatewayCode) ?? "Not given"}</Row>
            {transport ? (
              <Row label="Flight">
                <Plane className="mr-1 inline size-3.5" aria-hidden />
                <Mono>{transport}</Mono>
              </Row>
            ) : null}
            {j.flightTimeLocal ? <Row label="Departs">{localText(j.flightTimeLocal)}</Row> : null}
          </>
        ) : (
          <>
            <Row label="Pickup from">{pickupPlace(j)}</Row>
            {pickupAddress(j) ? <Row label="Address">{pickupAddress(j)}</Row> : null}
            <Row label="Drop-off">{dropoffPlace(j)}</Row>
            {dropoffAddress(j) ? <Row label="Address">{dropoffAddress(j)}</Row> : null}
          </>
        )}
        {j.additionalInfo ? <Row label="Info">{j.additionalInfo}</Row> : null}
        {extras.length ? (
          <Row label="Extras">{extras.map((e) => `${e.quantity} × ${e.name}`).join(", ")}</Row>
        ) : null}
        <Row label="Driver">
          {allocations.length ? (
            allocations.map((a) => (
              <span key={a.id} className="block">
                {a.driver?.name ?? "Vehicle only"}
                {a.vehicle ? (
                  <>
                    {" · "}
                    <Mono>{a.vehicle.registration}</Mono>
                  </>
                ) : null}
                <span className="ml-1 font-mono text-xs text-muted-foreground">{a.vehicleIdentifier}</span>
                {(() => {
                  const st = sendState({ sent: !!a.sentAt, confirmed: !!a.sentAt && a.httpStatus === 200, httpStatus: a.httpStatus });
                  return st.needsSend ? <span className="text-muted-foreground"> ({st.label})</span> : null;
                })()}
              </span>
            ))
          ) : (
            <span className="text-muted-foreground">No driver assigned</span>
          )}
        </Row>
      </dl>
    </Section>
  );
}

function Passengers({ b }: { b: BookingDetail }) {
  const name = [b.leadTitle, b.leadFirst, b.leadLast].filter(Boolean).join(" ") || b.leadName;
  return (
    <Section title="Passengers">
      <dl className="flex flex-col gap-2">
        <Row label="Lead">{name ?? "Not given"}</Row>
        <Row label="Phone">
          {b.leadPhone ? (
            // The tap target grows into the row gap (-my/py) so it does not push the value below its label.
            <a href={telHref(b.leadPhone)} className="-my-3 inline-flex items-center gap-1.5 py-3 font-mono text-link hover:underline lg:my-0 lg:py-0">
              <Phone className="size-3.5 shrink-0" aria-hidden />
              {formatPassengerPhone(b.leadPhone)}
            </a>
          ) : (
            "Not given"
          )}
        </Row>
        <Row label="Passengers">
          {formatPax(b.adults, b.children, b.infants)}
          <span className="text-muted-foreground"> ({formatPaxTotal(b.adults, b.children, b.infants)})</span>
        </Row>
        {b.language ? <Row label="Language">{b.language.toUpperCase()}</Row> : null}
      </dl>
    </Section>
  );
}

function VehicleExtras({ b }: { b: BookingDetail }) {
  // Extras belong to each journey: a return transfer can need a seat both ways, so group per journey.
  const perJourney = b.journeys
    .map((j) => ({ id: j.id, label: JOURNEY_LABEL[j.kind], items: extrasOf(j.optionalExtrasJson) }))
    .filter((g) => g.items.length);
  const seats = seatCount(perJourney.flatMap((g) => g.items));
  const units =
    b.unitCount != null
      ? b.unitType === "passenger"
        ? `${b.unitCount} passenger${b.unitCount === 1 ? "" : "s"}`
        : `${b.unitCount} vehicle${b.unitCount === 1 ? "" : "s"}`
      : null;
  return (
    <Section title="Vehicle and extras">
      <dl className="flex flex-col gap-2">
        <Row label="Vehicle">{formatVehicleName(b.vehicleName) ?? "Not given"}</Row>
        {units ? <Row label="Units">{units}</Row> : null}
        <Row label="Extras">
          {perJourney.length === 0
            ? "None"
            : b.journeys.length === 1
              ? formatExtras(perJourney[0]!.items)
              : perJourney.map((g, i) => (
                  <span key={g.id}>
                    {i > 0 ? <span className="text-muted-foreground"> · </span> : null}
                    <span className="whitespace-nowrap">{g.label}:</span> {formatExtras(g.items)}
                  </span>
                ))}
        </Row>
      </dl>
      {seats > 0 ? (
        <p className="flex items-center gap-2 rounded-lg bg-status-new px-3 py-2 font-semibold text-status-new-foreground">
          <Baby className="size-4 shrink-0" aria-hidden />
          {seats} child {seats === 1 ? "seat" : "seats"} needed
        </p>
      ) : null}
    </Section>
  );
}

function Price({ b }: { b: BookingDetail }) {
  const m = (v: number) => formatMoney(v, b.decimalPlaces, b.currency);
  const total = b.costTransfer + b.costExtras + b.costCredits;
  return (
    <Section title="Price">
      <dl className="flex flex-col gap-2 tabular-nums">
        <Row label="Transfer">{m(b.costTransfer)}</Row>
        <Row label="Extras">{m(b.costExtras)}</Row>
        <Row label="Credits">{m(b.costCredits)}</Row>
        <Row label="Total">
          <span className="font-semibold">{m(total)}</span>
          {b.currency ? <span className="text-muted-foreground"> {b.currency}</span> : null}
        </Row>
      </dl>
    </Section>
  );
}

// ───────────────────────── Notes ─────────────────────────

const REFRESH_TEXT = {
  refreshed: null,
  recent: null,
  failed: "Notes from HolidayTaxis could not be refreshed. Showing the last synced copy.",
  not_configured: "HolidayTaxis is not configured, so notes were not refreshed.",
} as const;

async function Notes({ bookingId, bookingRef }: { bookingId: string; bookingRef: string }) {
  // Refresh HolidayTaxis notes when the booking is opened (capped at a few seconds).
  const refresh = await Promise.race([
    refreshNotes(bookingId, bookingRef).catch(() => "failed" as const),
    new Promise<"failed">((r) => setTimeout(() => r("failed"), 6000)),
  ]);
  const notes = await getNotes(bookingId);
  const warning = REFRESH_TEXT[refresh];

  return (
    <Section title="Notes">
      {warning ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <RefreshCw className="size-3.5" aria-hidden />
          {warning}
        </p>
      ) : null}
      {notes.length ? (
        <ul className="flex flex-col gap-3">
          {notes.map((n) => (
            <li key={n.id} className="flex flex-col gap-1 rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant={n.source === "api" ? "secondary" : "outline"}>
                  {n.source === "api" ? "HolidayTaxis" : "Local"}
                </Badge>
                <span>{n.author ?? "Unknown"}</span>
                <span aria-hidden>·</span>
                <time dateTime={n.noteDateUtc.toISOString()}>{formatSystem(n.noteDateUtc)}</time>
              </div>
              <p className="break-words whitespace-pre-wrap">{n.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No notes yet.</p>
      )}
      <AddNote bookingId={bookingId} />
    </Section>
  );
}

// ───────────────────────── History ─────────────────────────

type Ev = BookingDetail["events"][number];
type EvResult = { ok?: boolean; category?: string | null; httpStatus?: number | null; stored?: boolean };

function eventText(e: Ev): string {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  switch (e.type) {
    case "synced":
      if (p.change === "created") return `Received from HolidayTaxis (${p.status})`;
      return p.previousStatus && p.previousStatus !== p.status
        ? `Updated by sync: ${p.previousStatus} → ${p.status}`
        : "Updated by sync";
    case "status_ack":
      return `Accept: ${p.from} → ${p.to}`;
    case "reconfirm": {
      const pickup = (p.departure as { pickupdate?: unknown } | undefined)?.pickupdate;
      const when = typeof pickup === "string" ? localText(pickup) : "";
      return `Pickup reconfirmed: ${when}${p.newpickupaccom ? `, ${p.newpickupaccom}` : ""}`;
    }
    case "query":
      return `Query: ${queryType(String(p.queryType))?.label ?? String(p.queryType)}`;
    case "allocation": {
      const who = [p.driverName, p.registration].filter(Boolean).join(", ");
      const id = p.vehicleIdentifier ? ` [${p.vehicleIdentifier}]` : "";
      return `Driver assigned${who ? `: ${who}` : ""}${id}${p.sentToPartner === false ? " (saved, not sent)" : ""}`;
    }
    case "deallocation": {
      const id = p.vehicleIdentifier ? ` [${p.vehicleIdentifier}]` : p.scope === "all" ? " (all)" : "";
      return `Driver removed${id}${p.reason ? `: ${p.reason}` : ""}`;
    }
    case "note":
      return "Local note added";
    default:
      return e.type;
  }
}

function ResultBadge({ result }: { result: unknown }) {
  if (!result || typeof result !== "object") return null;
  const r = result as EvResult;
  if (r.ok) return <Badge variant="secondary">Sent{r.httpStatus ? ` (${r.httpStatus})` : ""}</Badge>;
  return <Badge variant="destructive">Failed{r.category ? `: ${r.category}` : ""}</Badge>;
}

function History({ b }: { b: BookingDetail }) {
  return (
    <Section title="History">
      {b.events.length ? (
        <ol className="flex flex-col gap-2.5">
          {b.events.map((e) => (
            <li key={e.id} className="flex flex-col gap-0.5 border-l-2 pl-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{eventText(e)}</span>
                <ResultBadge result={e.result} />
              </div>
              <span className="text-xs text-muted-foreground">
                <time dateTime={e.createdAt.toISOString()}>{formatSystem(e.createdAt)}</time>
                {" · "}
                {e.user?.name ?? "System"}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground">No history yet.</p>
      )}
    </Section>
  );
}

function Dates({ b }: { b: BookingDetail }) {
  return (
    <Section title="Dates (UK time)">
      <dl className="flex flex-col gap-2">
        <Row label="Booked">{formatSystem(b.dateBookedUtc)}</Row>
        <Row label="Last modified">{formatSystem(b.dateModifiedUtc)}</Row>
        {b.dateCancelledUtc ? <Row label="Cancelled">{formatSystem(b.dateCancelledUtc)}</Row> : null}
        <Row label="Last synced">
          <CalendarClock className="mr-1 inline size-3.5" aria-hidden />
          {formatSystem(b.syncedAt)}
        </Row>
      </dl>
    </Section>
  );
}

// ───────────────────────── Loading ─────────────────────────

function NotesSkeleton() {
  return <Skeleton className="h-48 w-full rounded-xl" aria-label="Loading notes" />;
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading booking">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-6 w-48" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-56 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
