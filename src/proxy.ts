import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

// Deny by default: every page and API route needs a session, except the login page,
// Auth.js's own endpoints and the secret-protected job endpoints (docs/06-security.md).

const { auth } = NextAuth(authConfig);

const PUBLIC = [/^\/login$/, /^\/api\/auth(\/|$)/, /^\/api\/jobs(\/|$)/];

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const signedIn = Boolean(req.auth?.user);

  if (pathname === "/login" && signedIn) return NextResponse.redirect(new URL("/", req.nextUrl));
  if (PUBLIC.some((re) => re.test(pathname)) || signedIn) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  const login = new URL("/login", req.nextUrl);
  if (pathname !== "/") login.searchParams.set("callbackUrl", `${pathname}${search}`);
  return NextResponse.redirect(login);
});

export const config = {
  // Everything except build assets and public files that must load without a session.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|logo.png).*)"],
};
