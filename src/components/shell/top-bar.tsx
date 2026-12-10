"use client";

import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { pageTitle } from "./nav";
import { SyncNowButton } from "./sync-now-button";
import { WithPathname } from "./with-pathname";

function Title() {
  return <WithPathname>{(p) => (p ? pageTitle(p) : "")}</WithPathname>;
}

// Top bar (docs/07-design-system.md, App shell).
// Both: an amber "Demo data" chip while DEMO- bookings exist (after the title on phones, before the sync chip on desktop).
// Phones (< md): menu button (opens the Sheet), page title, sync status dot (opens a sync sheet), theme toggle.
//   No pending badge here: the bottom tab bar already shows it.
// Tablets and desktop (>= md): breadcrumb, sync status chip, Sync now, theme toggle, account menu; the
//   sidebar toggle from lg (tablets keep the icon rail).

export function TopBar({
  demoChip,
  syncChip,
  syncDot,
  account,
}: {
  demoChip: ReactNode;
  syncChip: ReactNode;
  syncDot: ReactNode;
  account: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-sidebar-border bg-sidebar text-sidebar-foreground md:border-border md:bg-background md:text-foreground">
      <div className="flex h-14 items-center gap-1 px-2 md:gap-3 md:px-4 lg:px-6">
        <SidebarTrigger className="size-11 shrink-0 md:hidden lg:inline-flex" aria-label="Open menu" />

        {/* Phones */}
        <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
          <span className="truncate text-lg font-semibold">
            <Title />
          </span>
          {demoChip}
        </div>
        <div className="flex items-center md:hidden">
          {syncDot}
          <ThemeToggle />
        </div>

        {/* Desktop */}
        <Separator orientation="vertical" className="hidden h-5 lg:block" />
        <Breadcrumb className="hidden min-w-0 flex-1 md:block">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage className="truncate font-medium">
                <Title />
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="hidden items-center gap-2 md:flex">
          {demoChip}
          {syncChip}
          <SyncNowButton />
          <ThemeToggle />
          {account}
        </div>
      </div>
    </header>
  );
}
