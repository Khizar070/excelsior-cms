"use client";

import { AlertTriangle, ArrowRight, Info, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/form-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { planAssignment, vehicleSlots, type DesiredRow, type PlanStep } from "@/connectors/holidaytaxis/assign-plan";
import { buildDriverEventBody } from "@/connectors/holidaytaxis/driver-events";
import type { AssignModel } from "@/modules/dispatch/assign-model";
import type { DriverOption, FleetOptions, VehicleOption } from "@/modules/dispatch/fleet";
import { formatPhone } from "@/modules/dispatch/phone";
import { sendState } from "@/modules/dispatch/status";
import { paxPerUnit, vehicleMisfit } from "@/modules/dispatch/vehicle-fit";
import { CONTACT_LABEL, driverFormSchema, vehicleFormSchema, type ContactMethodValue } from "@/modules/dispatch/schemas";
import { assignDriverAction as assignDriverActionServer } from "./actions";
import { withSession } from "@/lib/auth/with-session";
import { DriverForm, EMPTY_DRIVER } from "./driver-form";
import { DriverPicker, VehiclePicker } from "./pickers";
import { EMPTY_VEHICLE, VehicleForm } from "./vehicle-form";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const assignDriverAction = withSession(assignDriverActionServer);

// Assign driver (docs/08-screens.md section 6): per journey, one row per vehicle, preview of exactly
// what goes to HolidayTaxis, "Save and send" / "Save without sending". Dialog from lg, Drawer below.

export interface AssignDialogProps {
  model: AssignModel;
  fleet: FleetOptions;
  open: boolean;
  onClose: () => void;
  /** Pre-select this driver on the first row (inline picker on the day sheet) */
  initialDriverId?: string | null;
  /** Start with every row cleared ("Remove driver") */
  removeAll?: boolean;
}

const CANCELLED = ["PCAN", "ACAN"];

/** The driver's most recent vehicle, if it is still active. */
function lastVehicle(driverId: string | null, drivers: DriverOption[], vehicles: VehicleOption[]): VehicleOption | null {
  const id = drivers.find((d) => d.id === driverId)?.lastVehicleId;
  return (id && vehicles.find((v) => v.id === id)) || null;
}

function initialRows(model: AssignModel, initialDriverId: string | null | undefined, removeAll: boolean, fleet: FleetOptions): DesiredRow[] {
  const rows: DesiredRow[] = model.current.map((a) => ({
    allocationId: a.id,
    driverId: removeAll ? null : a.driverId,
    vehicleId: removeAll ? null : a.vehicleId,
  }));
  const slots = removeAll ? rows.length : vehicleSlots(model.unitType, model.unitCount, rows.length);
  while (rows.length < slots) rows.push({ allocationId: null, driverId: null, vehicleId: null });
  if (initialDriverId && rows[0] && rows[0].driverId !== initialDriverId) {
    const last = lastVehicle(initialDriverId, fleet.drivers, fleet.vehicles);
    rows[0] = { ...rows[0], driverId: initialDriverId, vehicleId: last && !vehicleMisfit(last, model) ? last.id : rows[0].vehicleId };
  }
  return rows;
}

export function AssignDialog(props: AssignDialogProps) {
  // Re-initialise the rows whenever the saved allocations change (after a refresh).
  const signature = props.model.current.map((a) => `${a.id}:${a.driverId}:${a.vehicleId}:${a.httpStatus}`).join("|");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    if (busy) return;
    setError(null);
    props.onClose();
  };
  return (
    <AssignDialogInner
      key={`${props.open}:${signature}`}
      {...props}
      onClose={close}
      onDone={() => {
        setError(null);
        props.onClose();
      }}
      error={error}
      setError={setError}
      busy={busy}
      setBusy={setBusy}
    />
  );
}

type Adding = { type: "driver" | "vehicle"; row: number } | null;

function AssignDialogInner({
  model,
  fleet,
  open,
  onClose,
  initialDriverId,
  removeAll = false,
  onDone,
  error,
  setError,
  busy,
  setBusy,
}: AssignDialogProps & { onDone: () => void; error: string | null; setError: (m: string | null) => void; busy: boolean; setBusy: (b: boolean) => void }) {
  const router = useRouter();
  const [drivers, setDrivers] = useState<DriverOption[]>(fleet.drivers);
  const [vehicles, setVehicles] = useState<VehicleOption[]>(fleet.vehicles);
  const [rows, setRows] = useState<DesiredRow[]>(() => initialRows(model, initialDriverId, removeAll, fleet));
  const [adding, setAdding] = useState<Adding>(null);
  const [sending, setSending] = useState<"send" | "save" | null>(null);

  // Drivers or vehicles already assigned but since deactivated still need a name in the picker.
  const driverItems = (() => {
    const extra = model.current
      .filter((a) => a.driverId && !drivers.some((d) => d.id === a.driverId))
      .map((a): DriverOption => ({ id: a.driverId!, name: `${a.driverName ?? "Unknown"} (inactive)`, phoneE164: a.driverPhone ?? "", preferredContact: "VOICE", contactMethods: [], licenseNumber: null, lastVehicleId: null }));
    return [...drivers, ...extra];
  })();
  const vehicleItems = (() => {
    const extra = model.current
      .filter((a) => a.vehicleId && !vehicles.some((v) => v.id === a.vehicleId))
      .map((a): VehicleOption => ({ id: a.vehicleId!, make: null, model: "(inactive)", colour: null, registration: a.registration ?? "Unknown", description: null, seats: null }));
    return [...vehicles, ...extra];
  })();

  const cancelled = CANCELLED.includes(model.status);
  const base = { kind: model.kind, current: model.current, rows, usedIdentifiers: model.usedIdentifiers };
  const sendPlan = planAssignment({ ...base, send: true });
  const savePlan = planAssignment({ ...base, send: false });
  const addsDriver = sendPlan.steps.some((s) => s.op === "put");
  const blockedByStatus = cancelled && addsDriver ? `Booking ${model.ref} is cancelled, so no driver can be assigned.` : null;
  const problems = [...new Set([...(blockedByStatus ? [blockedByStatus] : []), ...sendPlan.problems])];
  // Why "Save without sending" is off while sending is possible (a disabled button cannot show a tooltip).
  const saveBlocked = !problems.length && !sendPlan.empty && savePlan.problems.length > 0 ? savePlan.problems.join(" ") : null;

  const setRow = (i: number, patch: Partial<DesiredRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const takenByOther = (i: number, vehicleId: string) => rows.some((r, j) => j !== i && r.vehicleId === vehicleId);
  // Newly chosen driver whose last vehicle does not suit the booking: left empty, with the reason.
  const notPrefilled = (i: number): string | null => {
    const row = rows[i];
    const cur = model.current.find((a) => a.id === row.allocationId);
    if (!row.driverId || row.vehicleId || cur?.driverId === row.driverId) return null;
    const last = lastVehicle(row.driverId, drivers, vehicles);
    const reason = last && !takenByOther(i, last.id) ? vehicleMisfit(last, model) : null;
    return last && reason ? `Last vehicle ${last.registration} not filled in: ${reason}. Choose a suitable vehicle.` : null;
  };
  const chooseDriver = (i: number, driverId: string | null) => {
    if (!driverId) return setRow(i, { driverId: null, vehicleId: null });
    const row = rows[i];
    const last = lastVehicle(driverId, drivers, vehicles);
    const usable = last && !takenByOther(i, last.id) && !vehicleMisfit(last, model);
    setRow(i, { driverId, vehicleId: row.vehicleId ?? (usable ? last.id : null) });
  };

  async function submit(send: boolean) {
    setError(null);
    setBusy(true);
    setSending(send ? "send" : "save");
    try {
      const r = await assignDriverAction({ bookingId: model.bookingId, journeyId: model.journeyId, rows, send });
      if (!r.ok) {
        setError(r.message);
        // Some steps may have completed (e.g. the old driver removed); show the saved state.
        if (r.outcomes.length) router.refresh();
        return;
      }
      toast.success(r.message);
      if (r.warning) toast.warning(r.warning, { duration: 10_000 });
      onDone();
      router.refresh();
    } catch {
      setError("Could not reach the server. Refresh the page and check the booking before trying again.");
    } finally {
      setBusy(false);
      setSending(null);
    }
  }

  const footer = adding ? (
    <AddFooter adding={adding} busy={busy} onCancel={() => setAdding(null)} />
  ) : (
    <div className="flex w-full flex-col-reverse gap-2 lg:flex-row lg:justify-end">
      <Button type="button" variant="outline" className="min-h-11 lg:min-h-9" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      <Button
        type="button"
        variant="secondary"
        className="min-h-11 lg:min-h-9"
        onClick={() => submit(false)}
        disabled={busy || savePlan.empty || savePlan.problems.length > 0 || !!blockedByStatus}
        aria-describedby={saveBlocked ? "assign-save-blocked" : undefined}
      >
        {sending === "save" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Save without sending
      </Button>
      <Button
        type="button"
        className="min-h-11 lg:min-h-9"
        onClick={() => submit(true)}
        disabled={busy || sendPlan.empty || problems.length > 0}
      >
        {sending === "send" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
        {sending === "send" ? "Sending…" : "Save and send to HolidayTaxis"}
      </Button>
    </div>
  );

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      busy={busy}
      wide
      title={adding ? (adding.type === "driver" ? "Add new driver" : "Add new vehicle") : `${removeAll ? "Remove driver" : "Assign driver"} · ${model.ref}`}
      description={
        adding ? (
          "Saved to the driver list, then chosen for this job."
        ) : (
          <>
            {model.kindLabel}, {model.pickupLabel} (UK time). {model.from} <ArrowRight className="inline size-3.5" aria-label="to" /> {model.to}
          </>
        )
      }
      footer={footer}
    >
      {adding ? (
        <AddInline
          adding={adding}
          setBusy={setBusy}
          setError={setError}
          error={error}
          onDriver={(d) => {
            setDrivers((ds) => [...ds, d].sort((a, b) => a.name.localeCompare(b.name)));
            chooseDriver(adding.row, d.id);
            setAdding(null);
          }}
          onVehicle={(v) => {
            setVehicles((vs) => [...vs, v].sort((a, b) => a.registration.localeCompare(b.registration)));
            setRow(adding.row, { vehicleId: v.id });
            setAdding(null);
          }}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {model.vehicleName ?? "Vehicle not given"}
            {model.unitType === "vehicle" && model.unitCount && model.unitCount > 1 ? ` · ${model.unitCount} vehicles` : ""}
            {` · ${model.pax} passenger${model.pax === 1 ? "" : "s"}`}
          </p>
          {cancelled ? (
            <Alert variant="destructive">
              <AlertTriangle aria-hidden />
              <AlertTitle>Booking cancelled</AlertTitle>
              <AlertDescription>Drivers can only be removed from a cancelled booking.</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-3">
            {rows.map((row, i) => {
              const cur = row.allocationId ? model.current.find((a) => a.id === row.allocationId) : null;
              const vehicleWarning = notPrefilled(i);
              const changed = cur && (cur.driverId !== row.driverId || cur.vehicleId !== row.vehicleId);
              return (
                <fieldset key={i} className="flex min-w-0 flex-col gap-2.5 rounded-xl border p-3">
                  <legend className="px-1 text-sm font-semibold">
                    {rows.length > 1 ? `Vehicle ${i + 1}` : "Driver and vehicle"}
                    {cur ? <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">{cur.vehicleIdentifier}</span> : null}
                  </legend>
                  {cur ? (
                    <p className="text-xs text-muted-foreground">
                      Now: {cur.driverName ?? "No driver"}
                      {cur.registration ? ` · ${cur.registration}` : ""} ·{" "}
                      {sendState(cur).label}
                    </p>
                  ) : null}
                  <div className="grid gap-2.5 md:grid-cols-2">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <Label htmlFor={`as-${model.journeyId}-d${i}`}>Driver</Label>
                      <DriverPicker
                        id={`as-${model.journeyId}-d${i}`}
                        drivers={driverItems}
                        value={row.driverId}
                        onChange={(id) => chooseDriver(i, id)}
                        disabled={busy}
                        clearable
                      />
                      <Button type="button" variant="link" size="sm" className="h-auto w-fit p-0 text-link" onClick={() => setAdding({ type: "driver", row: i })} disabled={busy}>
                        <Plus aria-hidden /> Add new driver
                      </Button>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <Label htmlFor={`as-${model.journeyId}-v${i}`}>Vehicle</Label>
                      <VehiclePicker
                        id={`as-${model.journeyId}-v${i}`}
                        vehicles={vehicleItems}
                        value={row.vehicleId}
                        onChange={(id) => setRow(i, { vehicleId: id })}
                        disabled={busy}
                        pax={paxPerUnit(model)}
                      />
                      <Button type="button" variant="link" size="sm" className="h-auto w-fit p-0 text-link" onClick={() => setAdding({ type: "vehicle", row: i })} disabled={busy}>
                        <Plus aria-hidden /> Add new vehicle
                      </Button>
                    </div>
                  </div>
                  <div aria-live="polite" className="empty:hidden">
                    {vehicleWarning ? (
                      <p className="flex items-start gap-1.5 text-sm font-medium">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-query-foreground" aria-hidden />
                        <span className="min-w-0 break-words">{vehicleWarning}</span>
                      </p>
                    ) : null}
                  </div>
                  {cur && !row.driverId && !row.vehicleId ? (
                    <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                      <Trash2 className="size-4" aria-hidden /> {cur.sent ? "Will be removed here and at HolidayTaxis." : "Will be removed."}
                    </p>
                  ) : changed && cur?.sent ? (
                    <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                      The current allocation ({cur.vehicleIdentifier}) is removed at HolidayTaxis first, then the new one is sent.
                    </p>
                  ) : null}
                </fieldset>
              );
            })}
          </div>

          {problems.length ? (
            <ul className="text-sm text-destructive" aria-live="polite">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : null}

          {saveBlocked ? (
            <p id="assign-save-blocked" className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>&ldquo;Save without sending&rdquo; is off: {saveBlocked}</span>
            </p>
          ) : null}

          {!sendPlan.empty && !problems.length ? (
            <Preview steps={sendPlan.steps} ref_={model.ref} drivers={driverItems} vehicles={vehicleItems} />
          ) : sendPlan.empty && !problems.length ? (
            <p className="text-sm text-muted-foreground">Nothing to send: HolidayTaxis already has these details.</p>
          ) : null}

          {error ? (
            <Alert variant="destructive" aria-live="assertive">
              <AlertTriangle aria-hidden />
              <AlertTitle>Not completed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>
      )}
    </FormDialog>
  );
}

// ───────────────────────── Preview ─────────────────────────

function Preview({ steps, ref_, drivers, vehicles }: { steps: PlanStep[]; ref_: string; drivers: DriverOption[]; vehicles: VehicleOption[] }) {
  const remote = steps.filter((s) => s.remote);
  const local = steps.filter((s) => !s.remote);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {remote.length ? (
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-xs font-semibold text-muted-foreground">&ldquo;Save and send&rdquo; sends to HolidayTaxis, in this order</p>
          <ol className="flex min-w-0 flex-col gap-2">
            {remote.map((s, i) => {
              const d = s.op === "put" ? drivers.find((x) => x.id === s.driverId) : null;
              const v = s.op === "put" && s.vehicleId ? (vehicles.find((x) => x.id === s.vehicleId) ?? null) : null;
              return (
                <li key={i} className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-muted p-3">
                  <span className="font-mono text-xs font-bold break-all">
                    {s.op === "put" ? "PUT" : "DELETE"} /bookings/{ref_}/vehicles/{s.vehicleIdentifier}
                  </span>
                  {d ? (
                    <>
                      <dl className="grid grid-cols-[7rem_1fr] gap-x-2 gap-y-0.5 text-xs">
                        <dt className="text-muted-foreground">Driver</dt>
                        <dd className="min-w-0 break-words">{d.name}</dd>
                        <dt className="text-muted-foreground">Phone</dt>
                        <dd className="font-mono">{formatPhone(d.phoneE164)}</dd>
                        <dt className="text-muted-foreground">Preferred</dt>
                        <dd>{CONTACT_LABEL[d.preferredContact as ContactMethodValue] ?? d.preferredContact}</dd>
                        <dt className="text-muted-foreground">Contact by</dt>
                        <dd>{buildDriverEventBody(d, v).driver.contactMethods?.map((m) => CONTACT_LABEL[m as ContactMethodValue] ?? m).join(", ")}</dd>
                        {v ? (
                          <>
                            <dt className="text-muted-foreground">Vehicle</dt>
                            <dd className="min-w-0 break-words">
                              {[v.colour, v.make, v.model].filter(Boolean).join(" ") || "Details not set"} · <span className="font-mono">{v.registration}</span>
                            </dd>
                            {v.description ? (
                              <>
                                <dt className="text-muted-foreground">Description</dt>
                                <dd className="min-w-0 break-words">{v.description}</dd>
                              </>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <dt className="text-muted-foreground">Vehicle</dt>
                            <dd>Not sent</dd>
                          </>
                        )}
                      </dl>
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground">Request body</summary>
                        <pre className="mt-1 overflow-auto font-mono whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {JSON.stringify(buildDriverEventBody(d, v), null, 2)}
                        </pre>
                      </details>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">Removes this driver and vehicle from the booking at HolidayTaxis.</span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
      {local.length ? (
        <p className="text-xs text-muted-foreground">
          Also {local.length === 1 ? "one change" : `${local.length} changes`} saved here only (not known to HolidayTaxis yet):{" "}
          {local.map((s) => (s.op === "delete" ? `remove ${s.vehicleIdentifier}` : `${s.vehicleIdentifier} ${drivers.find((d) => d.id === s.driverId)?.name ?? ""}`)).join(", ")}.
        </p>
      ) : null}
    </div>
  );
}

// ───────────────────────── Add new driver / vehicle inline ─────────────────────────

const ADD_FORM = { driver: "assign-add-driver", vehicle: "assign-add-vehicle" } as const;

function AddFooter({ adding, busy, onCancel }: { adding: NonNullable<Adding>; busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex w-full flex-col-reverse gap-2 lg:flex-row lg:justify-end">
      <Button type="button" variant="outline" className="min-h-11 lg:min-h-9" onClick={onCancel} disabled={busy}>
        Back
      </Button>
      <Button type="submit" form={ADD_FORM[adding.type]} className="min-h-11 lg:min-h-9" disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {adding.type === "driver" ? "Save driver" : "Save vehicle"}
      </Button>
    </div>
  );
}

function AddInline({
  adding,
  setBusy,
  setError,
  error,
  onDriver,
  onVehicle,
}: {
  adding: NonNullable<Adding>;
  setBusy: (b: boolean) => void;
  setError: (m: string | null) => void;
  error: string | null;
  onDriver: (d: DriverOption) => void;
  onVehicle: (v: VehicleOption) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {adding.type === "driver" ? (
        <DriverForm
          formId={ADD_FORM.driver}
          driverId={null}
          initial={EMPTY_DRIVER}
          showActive={false}
          onBusyChange={setBusy}
          onError={setError}
          onSaved={(saved, message) => {
            setError(null);
            toast.success(message);
            const d = driverFormSchema.parse(saved.values);
            onDriver({ id: saved.id, name: d.name, phoneE164: d.phoneE164, preferredContact: d.preferredContact, contactMethods: d.contactMethods, licenseNumber: d.licenseNumber, lastVehicleId: null });
          }}
        />
      ) : (
        <VehicleForm
          formId={ADD_FORM.vehicle}
          vehicleId={null}
          initial={EMPTY_VEHICLE}
          showActive={false}
          onBusyChange={setBusy}
          onError={setError}
          onSaved={(saved, message) => {
            setError(null);
            toast.success(message);
            const v = vehicleFormSchema.parse(saved.values);
            onVehicle({ id: saved.id, make: v.make, model: v.model, colour: v.colour, registration: v.registration, description: v.description, seats: v.seats });
          }}
        />
      )}
      {error ? (
        <Alert variant="destructive" aria-live="assertive">
          <AlertTriangle aria-hidden />
          <AlertTitle>Not saved</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
