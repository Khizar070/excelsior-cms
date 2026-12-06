"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { BookingFilters } from "@/modules/bookings/search";
import { activeFilterCount, filtersToSearch, STATUS_OPTIONS, TYPE_OPTIONS } from "./params";

const ANY = "any";

type Gateway = { code: string; name: string };

export function BookingsFilters({ filters, gateways }: { filters: BookingFilters; gateways: Gateway[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(filters.q);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState(filters);

  // Keep the search box in step when the URL changes (back/forward, Clear).
  const [seen, setSeen] = useState(filters);
  if (seen !== filters) {
    setSeen(filters);
    setQ(filters.q);
    setDraft(filters);
  }

  function go(next: Partial<BookingFilters>) {
    const merged = { ...filters, ...next, page: 1 };
    startTransition(() => router.push(`${pathname}${filtersToSearch(merged)}`, { scroll: false }));
  }

  const count = activeFilterCount(filters);
  const clear = () => go({ q: "", from: null, to: null, status: null, type: null, gateway: null, driver: null, openQuery: false });

  return (
    <div className="flex flex-col gap-3" aria-busy={pending}>
      <div className="flex gap-2">
        <form
          role="search"
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            go({ q: q.trim() });
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Label htmlFor="booking-search" className="sr-only">
            Search bookings
          </Label>
          <Input
            id="booking-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ref, booking reference, order, passenger or flight"
            className="h-11 pl-9 lg:h-9"
            maxLength={100}
            enterKeyHint="search"
          />
        </form>
        <Button type="button" variant="outline" className="hidden h-9 lg:inline-flex" onClick={() => go({ q: q.trim() })}>
          Search
        </Button>

        {/* Mobile: filters in a Sheet */}
        <Sheet open={sheetOpen} onOpenChange={(o) => (setSheetOpen(o), o && setDraft(filters))}>
          <SheetTrigger asChild>
            <Button variant="outline" className="min-h-11 lg:hidden" aria-label={`Filters${count ? `, ${count} active` : ""}`}>
              <SlidersHorizontal aria-hidden />
              Filters
              {count ? (
                <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">{count}</span>
              ) : null}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-xl">
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>Narrow the list by pickup date, status and more.</SheetDescription>
            </SheetHeader>
            <div className="grid gap-4 px-4">
              <FilterFields value={draft} onChange={(p) => setDraft({ ...draft, ...p })} gateways={gateways} idPrefix="m" />
            </div>
            <SheetFooter className="pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button
                className="min-h-11"
                onClick={() => {
                  setSheetOpen(false);
                  go({ ...draft, q: q.trim() });
                }}
              >
                Show results
              </Button>
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => setDraft({ ...draft, from: null, to: null, status: null, type: null, gateway: null, driver: null, openQuery: false })}
              >
                Reset filters
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop: toolbar, applied on change */}
      <div className="hidden flex-wrap items-end gap-3 lg:flex" role="group" aria-label="Filters">
        <FilterFields value={filters} onChange={go} gateways={gateways} idPrefix="d" inline />
        {count || filters.q ? (
          <Button variant="ghost" onClick={clear} className="h-9">
            <X aria-hidden />
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function FilterFields({
  value,
  onChange,
  gateways,
  idPrefix,
  inline = false,
}: {
  value: BookingFilters;
  onChange: (p: Partial<BookingFilters>) => void;
  gateways: Gateway[];
  idPrefix: string;
  inline?: boolean;
}) {
  const id = (s: string) => `${idPrefix}-${s}`;
  const field = cn("flex flex-col gap-1.5", inline && "w-auto");
  const control = inline ? "h-9 data-[size=default]:h-9" : "h-11 data-[size=default]:h-11";
  return (
    <>
      <div className={cn("grid grid-cols-2 gap-3", inline && "flex items-end")}>
        <div className={field}>
          <Label htmlFor={id("from")}>Pickup from</Label>
          <Input
            id={id("from")}
            type="date"
            className={cn(control, inline && "w-40")}
            value={value.from ?? ""}
            max={value.to ?? undefined}
            onChange={(e) => onChange({ from: e.target.value || null })}
          />
        </div>
        <div className={field}>
          <Label htmlFor={id("to")}>Pickup to</Label>
          <Input
            id={id("to")}
            type="date"
            className={cn(control, inline && "w-40")}
            value={value.to ?? ""}
            min={value.from ?? undefined}
            onChange={(e) => onChange({ to: e.target.value || null })}
          />
        </div>
      </div>
      <Choice
        id={id("status")}
        label="Status"
        value={value.status}
        options={STATUS_OPTIONS}
        onChange={(v) => onChange({ status: v as BookingFilters["status"] })}
        className={control}
        inline={inline}
      />
      <Choice
        id={id("type")}
        label="Type"
        value={value.type}
        options={TYPE_OPTIONS}
        onChange={(v) => onChange({ type: v as BookingFilters["type"] })}
        className={control}
        inline={inline}
      />
      <Choice
        id={id("gw")}
        label="Gateway"
        value={value.gateway}
        options={gateways.map((g) => ({ value: g.code, label: `${g.name} (${g.code})` }))}
        onChange={(v) => onChange({ gateway: v })}
        className={control}
        inline={inline}
      />
      <Choice
        id={id("driver")}
        label="Driver"
        value={value.driver}
        options={[
          { value: "yes", label: "Assigned" },
          { value: "no", label: "Not assigned" },
        ]}
        onChange={(v) => onChange({ driver: v as BookingFilters["driver"] })}
        className={control}
        inline={inline}
      />
      <Label
        htmlFor={id("query")}
        className={cn("flex items-center gap-2 font-normal", inline ? "h-9" : "min-h-11")}
      >
        <Checkbox
          id={id("query")}
          checked={value.openQuery}
          onCheckedChange={(c) => onChange({ openQuery: c === true })}
        />
        Open query only
      </Label>
    </>
  );
}

function Choice({
  id,
  label,
  value,
  options,
  onChange,
  className,
  inline,
}: {
  id: string;
  label: string;
  value: string | null;
  options: readonly { value: string; label: string }[];
  onChange: (v: string | null) => void;
  className: string;
  inline: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? ANY} onValueChange={(v) => onChange(v === ANY ? null : v)}>
        <SelectTrigger id={id} className={cn("w-full", className, inline && "w-44")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>Any</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
