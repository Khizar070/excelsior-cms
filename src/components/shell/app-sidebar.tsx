"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { isActive, NAV_ITEMS, type NavBadge } from "./nav";
import { WithPathname } from "./with-pathname";

// Desktop (>= lg): collapsible sidebar. Tablets (md to lg): always the icon rail (sidebar-icon variant).
// Phones (< md): the same content opens in a Sheet from the top bar.
// Active item uses the sidebar-primary token (purple pill in light, white pill in dark).

export function AppSidebar({
  badges,
  mobileFooter,
}: {
  badges: Partial<Record<NavBadge, ReactNode>>;
  mobileFooter: ReactNode;
}) {
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="p-3">
        <Link
          href="/"
          className="rounded-lg focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
          onClick={() => isMobile && setOpenMobile(false)}
          aria-label="Excelsior Cars London, dashboard"
        >
          <span className="flex flex-col items-center gap-1.5 sidebar-icon:hidden">
            <BrandLogo className="h-20 w-full" />
            <span className="text-xs font-medium tracking-wide text-sidebar-foreground/70">Booking portal</span>
          </span>
          <BrandLogo compact className="hidden sidebar-icon:flex" />
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <WithPathname>
                {(pathname) =>
                  NAV_ITEMS.map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={item.label}
                          className="min-h-11 data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground md:max-lg:size-11! md:max-lg:justify-center lg:min-h-9"
                        >
                          <Link
                            href={item.href}
                            onClick={() => isMobile && setOpenMobile(false)}
                            aria-current={active ? "page" : undefined}
                          >
                            <item.icon aria-hidden />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                        {/* Icon rail: the count sits on the icon instead (the badge on the right is hidden there). */}
                        {item.badge && badges[item.badge] ? (
                          <span className="pointer-events-none absolute -top-1 left-5 hidden scale-90 sidebar-icon:block md:max-lg:left-6">
                            {badges[item.badge]}
                          </span>
                        ) : null}
                        {item.badge && badges[item.badge] ? (
                          <SidebarMenuBadge className="top-1/2! -translate-y-1/2 peer-data-active/menu-button:text-sidebar-primary-foreground">
                            {badges[item.badge]}
                          </SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    );
                  })
                }
              </WithPathname>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {isMobile ? (
        <SidebarFooter className="border-t border-sidebar-border p-3">
          {mobileFooter}
        </SidebarFooter>
      ) : null}
      {/* No rail on tablets: the icon form is fixed there. */}
      <SidebarRail className="max-lg:hidden" />
    </Sidebar>
  );
}
