"use client";

import { KeyRound, Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/copy-button";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  beginTwoFactorAction as beginTwoFactorActionServer,
  confirmTwoFactorAction as confirmTwoFactorActionServer,
  regenerateRecoveryCodesAction as regenerateRecoveryCodesActionServer,
  turnOffTwoFactorAction as turnOffTwoFactorActionServer,
  type TwoFactorSetup,
} from "./actions";
import { withSession } from "@/lib/auth/with-session";
import { FormError } from "./settings-forms";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const beginTwoFactorAction = withSession(beginTwoFactorActionServer);
const confirmTwoFactorAction = withSession(confirmTwoFactorActionServer);
const regenerateRecoveryCodesAction = withSession(regenerateRecoveryCodesActionServer);
const turnOffTwoFactorAction = withSession(turnOffTwoFactorActionServer);

// 2FA in Settings (08-screens.md section 10): set up with a QR code and a first code, show the
// recovery codes once, make new recovery codes, turn off. Sign-in already asks for the code.

const NETWORK_ERROR = "Could not reach the server. Check the connection and try again.";

type Mode = null | "setup" | "codes" | "regenerate" | "off";

function CodeInput({ id, value, onChange, label, recovery = false }: { id: string; value: string; onChange: (v: string) => void; label: string; recovery?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={recovery ? "text" : "numeric"}
        autoComplete="one-time-code"
        maxLength={recovery ? 40 : 6}
        className="min-h-11 font-mono tracking-widest lg:min-h-9"
      />
      {recovery ? <p className="text-xs text-muted-foreground">Or one of your recovery codes.</p> : null}
    </div>
  );
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        Keep these codes somewhere safe, away from your phone. Each one signs you in once if you lose the authenticator app.
        <strong> They are shown only now.</strong>
      </p>
      <div className="flex items-start gap-2">
        <ol className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1 rounded-lg border bg-muted p-3 font-mono text-sm">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <CopyButton value={codes.join("\n")} label="Copy recovery codes" />
      </div>
    </div>
  );
}

export function TwoFactorPanel({ enabled, enabledLabel, recoveryLeft }: { enabled: boolean; enabledLabel: string | null; recoveryLeft: number }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[]>([]);

  const close = () => {
    if (busy) return;
    setMode(null);
    setError(null);
    setCode("");
    setPassword("");
    setSetup(null);
    if (codes.length) router.refresh();
    setCodes([]);
  };

  async function run<T>(fn: () => Promise<T>) {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch {
      setError(NETWORK_ERROR);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    setMode("setup");
    const r = await run(() => beginTwoFactorAction());
    if (r && r.ok) setSetup(r.setup);
    else if (r) setError(r.message);
  }

  async function confirm() {
    if (!setup) return;
    const r = await run(() => confirmTwoFactorAction({ token: setup.token, code }));
    if (!r) return;
    if (!r.ok) return setError(r.message);
    toast.success(r.message);
    setCodes(r.recoveryCodes);
    setMode("codes");
  }

  async function regenerate() {
    const r = await run(() => regenerateRecoveryCodesAction({ code }));
    if (!r) return;
    if (!r.ok) return setError(r.message);
    toast.success(r.message);
    setCodes(r.recoveryCodes);
    setMode("codes");
  }

  async function turnOff() {
    const r = await run(() => turnOffTwoFactorAction({ password, code }));
    if (!r) return;
    if (!r.ok) return setError(r.message);
    toast.success(r.message);
    setMode(null);
    setCode("");
    setPassword("");
    router.refresh();
  }

  const cancel = (
    <Button variant="outline" className="min-h-11 lg:min-h-9" onClick={close} disabled={busy}>
      Cancel
    </Button>
  );
  const spinner = busy ? <Loader2 className="animate-spin" aria-hidden /> : null;

  return (
    <div className="flex flex-col gap-4">
      {enabled ? (
        <>
          <p className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" aria-hidden />
            <span>
              <strong>On</strong> since {enabledLabel}. {recoveryLeft} recovery code{recoveryLeft === 1 ? "" : "s"} left.
            </span>
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="min-h-11 lg:min-h-9" onClick={() => setMode("regenerate")}>
              <KeyRound aria-hidden /> New recovery codes
            </Button>
            <Button variant="outline" className="min-h-11 text-destructive lg:min-h-9" onClick={() => setMode("off")}>
              <ShieldOff aria-hidden /> Turn off
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm">
            <strong>Off.</strong> Turn it on before go-live: sign-in will also ask for a 6-digit code from an authenticator app
            (Google Authenticator, Microsoft Authenticator, 1Password).
          </p>
          <Button className="min-h-11 self-start lg:min-h-9" onClick={start}>
            <ShieldCheck aria-hidden /> Set up two-factor authentication
          </Button>
        </>
      )}

      <FormDialog
        open={mode === "setup"}
        onClose={close}
        busy={busy}
        title="Set up two-factor authentication"
        description="Scan the code with your authenticator app, then enter the 6-digit code it shows."
        footer={
          <>
            {cancel}
            <Button className="min-h-11 lg:min-h-9" onClick={confirm} disabled={busy || !setup || code.trim().length !== 6}>
              {spinner} Turn on
            </Button>
          </>
        }
      >
        {setup ? (
          <div className="flex flex-col gap-4">
            {/* The QR image is black on white by design so every camera can read it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrDataUrl} alt="QR code for the authenticator app" width={192} height={192} className="mx-auto size-48 rounded-lg border" />
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">Can&apos;t scan? Enter this key in the app instead:</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded bg-muted px-2 py-1 font-mono text-sm break-all">{setup.secret}</code>
                <CopyButton value={setup.secret} label="Copy setup key" />
              </div>
            </div>
            <CodeInput id="tfa-setup-code" label="6-digit code" value={code} onChange={setCode} />
          </div>
        ) : busy ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="animate-spin" aria-hidden /> Preparing…
          </p>
        ) : null}
        <FormError message={error} />
      </FormDialog>

      <FormDialog
        open={mode === "codes"}
        onClose={close}
        title="Your recovery codes"
        footer={
          <Button className="min-h-11 lg:min-h-9" onClick={close}>
            I have saved them
          </Button>
        }
      >
        <RecoveryCodes codes={codes} />
      </FormDialog>

      <FormDialog
        open={mode === "regenerate"}
        onClose={close}
        busy={busy}
        title="New recovery codes"
        description="The current recovery codes stop working."
        footer={
          <>
            {cancel}
            <Button className="min-h-11 lg:min-h-9" onClick={regenerate} disabled={busy || code.trim().length < 6}>
              {spinner} Make new codes
            </Button>
          </>
        }
      >
        <CodeInput id="tfa-regen-code" label="Code from the app" value={code} onChange={setCode} recovery />
        <FormError message={error} />
      </FormDialog>

      <FormDialog
        open={mode === "off"}
        onClose={close}
        busy={busy}
        title="Turn off two-factor authentication?"
        description="Sign-in will only need the password. An alert email is sent."
        footer={
          <>
            {cancel}
            <Button variant="destructive" className="min-h-11 lg:min-h-9" onClick={turnOff} disabled={busy || !password || code.trim().length < 6}>
              {spinner} Turn off
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tfa-off-password">Password</Label>
            <PasswordInput
              id="tfa-off-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 lg:min-h-9"
            />
          </div>
          <CodeInput id="tfa-off-code" label="Code from the app" value={code} onChange={setCode} recovery />
          <FormError message={error} />
        </div>
      </FormDialog>
    </div>
  );
}
