"use client";

import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";
import { loginAction, type LoginState } from "./actions";

// Messages never say whether an email exists (docs/08-screens.md, Login).
const MESSAGES: Record<NonNullable<LoginState["error"]>, string | null> = {
  invalid: "Email or password is incorrect.",
  throttled: "Too many sign-in attempts. Wait 15 minutes and try again.",
  otp_required: null,
  otp_invalid: "That code is not valid. Check your authenticator app and try again.",
  unknown: "Sign-in failed. Please try again.",
};

export function LoginForm() {
  const callbackUrl = useSearchParams().get("callbackUrl") ?? "/";
  const [state, formAction, actionPending] = useActionState(loginAction, { attempt: 0 });
  // Signed in: full page load to the target (never a server action redirect, see actions.ts).
  const navigating = Boolean(state.redirectTo);
  const pending = actionPending || navigating;
  useEffect(() => {
    if (state.redirectTo) window.location.assign(state.redirectTo);
  }, [state.redirectTo, state.attempt]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const [backToCredentials, setBackToCredentials] = useState(false);
  const step: "credentials" | "otp" =
    !backToCredentials && (state.error === "otp_required" || state.error === "otp_invalid") ? "otp" : "credentials";
  const message = state.error && !backToCredentials ? MESSAGES[state.error] : null;

  // After each response: clear a rejected code or password so the next try starts empty.
  // (State adjusted during render, as React recommends, rather than in an effect.)
  const [seenAttempt, setSeenAttempt] = useState(0);
  if (state.attempt !== seenAttempt) {
    setSeenAttempt(state.attempt);
    setBackToCredentials(false);
    if (state.error === "otp_invalid") setCode("");
    if (state.error === "invalid") setPassword("");
  }

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-5" noValidate={false}>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />

      {message ? (
        <Alert variant="destructive" aria-live="assertive">
          <AlertCircle aria-hidden />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}

      {step === "credentials" ? (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              required
              autoFocus
              className="h-11"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              required
              className="h-11"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </>
      ) : (
        <>
          {/* Credentials are re-sent with the code; the server checks both again. */}
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="password" value={password} />
          <div className="flex flex-col gap-3">
            {useRecovery ? (
              <>
                <Label htmlFor="recovery">Recovery code</Label>
                <Input
                  id="recovery"
                  name="code"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="xxxx-xxxx-xxxx"
                  required
                  autoFocus
                  className="h-11 font-mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <p className="text-sm text-muted-foreground">Each recovery code works once.</p>
              </>
            ) : (
              <>
                <Label htmlFor="otp">Authentication code</Label>
                <p id="otp-help" className="text-sm text-muted-foreground">
                  Enter the 6-digit code from your authenticator app.
                </p>
                <InputOTP
                  id="otp"
                  name="code"
                  maxLength={6}
                  inputMode="numeric"
                  pattern="^[0-9]*$"
                  autoComplete="one-time-code"
                  autoFocus
                  aria-describedby="otp-help"
                  value={code}
                  onChange={setCode}
                  onComplete={() => formRef.current?.requestSubmit()}
                  containerClassName="justify-center"
                >
                  <InputOTPGroup>
                    {Array.from({ length: 6 }, (_, i) => (
                      <InputOTPSlot key={i} index={i} className="size-11 text-lg" />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </>
            )}
            <button
              type="button"
              className="self-start text-sm font-medium text-link underline-offset-4 hover:underline"
              onClick={() => {
                setUseRecovery((v) => !v);
                setCode("");
              }}
            >
              {useRecovery ? "Use the authenticator app instead" : "Use a recovery code instead"}
            </button>
          </div>
        </>
      )}

      <Button type="submit" className="min-h-11 w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {step === "credentials" ? "Sign in" : "Verify"}
      </Button>

      {step === "otp" ? (
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() => {
            setPassword("");
            setCode("");
            setUseRecovery(false);
            setBackToCredentials(true);
          }}
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back
        </Button>
      ) : null}
    </form>
  );
}
