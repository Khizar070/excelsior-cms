import { db } from "@/lib/db";

// Audit log of outbound partner API calls. Never store API keys, bodies or personal data:
// method, path (contains booking refs and dates only), status, duration and error category.

export interface ApiCallRecord {
  method: string;
  path: string;
  httpStatus: number | null;
  durationMs: number;
  errorCategory: string | null;
}

export async function logApiCall(record: ApiCallRecord): Promise<void> {
  try {
    await db.apiCall.create({
      data: {
        method: record.method.slice(0, 10),
        path: record.path.slice(0, 255),
        httpStatus: record.httpStatus,
        durationMs: Math.round(record.durationMs),
        errorCategory: record.errorCategory?.slice(0, 50) ?? null,
      },
    });
  } catch (err) {
    // Logging must never break a sync. Report without any request details.
    console.error("api_calls insert failed:", err instanceof Error ? err.name : "unknown error");
  }
}
