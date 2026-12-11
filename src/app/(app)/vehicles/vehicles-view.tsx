"use client";

import { CarFront, Loader2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { deleteVehicleAction as deleteVehicleActionServer, setVehicleActiveAction as setVehicleActiveActionServer } from "@/components/dispatch/actions";
import { withSession } from "@/lib/auth/with-session";
import { FleetRowActions } from "@/components/dispatch/fleet-row-actions";
import { FleetToolbar } from "@/components/dispatch/fleet-toolbar";
import { EMPTY_VEHICLE, VehicleForm } from "@/components/dispatch/vehicle-form";
import { FormDialog } from "@/components/form-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActiveFilter, VehicleRow } from "@/modules/dispatch/fleet";
import type { VehicleFormValues } from "@/modules/dispatch/schemas";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const deleteVehicleAction = withSession(deleteVehicleActionServer);
const setVehicleActiveAction = withSession(setVehicleActiveActionServer);

function toForm(v: VehicleRow): VehicleFormValues {
  return {
    make: v.make ?? "",
    model: v.model ?? "",
    colour: v.colour ?? "",
    registration: v.registration,
    seats: v.seats != null ? String(v.seats) : "",
    description: v.description ?? "",
    active: v.active,
  };
}

const makeModel = (v: VehicleRow) => [v.make, v.model].filter(Boolean).join(" ") || "Make and model not set";

export function VehiclesView({ rows, q, show, filtered }: { rows: VehicleRow[]; q: string; show: ActiveFilter; filtered: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<VehicleRow | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setEditing(null);
    setError(null);
  };

  const actions = (v: VehicleRow) => (
    <FleetRowActions
      name={v.registration}
      active={v.active}
      allocations={v.allocations}
      onEdit={() => setEditing(v)}
      setActive={(active) => setVehicleActiveAction({ id: v.id, active })}
      remove={() => deleteVehicleAction({ id: v.id })}
    />
  );
  const status = (v: VehicleRow) => (v.active ? null : <Badge variant="outline">Inactive</Badge>);

  return (
    <>
      <FleetToolbar
        q={q}
        show={show}
        noun="vehicles"
        searchLabel="Search plate, make, model or colour"
        action={
          <Button className="min-h-11 lg:min-h-9" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add vehicle
          </Button>
        }
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <CarFront className="size-6" aria-hidden />
            </span>
            <p className="max-w-md text-muted-foreground">
              {filtered ? "No vehicles match this search." : "No vehicles yet. Add your fleet so drivers can be sent with their car."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-3 md:hidden" aria-label="Vehicles">
            {rows.map((v) => (
              <li key={v.id} className="flex items-start gap-2 rounded-xl border bg-card p-3.5 text-card-foreground">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold whitespace-nowrap">{v.registration}</span>
                    {status(v)}
                  </div>
                  <span className="break-words">
                    {makeModel(v)}
                    {v.colour ? <span className="text-muted-foreground"> · {v.colour}</span> : null}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {v.seats ? `${v.seats} seats` : "Seats not set"}
                    {v.description ? ` · ${v.description}` : ""}
                  </span>
                </div>
                {actions(v)}
              </li>
            ))}
          </ul>

          <div className="hidden rounded-xl border md:block">
            <Table aria-label="Vehicles">
              <TableHeader className="bg-muted">
                <TableRow>
                  <TableHead className="pl-4">Registration</TableHead>
                  <TableHead>Make and model</TableHead>
                  <TableHead>Colour</TableHead>
                  <TableHead className="text-right">Seats</TableHead>
                  <TableHead className="hidden lg:table-cell">Description</TableHead>
                  <TableHead className="text-right">Jobs</TableHead>
                  <TableHead className="w-12 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((v) => (
                  <TableRow key={v.id} className={v.active ? undefined : "text-muted-foreground"}>
                    <TableCell className="pl-4 whitespace-nowrap">
                      <span className="mr-2 font-mono font-medium">{v.registration}</span>
                      {status(v)}
                    </TableCell>
                    <TableCell className="whitespace-normal">{makeModel(v)}</TableCell>
                    <TableCell>{v.colour ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{v.seats ?? "—"}</TableCell>
                    <TableCell className="hidden whitespace-normal lg:table-cell">{v.description ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{v.allocations}</TableCell>
                    <TableCell className="pr-4 text-right">{actions(v)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <FormDialog
        open={editing !== null}
        onClose={close}
        busy={busy}
        title={editing === "new" ? "Add vehicle" : editing ? `Edit ${editing.registration}` : ""}
        description="Give colour and description in English: HolidayTaxis shows them to the passenger."
        footer={
          <div className="flex w-full flex-col-reverse gap-2 lg:flex-row lg:justify-end">
            <Button type="button" variant="outline" className="min-h-11 lg:min-h-9" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="vehicle-form" className="min-h-11 lg:min-h-9" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Save vehicle
            </Button>
          </div>
        }
      >
        {editing !== null ? (
          <div className="flex flex-col gap-4">
            <VehicleForm
              key={editing === "new" ? "new" : editing.id}
              formId="vehicle-form"
              vehicleId={editing === "new" ? null : editing.id}
              initial={editing === "new" ? EMPTY_VEHICLE : toForm(editing)}
              onBusyChange={setBusy}
              onError={setError}
              onSaved={(_, message) => {
                toast.success(message);
                close();
                router.refresh();
              }}
            />
            {editing !== "new" && editing.allocations > 0 ? (
              <p className="text-xs text-muted-foreground">
                Changes apply to new assignments. Jobs already sent to HolidayTaxis can be sent again from the job.
              </p>
            ) : null}
            {error ? (
              <Alert variant="destructive" aria-live="assertive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
          </div>
        ) : null}
      </FormDialog>
    </>
  );
}
