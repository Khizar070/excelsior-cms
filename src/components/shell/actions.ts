"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { signOut } from "@/auth";
import { runSync } from "@/connectors/holidaytaxis/sync";
import { requireUser } from "@/lib/auth/session";
import { checkAlerts } from "@/modules/alerts/alerts";

export interface SyncNowResult {
  ok: boolean;
  message: string;
}

/** "Sync now" in the top bar. Runs the same last-action sync as the hourly job. */
export async function syncNowAction(): Promise<SyncNowResult> {
  await requireUser();
  try {
    const outcome = await runSync();
    revalidatePath("/", "layout");
    after(() => checkAlerts());
    switch (outcome.status) {
      case "locked":
        return { ok: false, message: "A sync is already running. Try again in a minute." };
      case "success":
        return { ok: true, message: `Sync finished: ${outcome.bookingsChanged} booking(s) changed.` };
      case "partial":
        return { ok: false, message: `Sync finished with ${outcome.errors.length} error(s). See the Sync log.` };
      default:
        return { ok: false, message: "Sync failed. See the Sync log for details." };
    }
  } catch {
    return { ok: false, message: "Sync could not start. Check the server configuration." };
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
