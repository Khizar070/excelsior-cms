import { Suspense } from "react";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { BottomTabs } from "@/components/shell/bottom-tabs";
import {
  AccountMenuSlot,
  AccountPanelSlot,
  DemoDataChip,
  PendingCountBadge,
  SyncChipSlot,
  SyncDotSlot,
  SyncFailedDot,
} from "@/components/shell/slots";
import { SyncNowButton } from "@/components/shell/sync-now-button";
import { TopBar } from "@/components/shell/top-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";

// App shell for every signed-in page (docs/07-design-system.md). The frame is static; the parts
// that read the session or database stream in behind Suspense boundaries.

export default function AppLayout({ children }: LayoutProps<"/">) {
  const pending = (
    <Suspense fallback={null}>
      <PendingCountBadge />
    </Suspense>
  );
  const syncFailed = (
    <Suspense fallback={null}>
      <SyncFailedDot />
    </Suspense>
  );

  return (
    <SidebarProvider>
      {/* Moved off-screen rather than sr-only + padding, so it cannot show as an empty box. */}
      <a
        href="#main"
        className="fixed top-2 left-2 z-50 -translate-y-[200%] rounded-md bg-background px-4 py-2 font-medium text-foreground shadow-md ring-2 ring-ring transition-transform focus:translate-y-0 focus-visible:outline-none"
      >
        Skip to content
      </a>
      <AppSidebar
        badges={{ pending, syncFailed }}
        mobileFooter={
          <div className="flex flex-col gap-2">
            <Suspense fallback={<Skeleton className="h-20 w-full" />}>
              <AccountPanelSlot />
            </Suspense>
            <SyncNowButton className="w-full" />
          </div>
        }
      />
      <SidebarInset className="min-w-0">
        <TopBar
          demoChip={
            <Suspense fallback={null}>
              <DemoDataChip />
            </Suspense>
          }
          syncChip={
            <Suspense fallback={<Skeleton className="h-8 w-36 rounded-full" />}>
              <SyncChipSlot />
            </Suspense>
          }
          syncDot={
            <Suspense fallback={<Skeleton className="m-4 size-3 rounded-full" />}>
              <SyncDotSlot />
            </Suspense>
          }
          account={
            <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
              <AccountMenuSlot />
            </Suspense>
          }
        />
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-24 md:p-6 md:has-[[data-bottom-nav]]:pb-24 lg:has-[[data-bottom-nav]]:pb-6 xl:p-8">
          {children}
        </main>
      </SidebarInset>
      <BottomTabs badges={{ pending }} />
    </SidebarProvider>
  );
}
