import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Excelsior" };

// docs/08-screens.md, Login: single column on mobile, centred card (max 400 px) on desktop.
// The theme switch sits in its own top bar, in the page flow, so it can never overlap the logo
// card on narrow screens (it used to be absolutely positioned over it).
export default function LoginPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex min-h-14 shrink-0 items-center justify-end px-2 pt-[env(safe-area-inset-top)] sm:px-4">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 flex-col items-center px-4 pt-2 pb-10 sm:justify-center sm:pb-14">
        <div className="flex w-full max-w-[400px] flex-col gap-6">
          <BrandLogo className="h-28" />
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Sign in</CardTitle>
              <CardDescription>Booking portal for Excelsior Cars London staff.</CardDescription>
            </CardHeader>
            <CardContent>
              <Suspense fallback={<Skeleton className="h-56 w-full" />}>
                <LoginForm />
              </Suspense>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
