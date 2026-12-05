import type { Metadata } from "next";
import { Clock3 } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Pending · Excelsior" };

export default async function Page() {
  await requireUser();
  return (
    <PagePlaceholder
      title="Pending"
      icon={Clock3}
      description="New, amended and cancelled bookings waiting for you to accept them appear here after each sync. Built in task 04."
    />
  );
}
