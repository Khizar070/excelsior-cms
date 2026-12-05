import type { Metadata } from "next";
import { RefreshCw } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sync log · Excelsior" };

export default async function Page() {
  await requireUser();
  return (
    <PagePlaceholder
      title="Sync log"
      icon={RefreshCw}
      description="Every sync run with its window, counts, errors and warnings, plus the API call log. Built in task 07."
    />
  );
}
