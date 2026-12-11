"use client";

import { AlertTriangle, CalendarClock, CheckCheck, MessageSquareWarning, MoreHorizontal, UserMinus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AssignDialog } from "@/components/dispatch/assign-dialog";
import { RequestPreview, ResponsiveDialog } from "@/components/responsive-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import {
  buildQueryBody,
  buildReconfirmBody,
  QUERY_NOTE_MAX,
  QUERY_TYPES,
  queryBlocked,
  queryProblems,
  reconfirmProblems,
  type QueryContext,
  type QueryType,
  type ReconfirmInput,
} from "@/connectors/holidaytaxis/requests";
import type { AssignModel } from "@/modules/dispatch/assign-model";
import type { FleetOptions } from "@/modules/dispatch/fleet";
import { AcceptDialog, type PendingItem } from "../../pending/pending-view";
import { raiseQueryAction as raiseQueryActionServer, reconfirmAction as reconfirmActionServer } from "./actions";
import { withSession } from "@/lib/auth/with-session";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const raiseQueryAction = withSession(raiseQueryActionServer);
const reconfirmAction = withSession(reconfirmActionServer);

export interface ActionsModel {
  id: string;
  ref: string;
  /** Present only when the booking is pending acknowledgement */
  accept: PendingItem | null;
  /** Present only when there is a departure pickup that can be reconfirmed */
  reconfirm: ReconfirmInput | null;
  query: {
    hasArrival: boolean;
    hasDeparture: boolean;
    /** ISO strings of local wall-clock values (see lib/time) */
    arrivalPickupAt: string | null;
    departurePickupAt: string | null;
    nowLocal: string;
  };
  /** One per journey */
  assign: AssignModel[];
  /** False for cancelled bookings: drivers can only be removed */
  canAssign: boolean;
}

type Open = "accept" | "reconfirm" | "query" | null;

export function BookingActions({ model, fleet }: { model: ActionsModel; fleet: FleetOptions }) {
  const [open, setOpen] = useState<Open>(null);
  const [assigning, setAssigning] = useState<{ journeyId: string; removeAll: boolean } | null>(null);
  const close = () => setOpen(null);
  const withDriver = model.assign.filter((a) => a.current.length > 0);
  const assignModel = assigning ? model.assign.find((a) => a.journeyId === assigning.journeyId) : undefined;

  const more = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="min-h-11 lg:min-h-9" aria-label="More actions">
          <MoreHorizontal aria-hidden />
          <span className="lg:inline">More</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem disabled={!model.reconfirm} onSelect={() => setOpen("reconfirm")}>
          <CalendarClock aria-hidden />
          Reconfirm pickup
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setOpen("query")}>
          <MessageSquareWarning aria-hidden />
          Raise query
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {withDriver.length === 0 ? (
          <DropdownMenuItem disabled>
            <UserMinus aria-hidden />
            Remove driver
          </DropdownMenuItem>
        ) : (
          withDriver.map((a) => (
            <DropdownMenuItem key={a.journeyId} variant="destructive" onSelect={() => setAssigning({ journeyId: a.journeyId, removeAll: true })}>
              <UserMinus aria-hidden />
              Remove driver{model.assign.length > 1 ? ` (${a.kindLabel})` : ""}
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const assignButtonClass = "min-h-11 flex-1 lg:min-h-9 lg:flex-none";
  const assign =
    !model.canAssign || model.assign.length === 0 ? null : model.assign.length === 1 ? (
      <Button variant={model.accept ? "outline" : "default"} className={assignButtonClass} onClick={() => setAssigning({ journeyId: model.assign[0].journeyId, removeAll: false })}>
        <UserPlus aria-hidden />
        Assign driver
      </Button>
    ) : (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant={model.accept ? "outline" : "default"} className={assignButtonClass}>
            <UserPlus aria-hidden />
            Assign driver
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuLabel>Which journey?</DropdownMenuLabel>
          {model.assign.map((a) => (
            <DropdownMenuItem key={a.journeyId} onSelect={() => setAssigning({ journeyId: a.journeyId, removeAll: false })}>
              {a.kindLabel} · {a.pickupLabel}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  const accept = model.accept ? (
    <Button className="min-h-11 flex-1 lg:min-h-9 lg:flex-none" onClick={() => setOpen("accept")}>
      <CheckCheck aria-hidden />
      Accept
    </Button>
  ) : null;

  return (
    <>
      {/* Desktop: in the header */}
      <div className="hidden items-center gap-2 lg:flex">
        {accept}
        {assign}
        {more}
      </div>
      {/* Mobile: sticky bar above the bottom tabs */}
      <div
        className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t bg-background/95 p-3 backdrop-blur lg:hidden"
        role="toolbar"
        aria-label="Booking actions"
      >
        {accept}
        {assign}
        {!accept && !assign ? <div className="flex-1" /> : null}
        {more}
      </div>

      {assignModel && assigning ? (
        <AssignDialog
          model={assignModel}
          fleet={fleet}
          open
          removeAll={assigning.removeAll}
          onClose={() => setAssigning(null)}
        />
      ) : null}

      {model.accept ? <AcceptDialog item={model.accept} open={open === "accept"} onClose={close} /> : null}
      {model.reconfirm ? (
        <ReconfirmDialog
          key={open === "reconfirm" ? "open" : "closed"}
          bookingId={model.id}
          bookingRef={model.ref}
          defaults={model.reconfirm}
          open={open === "reconfirm"}
          onClose={close}
        />
      ) : null}
      <QueryDialog
        key={open === "query" ? "q-open" : "q-closed"}
        bookingId={model.id}
        bookingRef={model.ref}
        ctx={model.query}
        open={open === "query"}
        onClose={close}
      />
    </>
  );
}

function ErrorAlert({ title, message }: { title: string; message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" aria-live="assertive">
      <AlertTriangle aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

// ───────────────────────── Reconfirm pickup ─────────────────────────

function ReconfirmDialog({
  bookingId,
  bookingRef,
  defaults,
  open,
  onClose,
}: {
  bookingId: string;
  bookingRef: string;
  defaults: ReconfirmInput;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState<ReconfirmInput>(defaults);
  const [date, time] = form.pickupLocal.split("T");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [pending, startTransition] = useTransition();
  const problems = reconfirmProblems(form);
  const set = (k: keyof ReconfirmInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  function confirm() {
    setTouched(true);
    if (problems.length) return;
    setError(null);
    startTransition(async () => {
      const r = await reconfirmAction({ bookingId, ...form });
      if (!r.ok) return setError(r.message);
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title={`Reconfirm pickup for ${bookingRef}`}
      description="Time and address are sent together, as HolidayTaxis requires. Fields left empty are cleared at HolidayTaxis."
      confirmLabel="Send reconfirmation"
      onConfirm={confirm}
      pending={pending}
      confirmDisabled={touched && problems.length > 0}
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rc-date">Pickup date</Label>
            <Input
              id="rc-date"
              type="date"
              value={date ?? ""}
              onChange={(e) => setForm({ ...form, pickupLocal: `${e.target.value}T${time ?? ""}` })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rc-time">Time (UK)</Label>
            <Input
              id="rc-time"
              type="time"
              value={time ?? ""}
              onChange={(e) => setForm({ ...form, pickupLocal: `${date ?? ""}T${e.target.value}` })}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rc-accom">Accommodation or building</Label>
          <Input id="rc-accom" value={form.accommodation} onChange={set("accommodation")} maxLength={255} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rc-a1">Address line 1</Label>
          <Input id="rc-a1" value={form.address1} onChange={set("address1")} maxLength={255} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rc-a2">Address line 2</Label>
            <Input id="rc-a2" value={form.address2} onChange={set("address2")} maxLength={255} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rc-a3">Address line 3</Label>
            <Input id="rc-a3" value={form.address3} onChange={set("address3")} maxLength={255} />
          </div>
        </div>
        {touched && problems.length ? (
          <ul className="text-sm text-destructive" aria-live="polite">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {problems.length === 0 ? (
          <RequestPreview method="PUT" path={`/bookings/${bookingRef}`} body={buildReconfirmBody(form)} />
        ) : null}
        <ErrorAlert title="Not reconfirmed" message={error} />
      </div>
    </ResponsiveDialog>
  );
}

// ───────────────────────── Raise query ─────────────────────────

function QueryDialog({
  bookingId,
  bookingRef,
  ctx,
  open,
  onClose,
}: {
  bookingId: string;
  bookingRef: string;
  ctx: ActionsModel["query"];
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [type, setType] = useState<QueryType | "">("");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const qctx: QueryContext = {
    hasArrival: ctx.hasArrival,
    hasDeparture: ctx.hasDeparture,
    arrivalPickupAt: ctx.arrivalPickupAt ? new Date(ctx.arrivalPickupAt) : null,
    departurePickupAt: ctx.departurePickupAt ? new Date(ctx.departurePickupAt) : null,
    nowLocal: new Date(ctx.nowLocal),
  };
  const problems = queryProblems(type, note, qctx);
  const selected = QUERY_TYPES.find((q) => q.value === type);

  function confirm() {
    setTouched(true);
    if (problems.length || !type) return;
    setError(null);
    startTransition(async () => {
      const r = await raiseQueryAction({ bookingId, type, note });
      if (!r.ok) return setError(r.message);
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title={`Raise a query on ${bookingRef}`}
      description="One query type per request. HolidayTaxis follows it up with the customer."
      confirmLabel="Send query"
      onConfirm={confirm}
      pending={pending}
      confirmDisabled={touched && problems.length > 0}
    >
      <div className="flex flex-col gap-3">
        <RadioGroup
          value={type}
          onValueChange={(v) => setType(v as QueryType)}
          aria-label="Query type"
          className="grid gap-1.5 sm:grid-cols-2"
        >
          {QUERY_TYPES.map((q) => {
            const blocked = queryBlocked(q.value, qctx);
            return (
              <Label
                key={q.value}
                htmlFor={`qt-${q.value}`}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-2.5 py-2 font-normal has-[[data-state=checked]]:border-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 lg:min-h-0"
              >
                <RadioGroupItem id={`qt-${q.value}`} value={q.value} disabled={!!blocked} className="mt-0.5" />
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">
                    {q.label}
                    {q.note === "required" ? <span className="text-muted-foreground"> (note required)</span> : null}
                  </span>
                  {blocked ? <span className="text-xs text-muted-foreground">{blocked}</span> : null}
                </span>
              </Label>
            );
          })}
        </RadioGroup>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="q-note">
            Note {selected?.note === "required" ? "(required)" : "(optional)"}
          </Label>
          <Textarea
            id="q-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={QUERY_NOTE_MAX}
            rows={3}
            placeholder={selected && "hint" in selected ? selected.hint : "What should HolidayTaxis know?"}
          />
          <p className="text-xs text-muted-foreground">
            Sent to HolidayTaxis. Do not include card details or anything not needed for the query.
          </p>
        </div>
        {touched && problems.length ? (
          <ul className="text-sm text-destructive" aria-live="polite">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {type && problems.length === 0 ? (
          <RequestPreview method="PUT" path={`/bookings/${bookingRef}`} body={buildQueryBody(type, note)} />
        ) : null}
        <ErrorAlert title="Query not raised" message={error} />
      </div>
    </ResponsiveDialog>
  );
}
