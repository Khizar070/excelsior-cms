"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SyncNowButton } from "./sync-now-button";

// Sync status chip (docs/08-screens.md): "Synced 12 min ago", amber after 90 minutes,
// red after 3 hours or when the last run failed. Times shown in Europe/London.

const AMBER_AFTER_MS = 90 * 60 * 1000;
const RED_AFTER_MS = 3 * 60 * 60 * 1000;

type Level = "ok" | "warn" | "bad";

export interface SyncStatusProps {
  lastSuccessAt: string | null;
  lastStatus: "running" | "success" | "partial" | "failed" | null;
}

function relative(ms: number) {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

function ukTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function describe({ lastSuccessAt, lastStatus }: SyncStatusProps, now: number): { level: Level; text: string } {
  if (lastStatus === "failed") return { level: "bad", text: "Sync failed" };
  if (!lastSuccessAt) return { level: "bad", text: "Never synced" };
  const age = now - new Date(lastSuccessAt).getTime();
  const level: Level = age > RED_AFTER_MS ? "bad" : age > AMBER_AFTER_MS || lastStatus === "partial" ? "warn" : "ok";
  return { level, text: `Synced ${relative(age)}` };
}

const LEVEL_CLASSES: Record<Level, string> = {
  ok: "bg-status-accepted text-status-accepted-foreground",
  warn: "bg-status-new text-status-new-foreground",
  bad: "bg-status-cancel-pending text-status-cancel-pending-foreground",
};

// Solid dot on the top bar: the chip's foreground colour reads on both themes.
const DOT_CLASSES: Record<Level, string> = {
  ok: "text-status-accepted-foreground",
  warn: "text-status-new-foreground",
  bad: "text-destructive",
};

function tooltipText(props: SyncStatusProps) {
  const parts = [props.lastSuccessAt ? `Last successful sync: ${ukTime(props.lastSuccessAt)} (UK time)` : "No successful sync yet"];
  if (props.lastStatus === "partial") parts.push("Last run finished with errors");
  if (props.lastStatus === "failed") parts.push("Last run failed");
  return parts.join(". ");
}

/** Full chip with text, for the desktop top bar. */
export function SyncStatusChip(props: SyncStatusProps) {
  const now = useNow();
  const { level, text } = describe(props, now);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap tabular-nums",
            LEVEL_CLASSES[level],
          )}
          tabIndex={0}
        >
          <span className="size-2 rounded-full bg-current" aria-hidden />
          <span suppressHydrationWarning>{text}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{tooltipText(props)}</TooltipContent>
    </Tooltip>
  );
}

/** Phones: a dot in the top bar that opens a small sheet with the sync time, status and "Sync now". */
export function SyncStatusDot(props: SyncStatusProps) {
  const now = useNow();
  const { level, text } = describe(props, now);
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label={`${text}. Sync details`}
          suppressHydrationWarning
        >
          <span className={cn("size-3 rounded-full bg-current", DOT_CLASSES[level])} aria-hidden />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="rounded-t-xl pb-[max(1rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="text-left">
          <SheetTitle>Sync</SheetTitle>
          <SheetDescription>Bookings fetched from HolidayTaxis. Times are UK time.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4">
          <span
            className={cn("inline-flex h-8 w-fit items-center gap-2 rounded-full px-3 text-sm font-medium tabular-nums", LEVEL_CLASSES[level])}
            suppressHydrationWarning
          >
            <span className="size-2 rounded-full bg-current" aria-hidden />
            {text}
          </span>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Last success</dt>
            <dd suppressHydrationWarning>{props.lastSuccessAt ? `${ukTime(props.lastSuccessAt)} (UK)` : "Never"}</dd>
            <dt className="text-muted-foreground">Last run</dt>
            <dd>{RUN_TEXT[props.lastStatus ?? "none"]}</dd>
          </dl>
          <div className="grid grid-cols-2 gap-2">
            <SyncNowButton className="w-full" />
            <Button asChild variant="ghost" className="min-h-11">
              <Link href="/sync" onClick={() => setOpen(false)}>
                Sync log
              </Link>
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

const RUN_TEXT: Record<NonNullable<SyncStatusProps["lastStatus"]> | "none", string> = {
  success: "OK",
  partial: "Finished with errors",
  failed: "Failed",
  running: "Running",
  none: "No runs yet",
};
