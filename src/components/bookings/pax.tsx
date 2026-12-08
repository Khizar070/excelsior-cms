import { cn } from "@/lib/utils";

/** "7 pax", with the breakdown ("4 adults, 2 children, 1 infant") as a tooltip and for screen readers. */
export function Pax({ total, detail, className }: { total: string; detail: string; className?: string }) {
  return (
    <span className={cn("whitespace-nowrap tabular-nums", className)} title={detail}>
      <span aria-hidden>{total}</span>
      <span className="sr-only">{detail}</span>
    </span>
  );
}
