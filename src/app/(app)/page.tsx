import type { Metadata } from "next";
import { LayoutDashboard } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Dashboard · Excelsior" };

export default async function Page() {
  await requireUser();
  return (
    <PagePlaceholder
      title="Dashboard"
      icon={LayoutDashboard}
      description="What needs attention right now: bookings waiting for acceptance, today's and tomorrow's jobs, open queries and sync health. Built in task 04."
    />
  );
}
