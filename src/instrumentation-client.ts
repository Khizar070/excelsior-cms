// Browser-side Sentry. NEXT_PUBLIC_SENTRY_DSN is copied from SENTRY_DSN at build time
// (next.config.ts); empty means disabled and the SDK is never downloaded.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  void Promise.all([import("@sentry/nextjs"), import("@/lib/sentry-scrub")])
    .then(([Sentry, { sentryOptions }]) => Sentry.init(sentryOptions(dsn)))
    .catch(() => {
      // Monitoring must never break the page.
    });
}
