// Result a Server Action returns when the session has ended (expired, revoked, account disabled).
// Shared by server and client code, so no server-only imports here.
//
// Server Actions never redirect to /login: after an action, Next.js fetches a redirect target from
// its own host, and Hostinger blocks loopback connections ("failed to get redirect response").
// The caller wraps the action with withSession() (./with-session.ts), which loads /login instead.

export interface Unauthorised {
  ok: false;
  unauthorised: true;
  message: string;
}

export const UNAUTHORISED: Unauthorised = {
  ok: false,
  unauthorised: true,
  message: "Your session has ended. Sign in again.",
};

export function isUnauthorised(value: unknown): value is Unauthorised {
  return typeof value === "object" && value !== null && (value as { unauthorised?: unknown }).unauthorised === true;
}
