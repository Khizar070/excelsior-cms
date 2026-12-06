import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Excelsior" };

// docs/08-screens.md, Login: single column on mobile, centred card (max 400 px) on desktop.
export default function LoginPage() {
  return (
    <main className="relative flex min-h-svh flex-col items-center px-4 py-10 sm:justify-center">
      <div className="absolute top-2 right-2">
        <ThemeToggle />
      </div>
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
  );
}
