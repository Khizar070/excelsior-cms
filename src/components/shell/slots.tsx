import { requireUser } from "@/lib/auth/session";
import { getSyncHealth } from "@/modules/audit/sync-runs";
import { countPending } from "@/modules/bookings/queries";
import { AccountMenu, AccountPanel } from "./account-menu";
import { SyncStatusChip, SyncStatusDot, type SyncStatusProps } from "./sync-status";

// Server parts of the shell that read the session or the database. Each sits behind a
// <Suspense> boundary in the layout (Cache Components), so the static shell renders instantly.

export async function PendingCountBadge() {
  await requireUser();
  const count = await countPending();
  if (count === 0) return null;
  return (
    <span
      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-status-new px-1.5 text-xs font-semibold text-status-new-foreground tabular-nums"
      aria-label={`${count} pending`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export async function SyncFailedDot() {
  await requireUser();
  const health = await getSyncHealth();
  if (health.lastStatus !== "failed") return null;
  return <span className="block size-2.5 rounded-full bg-destructive" role="img" aria-label="Last sync failed" />;
}

async function syncProps(): Promise<SyncStatusProps> {
  await requireUser();
  const h = await getSyncHealth();
  return { lastSuccessAt: h.lastSuccessAt?.toISOString() ?? null, lastStatus: h.lastStatus };
}

export async function SyncChipSlot() {
  return <SyncStatusChip {...await syncProps()} />;
}

export async function SyncDotSlot() {
  return <SyncStatusDot {...await syncProps()} />;
}

export async function AccountMenuSlot() {
  const user = await requireUser();
  return <AccountMenu user={{ name: user.name, email: user.email }} />;
}

export async function AccountPanelSlot() {
  const user = await requireUser();
  return <AccountPanel user={{ name: user.name, email: user.email }} />;
}
