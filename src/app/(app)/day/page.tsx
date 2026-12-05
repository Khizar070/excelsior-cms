import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Day sheet · Excelsior" };

export default async function Page() {
  await requireUser();
  return (
    <PagePlaceholder
      title="Day sheet"
      icon={CalendarDays}
      description="Plan and print a day: jobs by pickup time with inline driver assignment. Built in task 06."
    />
  );
}
