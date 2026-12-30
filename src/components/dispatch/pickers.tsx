"use client";

import { Check, ChevronsUpDown, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { DriverOption, VehicleOption } from "@/modules/dispatch/fleet";
import { formatPhone } from "@/modules/dispatch/phone";

// Searchable pickers (shadcn Command in a Popover), docs/08-screens.md section 6.

function Picker<T extends { id: string }>({
  id,
  label,
  placeholder,
  searchPlaceholder,
  emptyText,
  items,
  value,
  onChange,
  keywords,
  renderItem,
  renderValue,
  itemName = (i) => i.id,
  disabled,
  clearLabel,
  contextLabel,
}: {
  id: string;
  /** Without a visible <Label>: names the control with its context, e.g. "Driver for 20:45 arrival DEMO-100008" */
  contextLabel?: string;
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  items: T[];
  value: string | null;
  onChange: (id: string | null) => void;
  keywords: (item: T) => string[];
  renderItem: (item: T) => React.ReactNode;
  renderValue: (item: T) => React.ReactNode;
  itemName?: (item: T) => string;
  disabled?: boolean;
  clearLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? items.find((i) => i.id === value) : undefined;
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label={contextLabel ? `${contextLabel}: ${selected ? itemName(selected) : "none chosen"}` : selected ? undefined : label}
            disabled={disabled}
            className="h-auto min-h-11 w-full min-w-0 flex-1 justify-between px-3 py-1.5 text-left font-normal lg:min-h-9"
          >
            <span className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
              {selected ? renderValue(selected) : placeholder}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(var(--radix-popover-trigger-width),calc(100vw-2rem))] min-w-64 p-0" align="start">
          <Command>
            <CommandInput placeholder={searchPlaceholder} className="text-base lg:text-sm" />
            <CommandList>
              <CommandEmpty>{emptyText}</CommandEmpty>
              <CommandGroup>
                {items.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.id}
                    keywords={keywords(item)}
                    onSelect={() => {
                      onChange(item.id);
                      setOpen(false);
                    }}
                    className="min-h-11 lg:min-h-9"
                  >
                    <Check className={cn("size-4", item.id === value ? "opacity-100" : "opacity-0")} aria-hidden />
                    {renderItem(item)}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected && clearLabel ? (
        <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 lg:size-9" aria-label={clearLabel} onClick={() => onChange(null)} disabled={disabled}>
          <X aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}

export function DriverPicker(props: {
  id: string;
  drivers: DriverOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
  clearable?: boolean;
  contextLabel?: string;
}) {
  return (
    <Picker
      {...props}
      items={props.drivers}
      label="Choose driver"
      placeholder="Choose driver"
      searchPlaceholder="Search name or phone"
      emptyText="No driver found."
      clearLabel={props.clearable ? "Clear driver" : undefined}
      keywords={(d) => [d.name, d.phoneE164, d.phoneE164.replace(/^\+44/, "0"), d.licenseNumber ?? ""]}
      renderValue={(d) => d.name}
      itemName={(d) => d.name}
      renderItem={(d) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{d.name}</span>
          <span className="font-mono text-xs text-muted-foreground">{formatPhone(d.phoneE164)}</span>
        </span>
      )}
    />
  );
}

export function vehicleLabel(v: Pick<VehicleOption, "make" | "model" | "registration">) {
  const name = [v.make, v.model].filter(Boolean).join(" ");
  return name ? `${v.registration} · ${name}` : v.registration;
}

export function VehiclePicker(props: {
  id: string;
  vehicles: VehicleOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
  /** Passengers this vehicle must carry, to flag vehicles with too few seats */
  pax?: number;
}) {
  return (
    <Picker
      {...props}
      items={props.vehicles}
      label="Choose vehicle"
      placeholder="Choose vehicle (optional)"
      searchPlaceholder="Search plate, make, model"
      emptyText="No vehicle found."
      clearLabel="Clear vehicle"
      keywords={(v) => [v.registration, v.registration.replace(/\s/g, ""), v.make ?? "", v.model ?? "", v.colour ?? "", v.description ?? ""]}
      renderValue={(v) => <span className="font-mono">{vehicleLabel(v)}</span>}
      itemName={(v) => vehicleLabel(v)}
      renderItem={(v) => (
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-2">
            <span className="font-mono font-medium">{v.registration}</span>
            {v.seats ? (
              <span className={cn("text-xs", props.pax && v.seats < props.pax ? "font-semibold text-destructive" : "text-muted-foreground")}>
                {v.seats} seats{props.pax && v.seats < props.pax ? " (too few)" : ""}
              </span>
            ) : null}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {[v.make, v.model, v.colour].filter(Boolean).join(" · ") || "No details"}
          </span>
        </span>
      )}
    />
  );
}
