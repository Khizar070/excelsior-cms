"use client";

import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// Never show raw errors or stack traces (docs/07-design-system.md, States).
export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <Alert variant="destructive" className="max-w-xl">
      <AlertTriangle aria-hidden />
      <AlertTitle>This page could not be loaded</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>Something went wrong while loading the data. Try again, and if it keeps happening check the Sync log.</p>
        <Button variant="outline" className="min-h-11" onClick={() => retry()}>
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );
}
