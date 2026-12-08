"use client";

import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, MessageSquareWarning } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Pax } from "@/components/bookings/pax";
import { NoDriverBadge, StatusBadge } from "@/components/bookings/status-badge";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface BookingListItem {
  id: string;
  ref: string;
  status: "PCON" | "ACON" | "PAMM" | "AAMM" | "PCAN" | "ACAN";
  typeLabel: string;
  pickupLabel: string;
  from: string;
  to: string;
  /** Other journeys on the booking (a return transfer has one more) */
  extraJourneys: number;
  /** "7 pax" */
  pax: string;
  /** "4 adults, 2 children, 1 infant" */
  paxDetail: string;
  vehicleName: string | null;
  leadName: string | null;
  driverName: string | null;
  hasOpenQuery: boolean;
}

const href = (ref: string) => `/bookings/${encodeURIComponent(ref)}`;

function useHrefWith() {
  const pathname = usePathname();
  const sp = useSearchParams();
  return (changes: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    const s = p.toString();
    return `${pathname}${s ? `?${s}` : ""}`;
  };
}

// ───────────────────────── Table (lg and up) ─────────────────────────

const features = tableFeatures({});
const col = createColumnHelper<typeof features, BookingListItem>();

function Route({ item }: { item: BookingListItem }) {
  return (
    <span className="block min-w-0">
      <span className="line-clamp-2">
        {item.from} → {item.to}
      </span>
      {item.extraJourneys ? <span className="text-xs text-muted-foreground">+ return journey</span> : null}
    </span>
  );
}

const columns = col.columns([
  col.accessor("pickupLabel", {
    id: "pickup",
    header: "Pickup",
    cell: (i) => <span className="font-semibold whitespace-nowrap tabular-nums">{i.getValue()}</span>,
  }),
  col.accessor("status", { header: "Status", cell: (i) => <StatusBadge status={i.getValue()} /> }),
  col.accessor("typeLabel", { id: "type", header: "Type", cell: (i) => i.getValue() }),
  col.display({ id: "route", header: "Route", cell: (i) => <Route item={i.row.original} /> }),
  col.accessor("pax", { header: "Pax", cell: (i) => <Pax total={i.getValue()} detail={i.row.original.paxDetail} /> }),
  col.accessor("vehicleName", {
    id: "vehicle",
    header: "Vehicle",
    cell: (i) => <span className="line-clamp-2">{i.getValue() ?? "—"}</span>,
  }),
  col.accessor("leadName", { id: "passenger", header: "Passenger", cell: (i) => i.getValue() ?? "—" }),
  col.accessor("driverName", {
    id: "driver",
    header: "Driver",
    cell: (i) => (i.getValue() ? <span className="break-words">{i.getValue()}</span> : <NoDriverBadge />),
  }),
  col.accessor("ref", {
    header: "Ref",
    cell: (i) => (
      <span className="flex items-center gap-1.5">
        <Link
          href={href(i.getValue())}
          className="font-mono whitespace-nowrap text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={(e) => e.stopPropagation()}
        >
          {i.getValue()}
        </Link>
        {i.row.original.hasOpenQuery ? (
          <MessageSquareWarning className="size-4 text-status-query-foreground" aria-label="Open query" />
        ) : null}
      </span>
    ),
  }),
]);

/** Hidden below these widths so the table fits without horizontal scroll. */
const COLUMN_CLASS: Record<string, string> = {
  type: "hidden xl:table-cell",
  vehicle: "hidden 2xl:table-cell",
  passenger: "hidden lg:table-cell",
  pax: "hidden lg:table-cell",
};

function BookingsTable({ items, sort }: { items: BookingListItem[]; sort: "asc" | "desc" }) {
  const router = useRouter();
  const hrefWith = useHrefWith();
  const table = useTable({ features, columns, data: items, getRowId: (r) => r.id });
  const SortIcon = sort === "asc" ? ArrowUp : ArrowDown;

  return (
    <div className="hidden rounded-xl border lg:block">
      <Table className="table-fixed">
        <TableHeader>
          {table.getHeaderGroups().map((g) => (
            <TableRow key={g.id}>
              {g.headers.map((h) => (
                <TableHead
                  key={h.id}
                  className={cn(
                    COLUMN_CLASS[h.column.id],
                    h.column.id === "route" && "w-[30%]",
                    h.column.id === "pickup" && "w-36",
                    h.column.id === "ref" && "w-40",
                    h.column.id === "type" && "w-28",
                    h.column.id === "driver" && "w-32",
                    h.column.id === "status" && "w-32",
                    h.column.id === "pax" && "w-20",
                    h.column.id === "passenger" && "w-40",
                  )}
                  aria-sort={h.column.id === "pickup" ? (sort === "asc" ? "ascending" : "descending") : undefined}
                >
                  {h.column.id === "pickup" ? (
                    <Link
                      href={hrefWith({ sort: sort === "asc" ? "desc" : null, page: null })}
                      scroll={false}
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      Pickup
                      <SortIcon className="size-3.5" aria-hidden />
                      <span className="sr-only">{sort === "asc" ? ", soonest first" : ", latest first"}</span>
                    </Link>
                  ) : (
                    <table.FlexRender header={h} />
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow
              key={row.id}
              className="cursor-pointer"
              onClick={() => router.push(href(row.original.ref))}
            >
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id} className={cn("align-top whitespace-normal", COLUMN_CLASS[cell.column.id])}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ───────────────────────── Cards (below lg; two columns on tablets) ─────────────────────────

function BookingCards({ items }: { items: BookingListItem[] }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2 lg:hidden" aria-label="Bookings">
      {items.map((b) => (
        <li key={b.id}>
          <Link
            href={href(b.ref)}
            className="flex h-full flex-col gap-1.5 rounded-xl border bg-card p-3.5 text-card-foreground transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <div className="flex items-center justify-between gap-2">
              <StatusBadge status={b.status} />
              <span className="font-mono text-xs text-muted-foreground">{b.ref}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-bold tabular-nums">{b.pickupLabel}</span>
              <span className="text-sm text-muted-foreground">{b.typeLabel}</span>
            </div>
            <p className="text-sm">
              {b.from} → {b.to}
              {b.extraJourneys ? <span className="text-muted-foreground"> (+ return)</span> : null}
            </p>
            <p className="text-sm text-muted-foreground">
              {b.leadName ? `${b.leadName} · ` : null}
              <Pax total={b.pax} detail={b.paxDetail} />
              {b.vehicleName ? ` · ${b.vehicleName}` : null}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {b.driverName ? <span className="text-sm">Driver: {b.driverName}</span> : <NoDriverBadge />}
              {b.hasOpenQuery ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-status-query-foreground">
                  <MessageSquareWarning className="size-3.5" aria-hidden />
                  Open query
                </span>
              ) : null}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ───────────────────────── Results ─────────────────────────

function pagesAround(page: number, count: number): number[] {
  const set = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  return [...set].sort((a, b) => a - b);
}

export function BookingsResults({
  items,
  total,
  page,
  pageCount,
  sort,
  filtered,
}: {
  items: BookingListItem[];
  total: number;
  page: number;
  pageCount: number;
  sort: "asc" | "desc";
  filtered: boolean;
}) {
  const hrefWith = useHrefWith();
  const pageHref = (p: number) => hrefWith({ page: p > 1 ? String(p) : null });

  if (!items.length) {
    return (
      <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground" role="status">
        {filtered
          ? page > 1 && total
            ? "No bookings on this page. Go back to the first page."
            : "No bookings match these filters. Clear a filter or search for something else."
          : "No bookings yet. Bookings appear here after the first sync."}
      </div>
    );
  }

  const first = (page - 1) * 50 + 1;
  const last = first + items.length - 1;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground" role="status">
        {total === 1 ? "1 booking" : `${first}–${last} of ${total} bookings`}
      </p>
      <BookingCards items={items} />
      <BookingsTable items={items} sort={sort} />
      {pageCount > 1 ? (
        <Pagination>
          <PaginationContent className="flex-wrap">
            <PaginationItem>
              <PaginationPrevious
                href={pageHref(Math.max(1, page - 1))}
                aria-disabled={page === 1}
                className={cn("min-h-11 md:min-h-9", page === 1 && "pointer-events-none opacity-50")}
              />
            </PaginationItem>
            {pagesAround(page, pageCount).map((p, idx, arr) => (
              <PaginationItem key={p}>
                {idx > 0 && p - arr[idx - 1]! > 1 ? <span className="px-1 text-muted-foreground">…</span> : null}
                <PaginationLink href={pageHref(p)} isActive={p === page} className="min-h-11 min-w-11 md:min-h-9 md:min-w-9">
                  {p}
                </PaginationLink>
              </PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext
                href={pageHref(Math.min(pageCount, page + 1))}
                aria-disabled={page === pageCount}
                className={cn("min-h-11 md:min-h-9", page === pageCount && "pointer-events-none opacity-50")}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
}
