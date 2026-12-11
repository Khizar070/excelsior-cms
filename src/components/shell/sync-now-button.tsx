"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { syncNowAction as syncNowActionServer } from "./actions";
import { withSession } from "@/lib/auth/with-session";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const syncNowAction = withSession(syncNowActionServer);

export function SyncNowButton({
  className,
  iconOnly = false,
  label = "Sync now",
}: {
  className?: string;
  iconOnly?: boolean;
  label?: string;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function run() {
    startTransition(async () => {
      const result = await syncNowAction();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      router.refresh();
    });
  }

  return (
    <Button
      variant="outline"
      size={iconOnly ? "icon" : "default"}
      className={cn("min-h-11", iconOnly ? "size-11" : "", className)}
      onClick={run}
      disabled={pending}
      aria-label={iconOnly ? label : undefined}
      aria-busy={pending}
    >
      <RefreshCw className={cn("size-4", pending && "animate-spin")} aria-hidden />
      {!iconOnly && (pending ? "Syncing…" : label)}
    </Button>
  );
}
