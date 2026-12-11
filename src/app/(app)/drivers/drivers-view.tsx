"use client";

import { Loader2, Plus, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { deleteDriverAction as deleteDriverActionServer, setDriverActiveAction as setDriverActiveActionServer } from "@/components/dispatch/actions";
import { withSession } from "@/lib/auth/with-session";
import { DriverForm, EMPTY_DRIVER } from "@/components/dispatch/driver-form";
import { FleetRowActions } from "@/components/dispatch/fleet-row-actions";
import { FleetToolbar } from "@/components/dispatch/fleet-toolbar";
import { FormDialog } from "@/components/form-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActiveFilter, DriverRow } from "@/modules/dispatch/fleet";
import { formatPhone } from "@/modules/dispatch/phone";
import { CONTACT_LABEL, type ContactMethodValue, type DriverFormValues } from "@/modules/dispatch/schemas";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const deleteDriverAction = withSession(deleteDriverActionServer);
const setDriverActiveAction = withSession(setDriverActiveActionServer);

const label = (m: string) => CONTACT_LABEL[m as ContactMethodValue] ?? m;

function toForm(d: DriverRow): DriverFormValues {
  return {
    name: d.name,
    phone: d.phoneE164,
    preferredContact: d.preferredContact as ContactMethodValue,
    contactMethods: d.contactMethods.filter((m): m is ContactMethodValue => m in CONTACT_LABEL),
    licenseNumber: d.licenseNumber ?? "",
    active: d.active,
  };
}

export function DriversView({ rows, q, show, filtered }: { rows: DriverRow[]; q: string; show: ActiveFilter; filtered: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<DriverRow | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setEditing(null);
    setError(null);
  };

  const actions = (d: DriverRow) => (
    <FleetRowActions
      name={d.name}
      active={d.active}
      allocations={d.allocations}
      onEdit={() => setEditing(d)}
      setActive={(active) => setDriverActiveAction({ id: d.id, active })}
      remove={() => deleteDriverAction({ id: d.id })}
    />
  );
  const status = (d: DriverRow) => (d.active ? null : <Badge variant="outline">Inactive</Badge>);

  return (
    <>
      <FleetToolbar
        q={q}
        show={show}
        noun="drivers"
        defaultShow="all"
        searchLabel="Search name, phone or licence"
        action={
          <Button className="min-h-11 lg:min-h-9" onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add driver
          </Button>
        }
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <UsersRound className="size-6" aria-hidden />
            </span>
            <p className="max-w-md text-muted-foreground">
              {filtered ? "No drivers match this search." : "No drivers yet. Add your drivers so you can assign them to jobs."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Cards below md */}
          <ul className="flex flex-col gap-3 md:hidden" aria-label="Drivers">
            {rows.map((d) => (
              <li key={d.id} className="flex items-start gap-2 rounded-xl border bg-card p-3.5 text-card-foreground">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold break-words">{d.name}</span>
                    {status(d)}
                  </div>
                  <a href={`tel:${d.phoneE164}`} className="w-fit font-mono text-sm text-link hover:underline">
                    {formatPhone(d.phoneE164)}
                  </a>
                  <span className="text-sm text-muted-foreground">
                    Prefers {label(d.preferredContact)}
                    {d.contactMethods.length > 1 ? ` · also ${d.contactMethods.filter((m) => m !== d.preferredContact).map(label).join(", ")}` : ""}
                  </span>
                  {d.licenseNumber ? <span className="font-mono text-xs text-muted-foreground">Licence {d.licenseNumber}</span> : null}
                </div>
                {actions(d)}
              </li>
            ))}
          </ul>

          {/* Table from md */}
          <div className="hidden rounded-xl border md:block">
            <Table aria-label="Drivers">
              <TableHeader className="bg-muted">
                <TableRow>
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead className="hidden lg:table-cell">Licence</TableHead>
                  <TableHead className="text-right">Jobs</TableHead>
                  <TableHead className="w-12 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((d) => (
                  <TableRow key={d.id} className={d.active ? undefined : "text-muted-foreground"}>
                    <TableCell className="pl-4 font-medium whitespace-normal">
                      <span className="mr-2">{d.name}</span>
                      {status(d)}
                    </TableCell>
                    <TableCell className="font-mono whitespace-nowrap">{formatPhone(d.phoneE164)}</TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="font-medium">{label(d.preferredContact)}</span>
                      {d.contactMethods.length > 1 ? (
                        <span className="text-muted-foreground">, {d.contactMethods.filter((m) => m !== d.preferredContact).map(label).join(", ")}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="hidden font-mono lg:table-cell">{d.licenseNumber ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{d.allocations}</TableCell>
                    <TableCell className="pr-4 text-right">{actions(d)}</TableCell>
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
        title={editing === "new" ? "Add driver" : editing ? `Edit ${editing.name}` : ""}
        description="Name, phone and contact methods are sent to HolidayTaxis when the driver is assigned to a job."
        footer={
          <div className="flex w-full flex-col-reverse gap-2 lg:flex-row lg:justify-end">
            <Button type="button" variant="outline" className="min-h-11 lg:min-h-9" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="driver-form" className="min-h-11 lg:min-h-9" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Save driver
            </Button>
          </div>
        }
      >
        {editing !== null ? (
          <div className="flex flex-col gap-4">
            <DriverForm
              key={editing === "new" ? "new" : editing.id}
              formId="driver-form"
              driverId={editing === "new" ? null : editing.id}
              initial={editing === "new" ? EMPTY_DRIVER : toForm(editing)}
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
                Changes apply to new assignments. To update HolidayTaxis for jobs already sent, open the job and send it again.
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
