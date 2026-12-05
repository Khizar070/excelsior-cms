import type { Metadata } from "next";
import { UsersRound } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Drivers · Excelsior" };

export default async function Page() {
  await requireUser();
  return (
    <PagePlaceholder
      title="Drivers"
      icon={UsersRound}
      description="Add and manage drivers and their contact methods. Built in task 06."
    />
  );
}
