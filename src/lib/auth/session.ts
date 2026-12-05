import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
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

/** The signed-in user, or a redirect to /login. Use in pages and Server Actions. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
