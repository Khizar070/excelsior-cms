import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Labels and badges shared by the Sync log list and run detail.

export type RunStatus = "running" | "success" | "partial" | "failed";
export type RunKind = "sync" | "initial_load" | "reconcile";

export const RUN_KIND_LABEL: Record<RunKind, string> = {
  sync: "Sync",
  initial_load: "Initial load",
  reconcile: "Reconciliation",
};

const STATUS: Record<RunStatus, { label: string; className: string }> = {
  success: { label: "Success", className: "bg-status-accepted text-status-accepted-foreground" },
  partial: { label: "Partial", className: "bg-status-new text-status-new-foreground" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive dark:bg-destructive/20" },
  running: { label: "Running", className: "bg-secondary text-secondary-foreground" },
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const s = STATUS[status];
  return <Badge className={cn("border-transparent", s.className)}>{s.label}</Badge>;
}

/** "8 s", "3 min 4 s", "1 h 12 min"; "running" when not finished. */
export function formatDuration(start: Date, end: Date | null): string {
  if (!end) return "running";
  const s = Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${s % 60} s`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** No answer or an error status is shown in the destructive colour in the API call log. */
export function isFailedCall(status: number | null, category: string | null): boolean {
  return status === null || status >= 400 || category !== null;
}
