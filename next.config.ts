import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Sentry is off unless SENTRY_DSN is set. The browser needs the DSN at build time and its ingest
// host must be allowed in connect-src. A DSN is not a secret (it only allows sending events).
const sentryDsn = process.env.SENTRY_DSN ?? "";
let sentryOrigin = "";
try {
  sentryOrigin = sentryDsn ? new URL(sentryDsn).origin : "";
} catch {
  sentryOrigin = "";
}

// Content-Security-Policy (docs/06-security.md). Static, not nonce-based: nonces force every page
// to render dynamically and are incompatible with the Cache Components static shell. Next.js needs
// inline scripts for hydration data, hence 'unsafe-inline' for scripts; everything else is locked
// to our own origin. React escapes all output and dangerouslySetInnerHTML is not used.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${sentryOrigin ? ` ${sentryOrigin}` : ""}${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // No upgrade-insecure-requests: HSTS plus the host's HTTPS redirect already force https in
  // production, and the directive breaks plain-http local testing of a production build.
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()",
  },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_SENTRY_DSN: sentryOrigin ? sentryDsn : "" },
  experimental: {
    // Run Turbopack's JS loaders (here @tailwindcss/turbopack on globals.css) in worker threads
    // instead of child processes that connect back over 127.0.0.1. Hostinger's build sandbox blocks
    // loopback TCP, so the default ('childProcesses') fails with ECONNREFUSED (docs/DEPLOY.md).
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
