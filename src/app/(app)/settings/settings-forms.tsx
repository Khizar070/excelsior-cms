"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, LogOut, Moon, Send, Sun } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { useForm, useWatch, type FieldValues, type Path, type UseFormRegister } from "react-hook-form";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { centreOf, useThemeSwitch, type AppTheme, type SwitchOrigin } from "@/components/use-theme-switch";
import type { AccountResult } from "@/lib/auth/account";
import { cn } from "@/lib/utils";
import {
  changePasswordAction as changePasswordActionServer,
  saveAlertEmailAction as saveAlertEmailActionServer,
  sendTestAlertAction as sendTestAlertActionServer,
  signOutEverywhereAction as signOutEverywhereActionServer,
  updateProfileAction as updateProfileActionServer,
} from "./actions";
import { goToLogin, withSession } from "@/lib/auth/with-session";
import { passwordFormSchema, profileFormSchema, type PasswordFormValues, type ProfileFormValues } from "./schemas";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const changePasswordAction = withSession(changePasswordActionServer);
const saveAlertEmailAction = withSession(saveAlertEmailActionServer);
const sendTestAlertAction = withSession(sendTestAlertActionServer);
const signOutEverywhereAction = withSession(signOutEverywhereActionServer);
const updateProfileAction = withSession(updateProfileActionServer);

const NETWORK_ERROR = "Could not reach the server. Check the connection and try again.";

export function Field<T extends FieldValues>({
  id,
  label,
  name,
  register,
  error,
  hint,
  ...input
}: {
  id: string;
  label: string;
  name: Path<T>;
  register: UseFormRegister<T>;
  error?: string;
  hint?: ReactNode;
} & Omit<React.ComponentProps<typeof Input>, "id" | "name">) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-err` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {input.type === "password" ? (
        <PasswordInput id={id} aria-invalid={!!error} aria-describedby={describedBy} className="min-h-11 lg:min-h-9" {...withoutType(input)} {...register(name)} />
      ) : (
        <Input id={id} aria-invalid={!!error} aria-describedby={describedBy} className="min-h-11 lg:min-h-9" {...input} {...register(name)} />
      )}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function withoutType<T extends { type?: unknown }>(props: T): Omit<T, "type"> {
  const rest = { ...props };
  delete rest.type;
  return rest;
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function SubmitButton({ busy, children, className }: { busy: boolean; children: ReactNode; className?: string }) {
  return (
    <Button type="submit" disabled={busy} aria-busy={busy} className={cn("min-h-11 w-full sm:w-auto lg:min-h-9", className)}>
      {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {children}
    </Button>
  );
}

// ───────────────────────── Profile ─────────────────────────

export function ProfileForm({ initial }: { initial: { name: string; email: string } }) {
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError: setFieldError,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { ...initial, currentPassword: "" },
  });
  const email = useWatch({ control, name: "email" });
  const emailChanged = (email ?? "").trim().toLowerCase() !== initial.email;

  async function submit(values: ProfileFormValues) {
    setError(null);
    try {
      const r = await updateProfileAction(values);
      if (!r.ok) {
        if (r.field) setFieldError(r.field as keyof ProfileFormValues, { message: r.message });
        else setError(r.message);
        return;
      }
      resetField("currentPassword");
      toast.success(r.message);
    } catch {
      setError(NETWORK_ERROR);
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <Field id="profile-name" label="Name" name="name" register={register} error={errors.name?.message} autoComplete="name" />
      <Field
        id="profile-email"
        label="Email (used to sign in)"
        name="email"
        register={register}
        error={errors.email?.message}
        type="email"
        autoComplete="email"
      />
      {emailChanged ? (
        <Field
          id="profile-current"
          label="Current password"
          name="currentPassword"
          register={register}
          error={errors.currentPassword?.message}
          type="password"
          autoComplete="current-password"
          hint="Needed to change the sign-in email."
        />
      ) : null}
      <FormError message={error} />
      <SubmitButton busy={isSubmitting} className="self-start">
        Save profile
      </SubmitButton>
    </form>
  );
}

// ───────────────────────── Password ─────────────────────────

export function PasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  async function submit(values: PasswordFormValues) {
    setError(null);
    try {
      // On success the server signs every session out; then a full page load to /login.
      const r: AccountResult = await changePasswordAction(values);
      if (r.ok) {
        goToLogin();
        return;
      }
      if (r.field) setFieldError(r.field as keyof PasswordFormValues, { message: r.message });
      else setError(r.message);
    } catch (err) {
      unstable_rethrow(err);
      setError(NETWORK_ERROR);
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <Field
        id="pw-current"
        label="Current password"
        name="currentPassword"
        register={register}
        error={errors.currentPassword?.message}
        type="password"
        autoComplete="current-password"
      />
      <Field
        id="pw-new"
        label="New password"
        name="newPassword"
        register={register}
        error={errors.newPassword?.message}
        type="password"
        autoComplete="new-password"
        hint="At least 12 characters. A short sentence is easy to remember."
      />
      <Field
        id="pw-confirm"
        label="Repeat new password"
        name="confirmPassword"
        register={register}
        error={errors.confirmPassword?.message}
        type="password"
        autoComplete="new-password"
      />
      <FormError message={error} />
      <p className="text-sm text-muted-foreground">Changing the password signs you out everywhere, including here.</p>
      <SubmitButton busy={isSubmitting} className="self-start">
        Change password
      </SubmitButton>
    </form>
  );
}

// ───────────────────────── Sessions ─────────────────────────

export function SignOutEverywhereButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      className="min-h-11 w-full sm:w-auto lg:min-h-9"
      disabled={pending}
      aria-busy={pending}
      onClick={() =>
        start(async () => {
          await signOutEverywhereAction();
          goToLogin();
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
      Sign out on every device
    </Button>
  );
}

// ───────────────────────── Appearance ─────────────────────────

const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
] as const satisfies readonly { value: AppTheme; label: string; Icon: typeof Sun }[];

export function AppearanceForm() {
  // theme is null until mounted (the stored choice is only known in the browser): no selection until then.
  const { theme, switchTheme } = useThemeSwitch();
  // Where the pointer went down, so the new theme grows from the click; keyboard changes use the option's centre.
  const pointer = useRef<SwitchOrigin | null>(null);

  function onValueChange(value: string) {
    const next: AppTheme = value === "dark" ? "dark" : "light";
    const origin = pointer.current ?? centreOf(document.getElementById(`theme-${next}`)?.closest("label") ?? null);
    pointer.current = null;
    switchTheme(next, origin);
  }

  return (
    <RadioGroup
      value={theme ?? ""}
      onValueChange={onValueChange}
      onPointerDown={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY };
      }}
      onKeyDownCapture={() => {
        pointer.current = null;
      }}
      aria-label="Theme"
      className="grid grid-cols-2 gap-2"
    >
      {THEMES.map(({ value, label, Icon }) => (
        <Label
          key={value}
          htmlFor={`theme-${value}`}
          className="flex min-h-11 cursor-pointer flex-col items-center gap-2 rounded-lg border p-3 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent"
        >
          <RadioGroupItem id={`theme-${value}`} value={value} className="sr-only" />
          <Icon className="size-5" aria-hidden />
          {label}
        </Label>
      ))}
    </RadioGroup>
  );
}

// ───────────────────────── Alerts ─────────────────────────

export function AlertEmailForm({ saved, recipient, mailConfigured }: { saved: string; recipient: string; mailConfigured: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState(recipient);
  const [testing, startTest] = useTransition();
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ defaultValues: { email: saved } });

  async function submit(values: { email: string }) {
    setError(null);
    try {
      const r = await saveAlertEmailAction(values);
      if (!r.ok) {
        if (r.field) setFieldError("email", { message: r.message });
        else setError(r.message);
        return;
      }
      setCurrent(r.recipient);
      toast.success(r.message);
    } catch {
      setError(NETWORK_ERROR);
    }
  }

  function test() {
    startTest(async () => {
      try {
        const r = await sendTestAlertAction();
        if (r.ok) toast.success(r.message);
        else toast.error(r.message);
      } catch {
        toast.error(NETWORK_ERROR);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <Field
        id="alert-email"
        label="Send alerts to"
        name="email"
        register={register}
        error={errors.email?.message}
        type="email"
        autoComplete="email"
        placeholder={recipient}
        hint={
          <>
            Alerts now go to <span className="font-medium text-foreground">{current}</span>. Leave empty to use the default.
          </>
        }
      />
      {!mailConfigured ? (
        <Alert>
          <AlertDescription>Email is not set up on the server (SMTP settings), so no alerts are sent yet.</AlertDescription>
        </Alert>
      ) : null}
      <FormError message={error} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <SubmitButton busy={isSubmitting}>Save alert address</SubmitButton>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 lg:min-h-9"
          onClick={test}
          disabled={testing || !mailConfigured}
          aria-busy={testing}
        >
          {testing ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          Send a test email
        </Button>
      </div>
    </form>
  );
}
