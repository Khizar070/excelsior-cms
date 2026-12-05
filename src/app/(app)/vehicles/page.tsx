import type { Metadata } from "next";
import { CarFront } from "lucide-react";
import { PagePlaceholder } from "@/components/page-placeholder";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Vehicles · Excelsior" };

export default async function Page() {
  await requireUser();
  return (
    <PagePlaceholder
      title="Vehicles"
      icon={CarFront}
      description="Add and manage vehicles and their plates. Built in task 06."
    />
  );
}
