"use client";

import { usePathname, useRouter } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type SyncTab = "runs" | "calls";

/** Runs / API calls switch. The tab lives in the URL (?tab=calls) so it can be linked. */
export function SyncTabs({ value }: { value: SyncTab }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Tabs value={value} onValueChange={(v) => router.push(v === "calls" ? `${pathname}?tab=calls` : pathname)}>
      <TabsList className="h-11 w-full sm:w-auto">
        <TabsTrigger value="runs" className="min-h-9 flex-1 px-3 sm:flex-none">
          Sync runs
        </TabsTrigger>
        <TabsTrigger value="calls" className="min-h-9 flex-1 px-3 sm:flex-none">
          API calls
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
