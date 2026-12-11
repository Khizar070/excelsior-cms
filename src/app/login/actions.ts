"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { LOGIN_ERROR_CODES, type LoginErrorCode } from "@/lib/auth/authorize";

export interface LoginState {
  error?: LoginErrorCode | "unknown";
  /** Increments on every response so the form can react to repeated identical errors. */
  attempt: number;
  /** Set on success: the client then does a full page load to this same-site path. */
  redirectTo?: string;
}

/** Only same-site relative paths, so the login page cannot be used as an open redirect. */
function safeCallback(value: FormDataEntryValue | null): string {
  const s = typeof value === "string" ? value : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") && !s.startsWith("/login") ? s : "/";
}

export async function loginAction(prev: LoginState, formData: FormData): Promise<LoginState> {
  const attempt = prev.attempt + 1;
  const redirectTo = safeCallback(formData.get("callbackUrl"));
  try {
    // No server-side redirect: Next.js would fetch the redirect target from its own host after the
    // action, and Hostinger blocks loopback connections ("failed to get redirect response").
    // The session cookie is set here; the login form navigates with a full page load.
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      code: formData.get("code") ?? "",
      redirectTo,
      redirect: false,
    });
    return { attempt, redirectTo };
  } catch (err) {
    if (err instanceof CredentialsSignin) {
      const code = LOGIN_ERROR_CODES.find((c) => c === err.code) ?? "invalid";
      return { error: code, attempt };
    }
    if (err instanceof AuthError) return { error: "unknown", attempt };
    throw err;
  }
}
