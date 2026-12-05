import type { Metadata } from "next";
import { ListChecks } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Bookings · Excelsior" };

export default async function Page() {
  await requireUser();
  return (
    <PagePlaceholder
      title="Bookings"
      icon={ListChecks}
      description="Search and filter every booking by ref, passenger, flight, date and status. Built in task 05."
    />
  );
}
