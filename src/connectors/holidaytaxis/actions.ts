// Write calls to HolidayTaxis (docs/02-holidaytaxis-api.md 2.7 and 2.10).
// Acknowledgement is always triggered by a manual admin action, never automatically.
// One booking per request (PUT), as 2.11 recommends: batch updates cannot report failures reliably.
// Writes are never retried automatically (see client.ts).

import { htx, type HtxClient, type HtxPaths } from "./client";
import type { DriverEventBody } from "./driver-events";

export const PENDING_STATUSES = ["PCON", "PAMM", "PCAN"] as const;
export type PendingStatus = (typeof PENDING_STATUSES)[number];
export type AckTarget = "ACON" | "AAMM" | "ACAN";

/** The only transitions HolidayTaxis accepts (2.7). Anything else returns `invalidstatus`. */
export const ACK_TARGET: Record<PendingStatus, AckTarget> = { PCON: "ACON", PAMM: "AAMM", PCAN: "ACAN" };

export function isPendingStatus(s: string): s is PendingStatus {
  return (PENDING_STATUSES as readonly string[]).includes(s);
}

export interface HtxWriteResult {
  ok: boolean;
  /** HTTP status, or null when the request never got a response */
  httpStatus: number | null;
  /** First key of `errors` (invalidstatus, notfound, ...) or network / http_NNN / server_error */
  category: string | null;
  /** HolidayTaxis `errors` object. Messages describe the request, not passengers. */
  errors: Record<string, string> | null;
  warnings: string[];
}

function readBody(body: unknown): Pick<HtxWriteResult, "errors" | "warnings"> {
  const b = (body ?? {}) as { errors?: unknown; warnings?: unknown };
  const errors =
    b.errors && typeof b.errors === "object" && !Array.isArray(b.errors)
      ? Object.fromEntries(Object.entries(b.errors as Record<string, unknown>).map(([k, v]) => [k, String(v)]))
      : null;
  const warnings = Array.isArray(b.warnings) ? b.warnings.map((w) => (typeof w === "string" ? w : JSON.stringify(w))) : [];
  return { errors, warnings };
}

function toResult(response: Response, body: unknown): HtxWriteResult {
  const { errors, warnings } = readBody(body);
  const ok = response.ok;
  let category: string | null = null;
  if (!ok) {
    category =
      (errors && Object.keys(errors)[0]) ??
      (response.status === 429 ? "rate_limited" : response.status >= 500 ? "server_error" : `http_${response.status}`);
  }
  return { ok, httpStatus: response.status, category, errors: ok ? null : errors, warnings };
}

const NETWORK_FAILURE: HtxWriteResult = { ok: false, httpStatus: null, category: "network", errors: null, warnings: [] };

type UpdateBody = NonNullable<HtxPaths["/bookings/{bookingRef}"]["put"]["requestBody"]>["content"]["application/json"];

export interface HtxUpdateResult extends HtxWriteResult {
  /** The response body on success (HolidayTaxis returns the full booking) */
  data: unknown;
}

/** PUT /bookings/{ref}: status, pickup details or a query. One booking per request; never retried. */
export async function sendUpdate(ref: string, body: UpdateBody, client: HtxClient = htx()): Promise<HtxUpdateResult> {
  try {
    const { data, error, response } = await client.PUT("/bookings/{bookingRef}", {
      params: { path: { bookingRef: ref } },
      body,
    });
    return { ...toResult(response, data ?? error), data: response.ok ? data : null };
  } catch {
    return { ...NETWORK_FAILURE, data: null };
  }
}

/** PUT /bookings/{ref} with only `status` (PCON->ACON, PAMM->AAMM, PCAN->ACAN). */
export async function sendStatus(ref: string, status: AckTarget, client: HtxClient = htx()): Promise<HtxWriteResult> {
  const r = await sendUpdate(ref, { status }, client);
  return { ok: r.ok, httpStatus: r.httpStatus, category: r.category, errors: r.errors, warnings: r.warnings };
}

/** GET /bookings/notes/{ref}. 204 or an empty body means no notes. */
export async function fetchNotes(ref: string, client: HtxClient = htx()): Promise<HtxWriteResult & { data: unknown }> {
  try {
    const { data, error, response } = await client.GET("/bookings/notes/{bookingRef}", {
      params: { path: { bookingRef: ref } },
    });
    return { ...toResult(response, data ?? error), data: response.ok ? (data ?? null) : null };
  } catch {
    return { ...NETWORK_FAILURE, data: null };
  }
}

/** DELETE /bookings/{ref}/vehicles: removes every driver and vehicle allocation of the booking. */
export async function deallocateAll(ref: string, client: HtxClient = htx()): Promise<HtxWriteResult> {
  try {
    const { data, error, response } = await client.DELETE("/bookings/{bookingRef}/vehicles", {
      params: { path: { bookingRef: ref } },
    });
    return toResult(response, data ?? error);
  } catch {
    return NETWORK_FAILURE;
  }
}

/** PUT /bookings/{ref}/vehicles/{id}: driver and vehicle for one identifier. Replaces what was stored there. Never retried. */
export async function putDriverEvent(
  ref: string,
  vehicleIdentifier: string,
  body: DriverEventBody,
  client: HtxClient = htx(),
): Promise<HtxWriteResult> {
  try {
    const { data, error, response } = await client.PUT("/bookings/{bookingRef}/vehicles/{vehicleIdentifier}", {
      params: { path: { bookingRef: ref, vehicleIdentifier } },
      body,
    });
    return toResult(response, data ?? error);
  } catch {
    return NETWORK_FAILURE;
  }
}

/** DELETE /bookings/{ref}/vehicles/{id}: de-allocate one driver and vehicle. Never retried. */
export async function deleteDriverEvent(ref: string, vehicleIdentifier: string, client: HtxClient = htx()): Promise<HtxWriteResult> {
  try {
    const { data, error, response } = await client.DELETE("/bookings/{bookingRef}/vehicles/{vehicleIdentifier}", {
      params: { path: { bookingRef: ref, vehicleIdentifier } },
    });
    return toResult(response, data ?? error);
  } catch {
    return NETWORK_FAILURE;
  }
}

/** A short explanation for staff. Never shows raw API output (docs/07-design-system.md, States). */
export function describeFailure(r: HtxWriteResult, action: string): string {
  switch (r.category) {
    case "invalidstatus":
      return `HolidayTaxis refused to ${action}: the booking is no longer in that state. Run Sync now and check it again.`;
    case "notfound":
      return `HolidayTaxis does not recognise this booking ref, so it could not ${action}.`;
    case "unauthorised":
      return "HolidayTaxis rejected our credentials (API key or server IP). Check the integration settings.";
    case "network":
      return `Could not reach HolidayTaxis, so it could not ${action}. Try again.`;
    case "rate_limited":
      return "HolidayTaxis is limiting requests right now. Wait a minute and try again.";
    case "server_error":
      return `HolidayTaxis had a server error (HTTP ${r.httpStatus}). Try again in a few minutes.`;
    default: {
      const detail = r.errors ? Object.values(r.errors).filter(Boolean)[0] : undefined;
      return `HolidayTaxis rejected the request to ${action} (HTTP ${r.httpStatus ?? "no response"})${detail ? `: ${detail}` : "."}`;
    }
  }
}
