import { db } from "@/lib/db";

/** Known keys in the `settings` table. */
export const SettingKey = {
  lastSuccessfulSyncAt: "last_successful_sync_at",
  syncLock: "sync_lock",
  retentionLock: "retention_lock",
  /** Alert recipient chosen in Settings; overrides ALERT_EMAIL_TO. */
  alertEmailTo: "alert_email_to",
  /** JSON: when each alert was last sent and for what (see modules/alerts). */
  alertState: "alert_state",
} as const;

export async function getSetting(key: string): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function getDateSetting(key: string): Promise<Date | null> {
  const value = await getSetting(key);
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
