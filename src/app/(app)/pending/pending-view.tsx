"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Circle, Loader2, UserX, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Pax } from "@/components/bookings/pax";
import { StatusBadge, TimingBadge } from "@/components/bookings/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ChangeRow } from "@/connectors/holidaytaxis/changes";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { acceptBookingAction as acceptBookingActionServer } from "./actions";
import { withSession } from "@/lib/auth/with-session";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const acceptBookingAction = withSession(acceptBookingActionServer);

export type PendingTab = "new" | "amended" | "cancelled";
type PendingStatus = "PCON" | "PAMM" | "PCAN";

export interface PendingItem {
  id: string;
  ref: string;
  status: PendingStatus;
  typeLabel: string;
  leadName: string | null;
  /** "7 pax" */
  pax: string;
  /** "4 adults, 2 children, 1 infant" */
  paxDetail: string;
  vehicleName: string | null;
  pickupLabel: string;
  /** Travels within 24 hours (still ahead) */
  urgent: boolean;
  /** First pickup is already in the past */
  passed: boolean;
  journeys: { kindLabel: string; pickupLabel: string; from: string; to: string; transport: string | null }[];
  drivers: string[];
  /** Amended only: what changed since the last accepted version (null = no earlier version stored) */
  changes: ChangeRow[] | null;
}

const TAB_STATUS: Record<PendingTab, PendingStatus> = { new: "PCON", amended: "PAMM", cancelled: "PCAN" };
const TARGET: Record<PendingStatus, string> = { PCON: "ACON", PAMM: "AAMM", PCAN: "ACAN" };
const TAB_LABEL: Record<PendingTab, string> = { new: "New", amended: "Amended", cancelled: "Cancelled" };
const NOUN: Record<PendingStatus, string> = { PCON: "new booking", PAMM: "amendment", PCAN: "cancellation" };
const EMPTY: Record<PendingTab, string> = {
  new: "No new bookings waiting. New bookings appear here after each sync.",
  amended: "No amendments waiting. Changed bookings appear here after each sync.",
  cancelled: "No cancellations waiting. Cancelled bookings appear here after each sync.",
};

function bookingHref(ref: string) {
  return `/bookings/${encodeURIComponent(ref)}`;
}

export function PendingView({ items, initialTab }: { items: PendingItem[]; initialTab: PendingTab }) {
  const [tab, setTab] = useState<PendingTab>(initialTab);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Item and open flag are separate so the dialog keeps its content while it animates closed.
  const [acceptItem, setAcceptItem] = useState<PendingItem | null>(null);
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [bulkItems, setBulkItems] = useState<PendingItem[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);

  const openAccept = (item: PendingItem) => {
    setAcceptItem(item);
    setAcceptOpen(true);
  };

  const byTab = (t: PendingTab) => items.filter((i) => i.status === TAB_STATUS[t]);

  function changeTab(value: string) {
    const t = value as PendingTab;
    setTab(t);
    setSelected(new Set());
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  }

  // Rows that left the list (accepted elsewhere, or by a refresh) drop out of the selection.
  const visible = byTab(tab);
  const selectedItems = visible.filter((i) => selected.has(i.id));

  return (
    <Tabs value={tab} onValueChange={changeTab} className="gap-4">
      <TabsList className="h-11 w-full sm:w-auto sm:self-start">
        {(Object.keys(TAB_STATUS) as PendingTab[]).map((t) => {
          const n = byTab(t).length;
          const urgent = byTab(t).some((i) => i.urgent);
          return (
            <TabsTrigger key={t} value={t} className="min-h-9 flex-1 gap-2 px-3 sm:flex-none">
              {TAB_LABEL[t]}
              <span
                className={cn(
                  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
                  urgent ? "bg-destructive text-white" : "bg-muted-foreground/15",
                )}
                aria-label={`${n} ${urgent ? ", some within 24 hours" : ""}`}
              >
                {n}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>

      {(Object.keys(TAB_STATUS) as PendingTab[]).map((t) => (
        <TabsContent key={t} value={t} className="flex flex-col gap-3">
          {byTab(t).length === 0 ? (
            <p className="rounded-xl border bg-card px-4 py-10 text-center text-muted-foreground">{EMPTY[t]}</p>
          ) : (
            <>
              <BulkBar
                count={selectedItems.length}
                status={TAB_STATUS[t]}
                onAccept={() => {
                  setBulkItems(selectedItems);
                  setBulkOpen(true);
                }}
                onClear={() => setSelected(new Set())}
              />
              <PendingCards items={byTab(t)} onAccept={openAccept} />
              <PendingTable
                items={byTab(t)}
                selected={selected}
                onSelect={(id, on) =>
                  setSelected((s) => {
                    const next = new Set(s);
                    if (on) next.add(id);
                    else next.delete(id);
                    return next;
                  })
                }
                onSelectAll={(on) => setSelected(on ? new Set(byTab(t).map((i) => i.id)) : new Set())}
                onAccept={openAccept}
              />
            </>
          )}
        </TabsContent>
      ))}

      {acceptItem ? <AcceptDialog item={acceptItem} open={acceptOpen} onClose={() => setAcceptOpen(false)} /> : null}
      <BulkAcceptDialog
        items={bulkItems}
        open={bulkOpen}
        onClose={() => {
          setBulkOpen(false);
          setSelected(new Set());
        }}
      />
    </Tabs>
  );
}

// ───────────────────────── Rows ─────────────────────────

function DriverWarning({ item }: { item: PendingItem }) {
  if (item.status !== "PCAN" || item.drivers.length === 0) return null;
  return (
    <p className="flex items-start gap-2 rounded-lg bg-status-cancel-pending px-3 py-2 text-sm text-status-cancel-pending-foreground">
      <UserX className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        <span className="font-semibold">{item.drivers.join(", ")}</span> {item.drivers.length === 1 ? "is" : "are"} assigned.
        Accepting also removes the driver from HolidayTaxis.
      </span>
    </p>
  );
}

function Changes({ item }: { item: PendingItem }) {
  if (item.status !== "PAMM") return null;
  if (!item.changes) {
    return (
      <p className="text-sm text-muted-foreground">
        No earlier version is stored, so the changes cannot be shown. Open the booking to check it.
      </p>
    );
  }
  if (item.changes.length === 0) {
    return <p className="text-sm text-muted-foreground">No differences in the booking details (status only).</p>;
  }
  return (
    <div className="rounded-lg bg-status-amended/60 px-3 py-2">
      <p className="mb-1 text-sm font-semibold text-status-amended-foreground">What changed</p>
      <ul className="flex flex-col gap-1 text-sm">
        {item.changes.map((c) => (
          <li key={c.label} className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="font-medium">{c.label}:</span>
            <span className="text-muted-foreground line-through decoration-1">{c.before}</span>
            <ArrowRight className="size-3.5 shrink-0 self-center" aria-label="changed to" />
            <span className="font-semibold">{c.after}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Route({ item }: { item: PendingItem }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {item.journeys.map((j, i) => (
        <li key={i} className="min-w-0">
          {item.journeys.length > 1 ? (
            <span className="block text-xs text-muted-foreground">
              {j.kindLabel}, {j.pickupLabel}
            </span>
          ) : null}
          <span className="block font-medium break-words">
            {j.from} <span className="font-normal text-muted-foreground">to</span> {j.to}
          </span>
          {j.transport ? <span className="block font-mono text-xs text-muted-foreground">{j.transport}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function PendingCards({ items, onAccept }: { items: PendingItem[]; onAccept: (i: PendingItem) => void }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2 lg:hidden">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-2.5 rounded-xl border bg-card p-3.5 text-card-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status} />
            <TimingBadge passed={item.passed} urgent={item.urgent} />
            <span className="ml-auto font-mono text-sm whitespace-nowrap">{item.ref}</span>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums">{item.pickupLabel}</p>
            <p className="text-sm text-muted-foreground">{item.typeLabel}</p>
          </div>
          <Route item={item} />
          <p className="text-sm text-muted-foreground">
            <span className="text-foreground">{item.leadName ?? "No lead passenger"}</span>
            {", "}
            <Pax total={item.pax} detail={item.paxDetail} />
            {item.vehicleName ? `, ${item.vehicleName}` : ""}
          </p>
          <Changes item={item} />
          <DriverWarning item={item} />
          <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
            <Button className="min-h-11" onClick={() => onAccept(item)}>
              Accept
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link href={bookingHref(item.ref)}>Open booking</Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PendingTable({
  items,
  selected,
  onSelect,
  onSelectAll,
  onAccept,
}: {
  items: PendingItem[];
  selected: Set<string>;
  onSelect: (id: string, on: boolean) => void;
  onSelectAll: (on: boolean) => void;
  onAccept: (i: PendingItem) => void;
}) {
  const all = items.length > 0 && items.every((i) => selected.has(i.id));
  const some = items.some((i) => selected.has(i.id));
  return (
    <div className="hidden overflow-hidden rounded-xl border bg-card lg:block">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead className="hidden w-10 pl-4 lg:table-cell">
              <Checkbox
                checked={all ? true : some ? "indeterminate" : false}
                onCheckedChange={(v) => onSelectAll(v === true)}
                aria-label="Select all in this tab"
              />
            </TableHead>
            <TableHead className="pl-4 lg:pl-2">Pickup</TableHead>
            <TableHead>Booking</TableHead>
            <TableHead>Route</TableHead>
            <TableHead className="hidden xl:table-cell">Pax and vehicle</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => {
            const extra = item.status === "PAMM" || (item.status === "PCAN" && item.drivers.length > 0);
            return [
              <TableRow
                key={item.id}
                data-state={selected.has(item.id) ? "selected" : undefined}
                className={cn("align-top", extra && "border-b-0")}
              >
                <TableCell className="hidden pl-4 lg:table-cell">
                  <Checkbox
                    checked={selected.has(item.id)}
                    onCheckedChange={(v) => onSelect(item.id, v === true)}
                    aria-label={`Select ${item.ref}`}
                  />
                </TableCell>
                <TableCell className="pl-4 lg:pl-2">
                  <div className="font-semibold whitespace-nowrap tabular-nums">{item.pickupLabel}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <StatusBadge status={item.status} />
                    <TimingBadge passed={item.passed} urgent={item.urgent} />
                  </div>
                </TableCell>
                <TableCell>
                  <Link href={bookingHref(item.ref)} className="font-mono text-sm whitespace-nowrap text-link hover:underline">
                    {item.ref}
                  </Link>
                  <div className="text-sm">{item.leadName ?? "No lead passenger"}</div>
                  <div className="text-xs text-muted-foreground">{item.typeLabel}</div>
                </TableCell>
                <TableCell className="max-w-md min-w-56 whitespace-normal">
                  <Route item={item} />
                </TableCell>
                <TableCell className="hidden whitespace-normal xl:table-cell">
                  <Pax total={item.pax} detail={item.paxDetail} />
                  <div className="text-sm text-muted-foreground">{item.vehicleName ?? "Not given"}</div>
                </TableCell>
                <TableCell className="pr-4 text-right">
                  <Button onClick={() => onAccept(item)} className="min-h-9">
                    Accept
                  </Button>
                </TableCell>
              </TableRow>,
              extra ? (
                <TableRow key={`${item.id}-detail`} data-state={selected.has(item.id) ? "selected" : undefined}>
                  <TableCell className="hidden lg:table-cell" />
                  <TableCell colSpan={5} className="pt-0 pr-4 pb-3 pl-4 whitespace-normal lg:pl-2">
                    <div className="flex max-w-3xl flex-col gap-2">
                      <Changes item={item} />
                      <DriverWarning item={item} />
                    </div>
                  </TableCell>
                </TableRow>
              ) : null,
            ];
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function BulkBar({
  count,
  status,
  onAccept,
  onClear,
}: {
  count: number;
  status: PendingStatus;
  onAccept: () => void;
  onClear: () => void;
}) {
  return (
    <div className="hidden min-h-11 items-center gap-3 lg:flex">
      <span className="text-sm text-muted-foreground" aria-live="polite">
        {count ? `${count} selected` : "Select bookings to accept several at once."}
      </span>
      {count ? (
        <>
          <Button onClick={onAccept}>
            Accept selected ({count}): send {TARGET[status]}
          </Button>
          <Button variant="ghost" onClick={onClear}>
            Clear selection
          </Button>
        </>
      ) : null}
    </div>
  );
}

// ───────────────────────── Accept one ─────────────────────────

function Transition({ status }: { status: PendingStatus }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1.5 font-mono text-sm font-bold">
      {status}
      <ArrowRight className="size-4" aria-label="to" />
      {TARGET[status]}
    </span>
  );
}

function AcceptBody({ item, error }: { item: PendingItem; error: string | null }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Transition status={item.status} />
        <span className="text-sm text-muted-foreground">
          {item.pickupLabel}, {item.journeys[0] ? `${item.journeys[0].from} to ${item.journeys[0].to}` : item.typeLabel}
        </span>
      </div>
      {item.status === "PCAN" && item.drivers.length > 0 ? (
        <Alert variant="destructive">
          <UserX aria-hidden />
          <AlertTitle>The driver will be removed</AlertTitle>
          <AlertDescription>
            {item.drivers.join(", ")} {item.drivers.length === 1 ? "is" : "are"} assigned. After ACAN succeeds, the driver
            allocation is removed from HolidayTaxis too.
          </AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive" aria-live="assertive">
          <AlertTriangle aria-hidden />
          <AlertTitle>Not accepted</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}

export function AcceptDialog({ item, open, onClose }: { item: PendingItem; open: boolean; onClose: () => void }) {
  const isMobile = useIsMobile();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const shown = item;

  function close() {
    if (pending) return;
    setError(null);
    onClose();
  }

  function confirm() {
    const target = shown;
    setError(null);
    startTransition(async () => {
      const r = await acceptBookingAction({ bookingId: target.id, expectedStatus: target.status });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      toast.success(`Booking ${r.ref} accepted (${r.to} sent)`);
      if (r.driverRemoval) {
        if (r.driverRemoval.ok) toast.success(r.driverRemoval.message);
        else toast.error(r.driverRemoval.message, { duration: 15000 });
      }
      setError(null);
      onClose();
      router.refresh();
    });
  }

  const title = `Accept ${NOUN[shown.status]} ${shown.ref}?`;
  const description = `This sends status ${TARGET[shown.status]} to HolidayTaxis for this booking only.`;
  const actionLabel = pending ? "Sending…" : `Send ${TARGET[shown.status]}`;

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(o) => !o && close()}>
        <DrawerContent>
          <DrawerHeader className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4">
            <AcceptBody item={shown} error={error} />
          </div>
          <DrawerFooter className="pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button className="min-h-11" onClick={confirm} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {actionLabel}
            </Button>
            <Button variant="outline" className="min-h-11" onClick={close} disabled={pending}>
              Cancel
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AcceptBody item={shown} error={error} />
        <AlertDialogFooter>
          <Button variant="outline" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {actionLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ───────────────────────── Accept selected (desktop) ─────────────────────────

type Outcome = { state: "waiting" } | { state: "sending" } | { state: "ok"; note?: string; warn?: boolean } | { state: "failed"; message: string };

function BulkAcceptDialog({ items, open, onClose }: { items: PendingItem[]; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"confirm" | "running" | "done">("confirm");
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const stop = useRef(false);

  const list = items;

  const finished = Object.values(outcomes).filter((o) => o.state === "ok" || o.state === "failed").length;
  const withDriver = list.filter((i) => i.status === "PCAN" && i.drivers.length > 0).length;

  async function run() {
    stop.current = false;
    setPhase("running");
    setOutcomes(Object.fromEntries(list.map((i) => [i.id, { state: "waiting" } as Outcome])));
    for (const item of list) {
      if (stop.current) break;
      setOutcomes((o) => ({ ...o, [item.id]: { state: "sending" } }));
      let outcome: Outcome;
      try {
        const r = await acceptBookingAction({ bookingId: item.id, expectedStatus: item.status });
        outcome = r.ok
          ? { state: "ok", note: r.driverRemoval?.message, warn: r.driverRemoval ? !r.driverRemoval.ok : false }
          : { state: "failed", message: r.message };
      } catch {
        outcome = { state: "failed", message: "The request did not complete. Refresh and check this booking." };
      }
      setOutcomes((o) => ({ ...o, [item.id]: outcome }));
    }
    setPhase("done");
  }

  function close() {
    if (phase === "running") return;
    const accepted = Object.values(outcomes).filter((o) => o.state === "ok").length;
    if (phase === "done") {
      if (accepted) toast.success(`${accepted} ${accepted === 1 ? "booking" : "bookings"} accepted`);
      router.refresh();
    }
    setPhase("confirm");
    setOutcomes({});
    onClose();
  }

  const status = list[0]?.status;
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent className="sm:max-w-xl">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {phase === "confirm"
              ? `Accept ${list.length} ${list.length === 1 ? "booking" : "bookings"}?`
              : phase === "running"
                ? `Sending ${finished + 1 > list.length ? list.length : finished + 1} of ${list.length}…`
                : doneTitle(list.length, outcomes)}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {phase === "confirm"
              ? `Each booking is sent to HolidayTaxis on its own, one after the other${status ? `, with status ${TARGET[status]}` : ""}.`
              : "Each result is saved to the booking's history."}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {phase !== "confirm" ? (
          <Progress value={list.length ? (finished / list.length) * 100 : 0} aria-label="Progress" />
        ) : null}

        {phase === "confirm" && withDriver > 0 ? (
          <Alert variant="destructive">
            <UserX aria-hidden />
            <AlertDescription>
              {withDriver} of these {withDriver === 1 ? "has" : "have"} a driver assigned. Accepting removes the driver from
              HolidayTaxis too.
            </AlertDescription>
          </Alert>
        ) : null}

        <ul className="flex max-h-80 flex-col divide-y overflow-y-auto rounded-lg border" aria-live="polite">
          {list.map((i) => {
            const o = outcomes[i.id];
            return (
              <li key={i.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                <OutcomeIcon outcome={o} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <span className="font-mono">{i.ref}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {i.status} → {TARGET[i.status]}
                    </span>
                    <span className="text-xs text-muted-foreground">{i.pickupLabel}</span>
                  </div>
                  {o?.state === "failed" ? <p className="text-destructive">{o.message}</p> : null}
                  {o?.state === "ok" && o.note ? (
                    <p className={o.warn ? "text-destructive" : "text-muted-foreground"}>{o.note}</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        <AlertDialogFooter>
          {phase === "confirm" ? (
            <>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button onClick={run}>
                Send {list.length} {list.length === 1 ? "update" : "updates"}
              </Button>
            </>
          ) : phase === "running" ? (
            <Button
              variant="outline"
              onClick={() => {
                stop.current = true;
              }}
            >
              Stop after this one
            </Button>
          ) : (
            <Button onClick={close}>Close</Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function doneTitle(total: number, outcomes: Record<string, Outcome>) {
  const all = Object.values(outcomes);
  const ok = all.filter((o) => o.state === "ok").length;
  const failed = all.filter((o) => o.state === "failed").length;
  const notSent = total - ok - failed;
  if (ok === total) return `All ${total} accepted`;
  return [`${ok} accepted`, failed ? `${failed} failed` : "", notSent ? `${notSent} not sent` : ""].filter(Boolean).join(", ");
}

function OutcomeIcon({ outcome }: { outcome?: Outcome }) {
  switch (outcome?.state) {
    case "sending":
      return <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-label="Sending" />;
    case "ok":
      return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-status-accepted-foreground" aria-label="Accepted" />;
    case "failed":
      return <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Failed" />;
    default:
      return <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Waiting" />;
  }
}
