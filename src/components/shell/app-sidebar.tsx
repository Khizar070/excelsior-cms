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

// Desktop (>= lg): collapsible sidebar. Below lg the same content opens in a Sheet from the top bar.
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
          <BrandLogo className="h-16 group-data-[collapsible=icon]:hidden" />
          <BrandLogo
            compact
            className="hidden group-data-[collapsible=icon]:flex"
          />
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
                          className="min-h-11 data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground lg:min-h-9"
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
      <SidebarRail />
    </Sidebar>
  );
}
