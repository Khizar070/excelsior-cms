import type { NextAuthConfig } from "next-auth";

// Shared Auth.js settings with no database or Node-only imports, so the proxy can use them.
// Providers are added in src/auth.ts.

/** Idle timeout: the session cookie lasts 8 hours and is renewed while the user is active. */
export const SESSION_MAX_AGE_S = 8 * 60 * 60;

export const authConfig = {
  trustHost: true, // behind Hostinger's proxy; AUTH_URL pins the public URL
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_S, updateAge: 5 * 60 },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) {
        token.uid = user.id;
        token.role = user.role;
        token.sv = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid;
      session.user.role = token.role;
      session.sessionVersion = token.sv;
      return session;
    },
  },
} satisfies NextAuthConfig;
