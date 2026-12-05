import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/** Page heading plus an empty state, for screens that are not built yet. */
export function PagePlaceholder({ title, description, icon: Icon }: { title: string; description: string; icon: LucideIcon }) {
  return (
    <div className="flex flex-col gap-4">
      {/* The mobile top bar already shows the title; keep the h1 for screen readers there. */}
      <h1 className="sr-only text-2xl font-semibold lg:not-sr-only">{title}</h1>
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <Icon className="size-6" aria-hidden />
          </span>
          <p className="max-w-md text-muted-foreground">{description}</p>
        </CardContent>
      </Card>
    </div>
  );
}
