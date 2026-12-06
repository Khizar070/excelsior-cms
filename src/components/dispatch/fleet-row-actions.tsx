"use client";

import { MoreHorizontal, Pencil, Power, PowerOff, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ResponsiveDialog } from "@/components/responsive-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { FleetResult } from "@/modules/dispatch/fleet";

/**
 * Edit / Deactivate (or Reactivate) / Delete for a driver or vehicle. Delete is offered only for
 * records that were never allocated; others are deactivated (docs/08-screens.md section 8).
 */
export function FleetRowActions({
  name,
  active,
  allocations,
  onEdit,
  setActive,
  remove,
}: {
  name: string;
  active: boolean;
  allocations: number;
  onEdit: () => void;
  setActive: (active: boolean) => Promise<FleetResult>;
  remove: () => Promise<FleetResult>;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"deactivate" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<FleetResult>) =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await fn();
        if (!r.ok) return setError(r.message);
        toast.success(r.message);
        setConfirm(null);
        router.refresh();
      } catch {
        setError("Could not reach the server. Try again.");
      }
    });

  const reactivate = () =>
    startTransition(async () => {
      try {
        const r = await setActive(true);
        if (r.ok) toast.success(r.message);
        else toast.error(r.message);
        router.refresh();
      } catch {
        toast.error("Could not reach the server. Try again.");
      }
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-11 lg:size-9" aria-label={`Actions for ${name}`} disabled={pending}>
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil aria-hidden /> Edit
          </DropdownMenuItem>
          {active ? (
            <DropdownMenuItem onSelect={() => setConfirm("deactivate")}>
              <PowerOff aria-hidden /> Deactivate
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={reactivate}>
              <Power aria-hidden /> Reactivate
            </DropdownMenuItem>
          )}
          {allocations === 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}>
                <Trash2 aria-hidden /> Delete
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <ResponsiveDialog
        open={confirm === "deactivate"}
        onClose={() => {
          setConfirm(null);
          setError(null);
        }}
        title={`Deactivate ${name}?`}
        description="Inactive records cannot be chosen for new jobs. Jobs already assigned keep them, and you can reactivate at any time."
        confirmLabel="Deactivate"
        onConfirm={() => run(() => setActive(false))}
        pending={pending}
      >
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </ResponsiveDialog>
      <ResponsiveDialog
        open={confirm === "delete"}
        onClose={() => {
          setConfirm(null);
          setError(null);
        }}
        title={`Delete ${name}?`}
        description="This record has never been assigned to a job. Deleting it cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => run(remove)}
        pending={pending}
      >
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </ResponsiveDialog>
    </>
  );
}
