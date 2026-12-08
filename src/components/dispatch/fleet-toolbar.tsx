"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ActiveFilter } from "@/modules/dispatch/fleet";

/** Search box and active/inactive filter, kept in the URL (?q=&show=; the default is left out). */
export function FleetToolbar({
  q,
  show,
  searchLabel,
  action,
  noun,
  defaultShow = "active",
}: {
  q: string;
  show: ActiveFilter;
  searchLabel: string;
  action: React.ReactNode;
  /** "drivers" / "vehicles", for "All drivers" */
  noun: string;
  defaultShow?: ActiveFilter;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(q);
  const [, startTransition] = useTransition();
  const first = useRef(true);

  const go = (next: { q?: string; show?: ActiveFilter }) => {
    const params = new URLSearchParams();
    const nq = (next.q ?? text).trim();
    const ns = next.show ?? show;
    if (nq) params.set("q", nq);
    if (ns !== defaultShow) params.set("show", ns);
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => go({ q: text }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="relative min-w-0 flex-1">
        <Label htmlFor="fleet-q" className="sr-only">
          {searchLabel}
        </Label>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          id="fleet-q"
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={searchLabel}
          className="min-h-11 pl-9 text-base lg:min-h-9 lg:text-sm"
        />
      </div>
      <div className="flex gap-2">
        <Select value={show} onValueChange={(v) => go({ show: v as ActiveFilter })}>
          <SelectTrigger className="min-h-11 flex-1 sm:w-40 sm:flex-none lg:min-h-9" aria-label="Show">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All {noun}</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
        {action}
      </div>
    </div>
  );
}
