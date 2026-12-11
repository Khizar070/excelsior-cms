import { cache } from "react";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { db } from "@/lib/db";

// Data Access Layer for the signed-in user. The proxy only checks that a session cookie exists;
// this also checks the account is still active and the session has not been revoked.

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "operator";
  twoFactorEnabled: boolean;
}

/** The signed-in user, or null. Reads cookies, so call it inside a Suspense boundary. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, active: true, sessionVersion: true, totpEnabledAt: true },
  });
  if (!user || !user.active || user.sessionVersion !== session.sessionVersion) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role, twoFactorEnabled: !!user.totpEnabledAt };
});

/**
 * For Server Actions: the signed-in user, or null when the session has ended. Never redirects
 * (a redirect from an action makes Next.js fetch /login from its own host, which Hostinger blocks).
 * On null it also clears the session cookie: a revoked session can still carry a valid JWT, and
 * the proxy would then send /login straight back to /. The action returns UNAUTHORISED
 * (./unauthorised.ts) and the client loads /login (withSession, ./with-session.ts).
 */
export async function getActionUser(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user) {
    try {
      await signOut({ redirect: false });
    } catch {
      // Nothing to clear, or the cookie could not be written: /login still works for an expired one.
    }
  }
  return user;
}

/** The signed-in user, or a redirect to /login. Use in pages only; Server Actions use getActionUser(). */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
