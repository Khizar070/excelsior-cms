"use client";

import { Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DatePicker({ date, unassigned }: { date: string; unassigned: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor="day-date" className="sr-only">
        Date
      </Label>
      <Input
        id="day-date"
        type="date"
        value={date}
        onChange={(e) => {
          const v = e.target.value;
          if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
          startTransition(() => router.push(`/day?date=${v}${unassigned ? "&unassigned=1" : ""}`));
        }}
        className="min-h-11 w-full sm:w-44 lg:min-h-9"
      />
    </div>
  );
}

export function PrintButton() {
  return (
    <Button type="button" variant="outline" className="min-h-11 lg:min-h-9" onClick={() => window.print()}>
      <Printer aria-hidden />
      Print
    </Button>
  );
}
