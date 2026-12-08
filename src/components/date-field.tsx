"use client";

import { CalendarDays, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { enGB } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// UK date picking (docs/07-design-system.md, Dates): the shadcn Calendar in a Popover, dates shown
// as "8 Dec 2026", weeks starting Monday. Values are calendar dates, "YYYY-MM-DD", with no time zone.

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const displayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

/** "2026-12-08" -> "8 Dec 2026". */
export function formatYmd(ymd: string): string {
  return displayFmt.format(new Date(`${ymd}T00:00:00Z`));
}

/** The day picker works in local Dates; a calendar date maps to local midnight and back, never through UTC. */
function toDate(ymd: string | null | undefined): Date | undefined {
  const m = ymd ? YMD.exec(ymd) : null;
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface DatePopoverProps {
  value: string | null;
  onSelect: (ymd: string | null) => void;
  /** Earliest / latest selectable date, "YYYY-MM-DD" */
  min?: string | null;
  max?: string | null;
  /** Show a "Clear" button under the calendar */
  clearable?: boolean;
  /** The trigger (rendered asChild) */
  children: ReactNode;
  align?: "start" | "center" | "end";
}

/** Calendar in a Popover around any trigger, e.g. the date in the day sheet's date strip. */
export function DatePopover({ value, onSelect, min, max, clearable = false, children, align = "start" }: DatePopoverProps) {
  const [open, setOpen] = useState(false);
  const selected = toDate(value);
  const before = toDate(min);
  const after = toDate(max);
  const disabled = [...(before ? [{ before }] : []), ...(after ? [{ after }] : [])];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-0">
        <Calendar
          mode="single"
          locale={enGB}
          weekStartsOn={1}
          selected={selected}
          defaultMonth={selected ?? before ?? after}
          disabled={disabled.length ? disabled : undefined}
          onSelect={(d) => {
            if (!d) return;
            onSelect(toYmd(d));
            setOpen(false);
          }}
          // 44 px day cells on phones, 32 px from md.
          className="[--cell-size:--spacing(11)] md:[--cell-size:--spacing(8)]"
          autoFocus
        />
        {clearable && value ? (
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 w-full md:min-h-8"
              onClick={() => {
                onSelect(null);
                setOpen(false);
              }}
            >
              <X aria-hidden />
              Clear date
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** Form-style date field: an outline button showing "8 Dec 2026" (or the placeholder) that opens the calendar. */
export function DateField({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = "Any date",
  className,
  clearable = true,
}: {
  id: string;
  value: string | null;
  onChange: (ymd: string | null) => void;
  min?: string | null;
  max?: string | null;
  placeholder?: string;
  className?: string;
  clearable?: boolean;
}) {
  return (
    <DatePopover value={value} onSelect={onChange} min={min} max={max} clearable={clearable}>
      <Button id={id} type="button" variant="outline" className={cn("justify-start font-normal", !value && "text-muted-foreground", className)}>
        <CalendarDays aria-hidden />
        {value ? formatYmd(value) : placeholder}
      </Button>
    </DatePopover>
  );
}
