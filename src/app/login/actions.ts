"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { LOGIN_ERROR_CODES, type LoginErrorCode } from "@/lib/auth/authorize";

export interface LoginState {
  error?: LoginErrorCode | "unknown";
  /** Increments on every response so the form can react to repeated identical errors. */
  attempt: number;
}

/** Only same-site relative paths, so the login page cannot be used as an open redirect. */
function safeCallback(value: FormDataEntryValue | null): string {
  const s = typeof value === "string" ? value : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") && !s.startsWith("/login") ? s : "/";
}

export async function loginAction(prev: LoginState, formData: FormData): Promise<LoginState> {
  const attempt = prev.attempt + 1;
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      code: formData.get("code") ?? "",
      redirectTo: safeCallback(formData.get("callbackUrl")),
    });
    return { attempt }; // not reached: a successful signIn redirects
  } catch (err) {
    if (err instanceof CredentialsSignin) {
      const code = LOGIN_ERROR_CODES.find((c) => c === err.code) ?? "invalid";
      return { error: code, attempt };
    }
    if (err instanceof AuthError) return { error: "unknown", attempt };
    throw err; // the redirect after a successful sign-in
  }
}
