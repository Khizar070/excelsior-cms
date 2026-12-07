import type { Instrumentation } from "next";

// Server-side Sentry (docs/06-security.md). Disabled when SENTRY_DSN is empty: nothing is loaded
// and onRequestError does nothing. Events are scrubbed of personal data in lib/sentry-scrub.ts.

const enabled = () => Boolean(process.env.SENTRY_DSN);

export async function register() {
  if (!enabled()) return;
  const [Sentry, { sentryOptions }] = await Promise.all([import("@sentry/nextjs"), import("@/lib/sentry-scrub")]);
  Sentry.init(sentryOptions(process.env.SENTRY_DSN!));
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!enabled()) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
