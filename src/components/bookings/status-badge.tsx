import { AlarmClock, CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

// Status colours and labels from docs/07-design-system.md. Text label always shown, never colour alone.

const STATUS: Record<string, { label: string; className: string }> = {
  PCON: { label: "New", className: "bg-status-new text-status-new-foreground" },
  PAMM: { label: "Amended", className: "bg-status-amended text-status-amended-foreground" },
  PCAN: { label: "Cancellation", className: "bg-status-cancel-pending text-status-cancel-pending-foreground" },
  ACON: { label: "Accepted", className: "bg-status-accepted text-status-accepted-foreground" },
  AAMM: { label: "Accepted", className: "bg-status-accepted text-status-accepted-foreground" },
  ACAN: { label: "Cancelled", className: "bg-status-cancelled text-status-cancelled-foreground" },
};

export function statusLabel(status: string) {
  return STATUS[status]?.label ?? status;
}

export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  const s = STATUS[status] ?? { label: status, className: "bg-muted text-muted-foreground" };
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap",
        s.className,
        className,
      )}
      title={status}
    >
      {label ?? s.label}
    </span>
  );
}

/** "Within 24 h" flag for pending bookings that travel soon. */
export function SoonBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-status-cancel-pending px-2.5 text-xs font-semibold whitespace-nowrap text-status-cancel-pending-foreground",
        className,
      )}
    >
      <AlarmClock className="size-3.5" aria-hidden />
      Within 24 h
    </span>
  );
}

/** Pending booking whose first pickup is already in the past: red, kept apart from "Within 24 h". */
export function PassedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-destructive px-2.5 text-xs font-semibold whitespace-nowrap text-white",
        className,
      )}
    >
      <CircleAlert className="size-3.5" aria-hidden />
      Pickup passed
    </span>
  );
}

/** "Within 24 h" or "Pickup passed", or nothing. */
export function TimingBadge({ passed, urgent, className }: { passed: boolean; urgent: boolean; className?: string }) {
  if (passed) return <PassedBadge className={className} />;
  if (urgent) return <SoonBadge className={className} />;
  return null;
}

/** Outline "No driver" badge (docs/07-design-system.md: unassigned driver). */
export function NoDriverBadge() {
  return (
    <span className="inline-flex h-6 items-center rounded-full border border-border px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
      No driver
    </span>
  );
}
