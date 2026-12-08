"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { DateField, DatePopover } from "@/components/date-field";
import { Button } from "@/components/ui/button";

function dayHref(date: string, unassigned: boolean) {
  return `/day?date=${date}${unassigned ? "&unassigned=1" : ""}`;
}

function useGoToDay(unassigned: boolean) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return {
    pending,
    go: (v: string | null) => {
      if (v) startTransition(() => router.push(dayHref(v, unassigned)));
    },
  };
}

/** md and up: date field next to Previous / Today / Tomorrow / Next. */
export function DayDatePicker({ date, unassigned }: { date: string; unassigned: boolean }) {
  const { go } = useGoToDay(unassigned);
  return (
    <DateField
      id="day-date"
      value={date}
      onChange={go}
      clearable={false}
      className="min-h-11 w-full sm:w-40 lg:min-h-9"
    />
  );
}

const stripFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

/** Phones: one line, "‹ Tue 8 Dec ›". Tapping the date opens the calendar. */
export function DayDateStrip({
  date,
  prev,
  next,
  today,
  relative,
  unassigned,
}: {
  date: string;
  prev: string;
  next: string;
  today: string;
  relative: string | null;
  unassigned: boolean;
}) {
  const { go, pending } = useGoToDay(unassigned);
  const label = stripFmt.format(new Date(`${date}T00:00:00Z`));
  return (
    <nav aria-label="Choose day" className="flex items-center gap-1" aria-busy={pending}>
      <Button asChild variant="ghost" size="icon" className="size-11 shrink-0">
        <Link href={dayHref(prev, unassigned)} aria-label="Previous day">
          <ChevronLeft aria-hidden />
        </Link>
      </Button>
      <DatePopover value={date} onSelect={go} align="center">
        <Button variant="ghost" className="min-h-11 min-w-0 flex-1 text-base font-semibold" aria-label={`${label}, choose another date`}>
          <span className="truncate">
            {label}
            {relative ? <span className="font-normal text-muted-foreground"> · {relative}</span> : null}
          </span>
        </Button>
      </DatePopover>
      <Button asChild variant="ghost" size="icon" className="size-11 shrink-0">
        <Link href={dayHref(next, unassigned)} aria-label="Next day">
          <ChevronRight aria-hidden />
        </Link>
      </Button>
      {date !== today ? (
        <Button asChild variant="outline" size="sm" className="min-h-11 shrink-0">
          <Link href={dayHref(today, unassigned)}>Today</Link>
        </Button>
      ) : null}
    </nav>
  );
}
