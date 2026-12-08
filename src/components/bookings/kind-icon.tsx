import { MapPinned, PlaneLanding, PlaneTakeoff } from "lucide-react";
import { cn } from "@/lib/utils";

const KIND_ICON = { arrival: PlaneLanding, departure: PlaneTakeoff, tailormade: MapPinned } as const;

/** Arrival / departure / tailormade icon, as on the day sheet. Decorative: pair it with a text label. */
export function KindIcon({ kind, className }: { kind: keyof typeof KIND_ICON; className?: string }) {
  const Icon = KIND_ICON[kind];
  return <Icon className={cn("size-4 shrink-0", className)} aria-hidden />;
}
