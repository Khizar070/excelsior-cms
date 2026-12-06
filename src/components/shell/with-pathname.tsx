"use client";

import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

// usePathname() is request data on dynamic routes (/bookings/[ref]) under Cache Components, so it
// must sit inside Suspense. The fallback renders the same UI with no active item / title; the real
// pathname streams in with the page. (next docs: messages/blocking-prerender-client-hook)

function Reader({ children }: { children: (pathname: string) => ReactNode }) {
  return children(usePathname());
}

export function WithPathname({ children }: { children: (pathname: string) => ReactNode }) {
  return (
    <Suspense fallback={children("")}>
      <Reader>{children}</Reader>
    </Suspense>
  );
}
