import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";

// PII scrubbing for Sentry (06-security.md): events carry refs and technical detail only.
// Used as beforeSend / beforeBreadcrumb on server and client, together with sendDefaultPii: false.

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// +44 7700 900123, 07700 900123, 0033 1 23 45 67 89. Refs (DEMO-100004, HTX-12345678) do not match.
const PHONE = /(?:\+|\b0)\d[\d\s().-]{8,}\d/g;

/** Replace email addresses and phone numbers in free text. */
export function redactText(text: string): string {
  return text.replace(EMAIL, "[email]").replace(PHONE, "[phone]");
}

/** Drop the query string and fragment (search terms such as passenger names end up there). */
export function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  delete event.extra;
  if (event.request) {
    const ua = event.request.headers?.["user-agent"] ?? event.request.headers?.["User-Agent"];
    event.request = {
      method: event.request.method,
      url: event.request.url ? stripQuery(event.request.url) : undefined,
      headers: ua ? { "user-agent": ua } : undefined,
    };
  }
  if (event.message) event.message = redactText(event.message);
  if (event.logentry?.message) event.logentry.message = redactText(event.logentry.message);
  delete event.logentry?.params;
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = redactText(ex.value);
    // Local variable values can hold booking data.
    for (const frame of ex.stacktrace?.frames ?? []) delete frame.vars;
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb).filter((b): b is Breadcrumb => b !== null);
  }
  return event;
}

export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  // Click and input breadcrumbs record element text and labels (driver and passenger names).
  if (crumb.category?.startsWith("ui.")) return null;
  const out: Breadcrumb = { ...crumb };
  if (out.message) out.message = redactText(out.message);
  if (out.data) {
    const data: Record<string, unknown> = {};
    for (const key of ["url", "from", "to", "method", "status_code"]) {
      const v = out.data[key];
      if (v === undefined) continue;
      data[key] = typeof v === "string" ? stripQuery(redactText(v)) : v;
    }
    out.data = data;
  }
  return out;
}

/** Shared init options. Tracing, replay and default PII are all off. */
export function sentryOptions(dsn: string) {
  return {
    dsn,
    environment: process.env.NODE_ENV,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  };
}
