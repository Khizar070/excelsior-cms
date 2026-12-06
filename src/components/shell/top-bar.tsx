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
// Mobile (< lg): menu button (opens the Sheet), page title, pending badge, sync status dot, theme toggle.
// Desktop (>= lg): sidebar toggle, breadcrumb, sync status chip, Sync now, theme toggle, account menu.

export function TopBar({
  pendingBadge,
  syncChip,
  syncDot,
  account,
}: {
  pendingBadge: ReactNode;
  syncChip: ReactNode;
  syncDot: ReactNode;
  account: ReactNode;
}) {
  return (
    <header data-print="hide" className="sticky top-0 z-20 border-b border-sidebar-border bg-sidebar text-sidebar-foreground lg:bg-background lg:text-foreground lg:border-border">
      <div className="flex h-14 items-center gap-1 px-2 md:px-4 lg:gap-3 lg:px-6">
        <SidebarTrigger className="size-11 shrink-0" aria-label="Open menu" />

        {/* Mobile */}
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:hidden">
          <span className="truncate text-lg font-semibold">
            <Title />
          </span>
          {pendingBadge}
        </div>
        <div className="flex items-center lg:hidden">
          {syncDot}
          <ThemeToggle />
        </div>

        {/* Desktop */}
        <Separator orientation="vertical" className="hidden h-5 lg:block" />
        <Breadcrumb className="hidden min-w-0 flex-1 lg:block">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage className="truncate font-medium">
                <Title />
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="hidden items-center gap-2 lg:flex">
          {syncChip}
          <SyncNowButton />
          <ThemeToggle />
          {account}
        </div>
      </div>
    </header>
  );
}
