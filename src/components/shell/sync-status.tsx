"use client";

import { useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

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

/** Compact dot for the mobile top bar. Same colours, label for screen readers. */
export function SyncStatusDot(props: SyncStatusProps) {
  const now = useNow();
  const { level, text } = describe(props, now);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn("inline-flex size-11 items-center justify-center rounded-full")}
          tabIndex={0}
          role="img"
          aria-label={text}
          suppressHydrationWarning
        >
          <span className={cn("size-3 rounded-full bg-current", DOT_CLASSES[level])} aria-hidden />
        </span>
      </TooltipTrigger>
      <TooltipContent suppressHydrationWarning>{text}. {tooltipText(props)}</TooltipContent>
    </Tooltip>
  );
}
