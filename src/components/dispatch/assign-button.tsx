"use client";

import { UserPlus, UserRoundPen } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AssignModel } from "@/modules/dispatch/assign-model";
import type { FleetOptions } from "@/modules/dispatch/fleet";
import { sendState } from "@/modules/dispatch/status";
import { AssignDialog } from "./assign-dialog";
import { DriverPicker } from "./pickers";

const CANCELLED = ["PCAN", "ACAN"];

/** "Assign driver" / "Change" button that opens the assign dialog for one journey. */
export function AssignButton({ model, fleet, className, size = "default" }: { model: AssignModel; fleet: FleetOptions; className?: string; size?: "default" | "sm" }) {
  const [open, setOpen] = useState(false);
  if (CANCELLED.includes(model.status) && model.current.length === 0) return null;
  const assigned = model.current.some((a) => a.driverId);
  return (
    <>
      <Button
        type="button"
        variant={assigned ? "outline" : "default"}
        size={size}
        className={cn("min-h-11 lg:min-h-0", className)}
        onClick={() => setOpen(true)}
        aria-label={`${assigned ? "Change driver" : "Assign driver"} for ${model.ref} ${model.kindLabel.toLowerCase()}`}
      >
        {assigned ? <UserRoundPen aria-hidden /> : <UserPlus aria-hidden />}
        {assigned ? "Change" : "Assign driver"}
      </Button>
      {open ? <AssignDialog model={model} fleet={fleet} open onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/**
 * Day sheet inline picker (desktop): choose a driver straight from the row, then confirm in the
 * assign dialog, which shows what will be sent. Multi-vehicle jobs open the dialog directly.
 */
export function InlineDriverPicker({ model, fleet, jobLabel }: { model: AssignModel; fleet: FleetOptions; jobLabel: string }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const cancelled = CANCELLED.includes(model.status);
  const assigned = model.current.filter((a) => a.driverId);
  const multi = model.unitType === "vehicle" && (model.unitCount ?? 1) > 1;

  const current = assigned[0]?.driverId ?? null;
  const inactive = !!current && !fleet.drivers.some((d) => d.id === current);
  if (multi || assigned.length > 1 || cancelled || inactive) {
    return <AssignButton model={model} fleet={fleet} size="sm" />;
  }
  return (
    <div className="flex min-w-44 flex-col gap-0.5">
      <DriverPicker
        id={`inline-${model.journeyId}`}
        drivers={fleet.drivers}
        value={current}
        contextLabel={`Driver for ${jobLabel}`}
        onChange={(id) => {
          if (!id || id === current) return;
          setChosen(id);
          setOpen(true);
        }}
      />
      {assigned[0] && !assigned[0].confirmed ? (
        <span className="text-xs text-muted-foreground first-letter:uppercase">{sendState(assigned[0]).label}</span>
      ) : null}
      {open ? (
        <AssignDialog
          model={model}
          fleet={fleet}
          open
          initialDriverId={chosen}
          onClose={() => {
            setOpen(false);
            setChosen(null);
          }}
        />
      ) : null}
    </div>
  );
}
