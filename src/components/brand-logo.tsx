"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Brand logo on a brand-purple block (docs/08-screens.md: the white logo sits on #60198A).
 * Uses public/logo.png; until that file exists, shows the name as a text wordmark instead.
 */
export function BrandLogo({ className, compact = false }: { className?: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-lg bg-primary text-primary-foreground",
        compact ? "size-8" : "h-16 px-4",
        className,
      )}
    >
      {failed ? (
        compact ? (
          <span className="text-sm font-bold" aria-label="Excelsior Cars London">
            EC
          </span>
        ) : (
          <span className="text-lg font-semibold tracking-tight">Excelsior Cars London</span>
        )
      ) : (
        // A plain <img>: the file may not exist yet, and onError switches to the wordmark.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/logo.png"
          alt="Excelsior Cars London"
          className={cn("w-auto object-contain", compact ? "max-h-6 max-w-6" : "h-full max-w-full py-2")}
          onError={() => setFailed(true)}
          // The error can fire before hydration (prerendered HTML), so also check on mount.
          ref={(el) => {
            if (el?.complete && el.naturalWidth === 0) setFailed(true);
          }}
        />
      )}
    </div>
  );
}
