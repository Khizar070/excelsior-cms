"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { isActive, NAV_ITEMS, type NavBadge } from "./nav";
import { WithPathname } from "./with-pathname";

// Bottom tab bar: Dashboard, Pending, Day sheet, Bookings. Phones only (< md); tablets use the icon
// rail. Booking detail keeps it up to lg, because its action bar sits on top of it there: the page
// marks itself with data-bottom-nav and the sidebar wrapper (a group) picks that up in CSS.

export function BottomTabs({
  badges,
}: {
  badges: Partial<Record<NavBadge, ReactNode>>;
}) {
  const tabs = NAV_ITEMS.filter((i) => i.tab);

  return (
    <nav
     
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden md:group-has-[[data-bottom-nav]]/sidebar-wrapper:block lg:hidden!"
    >
      <ul className="grid grid-cols-4">
        <WithPathname>
          {(pathname) =>
            tabs.map((tab) => {
              const active = isActive(pathname, tab.href);
              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground",
                      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                      active && "text-primary dark:text-link",
                    )}
                  >
                    <span className="relative">
                      <tab.icon className="size-5" aria-hidden />
                      {tab.badge && badges[tab.badge] ? (
                        <span className="absolute -top-2 left-3">
                          {badges[tab.badge]}
                        </span>
                      ) : null}
                    </span>
                    {tab.shortLabel ?? tab.label}
                    {active ? (
                      <span
                        className="absolute top-0 h-0.5 w-10 rounded-full bg-primary dark:bg-link"
                        aria-hidden
                      />
                    ) : null}
                  </Link>
                </li>
              );
            })
          }
        </WithPathname>
      </ul>
    </nav>
  );
}
