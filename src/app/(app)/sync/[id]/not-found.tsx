import { SearchX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function SyncRunNotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <SearchX className="size-6" aria-hidden />
        </span>
        <p className="max-w-md text-muted-foreground">This sync run does not exist. Old runs are removed by the retention job.</p>
        <Button asChild variant="outline" className="min-h-11 lg:min-h-9">
          <Link href="/sync">Back to the Sync log</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
