import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HTX_VERSION, htxEnvironment } from "@/connectors/holidaytaxis/client";
import { getAccount } from "@/lib/auth/account";
import { requireUser } from "@/lib/auth/session";
import { formatSystem } from "@/lib/format";
import { alertRecipient, isMailConfigured } from "@/lib/mail";
import { outboundIp } from "@/lib/outbound-ip";
import { getSetting, SettingKey } from "@/lib/settings";
import { getSyncHealth } from "@/modules/audit/sync-runs";
import { retentionMonths } from "@/modules/bookings/retention";
import { AlertEmailForm, AppearanceForm, PasswordForm, ProfileForm, SignOutEverywhereButton } from "./settings-forms";
import { TwoFactorPanel } from "./two-factor";

export const metadata: Metadata = { title: "Settings · Excelsior" };

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function SectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <Skeleton className="h-6 w-40" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-lg lg:h-9" />
        ))}
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Settings</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Suspense fallback={<SectionSkeleton rows={2} />}>
            <Profile />
          </Suspense>
          <Section title="Password">
            <PasswordForm />
          </Section>
          <Section title="Appearance" description="Applies to this browser.">
            <AppearanceForm />
          </Section>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Suspense fallback={<SectionSkeleton rows={2} />}>
            <Security />
          </Suspense>
          <Suspense fallback={<SectionSkeleton rows={2} />}>
            <Alerts />
          </Suspense>
          <Suspense fallback={<SectionSkeleton rows={5} />}>
            <Integration />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function Profile() {
  const user = await requireUser();
  return (
    <Section title="Profile">
      <ProfileForm initial={{ name: user.name, email: user.email }} />
    </Section>
  );
}

async function Security() {
  const user = await requireUser();
  const account = await getAccount(user.id);
  return (
    <>
      <Section title="Two-factor authentication">
        <TwoFactorPanel
          enabled={!!account?.totpEnabledAt}
          enabledLabel={account?.totpEnabledAt ? formatSystem(account.totpEnabledAt) : null}
          recoveryLeft={account?.recoveryLeft ?? 0}
        />
      </Section>
      <Section title="Session">
        <div className="flex flex-col gap-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            <Fact label="Signed in as">{user.email}</Fact>
            <Fact label="Last sign-in (UK)">{account?.lastLoginAt ? formatSystem(account.lastLoginAt) : "Not recorded"}</Fact>
          </dl>
          <p className="text-sm text-muted-foreground">
            Sessions end after 8 hours without activity. Every sign-in sends an alert email.
          </p>
          <SignOutEverywhereButton />
        </div>
      </Section>
    </>
  );
}

async function Alerts() {
  await requireUser();
  const [saved, recipient] = await Promise.all([getSetting(SettingKey.alertEmailTo), alertRecipient()]);
  return (
    <Section
      title="Alerts"
      description="Sync failures, no successful sync in 3 hours, repeated HolidayTaxis 401s, pending bookings travelling within 24 hours, and every sign-in."
    >
      <AlertEmailForm saved={saved ?? ""} recipient={recipient} mailConfigured={isMailConfigured()} />
    </Section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  );
}

async function Integration() {
  await requireUser();
  const health = await getSyncHealth();
  const yesNo = (v: boolean, yes = "Set", no = "Not set") => (v ? yes : no);
  return (
    <Section title="Integration" description="Read only. Change these in the hosting environment variables.">
      <dl className="grid gap-3 sm:grid-cols-2">
        <Fact label="HolidayTaxis environment">{htxEnvironment()}</Fact>
        <Fact label="API version">
          <span className="font-mono">{HTX_VERSION}</span>
        </Fact>
        <Fact label="Last successful sync (UK)">{health.lastSuccessAt ? formatSystem(health.lastSuccessAt) : "Never"}</Fact>
        <Fact label="Server outbound IP">
          <Suspense fallback={<Skeleton className="h-5 w-32" />}>
            <OutboundIp />
          </Suspense>
        </Fact>
        <Fact label="Job secret (cron)">{yesNo(Boolean(process.env.JOB_SECRET))}</Fact>
        <Fact label="Email (SMTP)">{yesNo(isMailConfigured(), "Configured", "Not configured")}</Fact>
        <Fact label="Error monitoring (Sentry)">{yesNo(Boolean(process.env.SENTRY_DSN), "On", "Off")}</Fact>
        <Fact label="Passenger data kept for">{retentionMonths()} months after travel</Fact>
      </dl>
    </Section>
  );
}

async function OutboundIp() {
  const ip = await outboundIp();
  return ip ? (
    <span className="font-mono">{ip}</span>
  ) : (
    <span className="text-muted-foreground">Could not look it up</span>
  );
}
