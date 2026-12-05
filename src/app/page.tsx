import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Placeholder until the real screens (docs/08-screens.md) are built. Shows the theme tokens and toggle.

const statuses = [
  { label: "New, needs accepting", className: "bg-status-new text-status-new-foreground" },
  { label: "Amended, needs accepting", className: "bg-status-amended text-status-amended-foreground" },
  {
    label: "Cancelled, needs accepting",
    className: "bg-status-cancel-pending text-status-cancel-pending-foreground",
  },
  { label: "Accepted", className: "bg-status-accepted text-status-accepted-foreground" },
  { label: "Cancelled", className: "bg-status-cancelled text-status-cancelled-foreground" },
];

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-sidebar-border bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 md:px-6 xl:px-8">
          <span className="truncate text-lg font-semibold">Excelsior Cars London</span>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6 xl:p-8">
        <h1 className="mb-4 text-xl font-semibold md:text-2xl">Booking portal</h1>

        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-lg">Project set up</CardTitle>
            <CardDescription>
              Screens are not built yet. Use the theme button in the top bar to switch between Light, Dark
              and System.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-3">
              <Button className="min-h-11">Primary</Button>
              <Button variant="secondary" className="min-h-11">
                Secondary
              </Button>
              <Button variant="outline" className="min-h-11">
                Outline
              </Button>
            </div>

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Booking ref</dt>
              <dd className="font-mono whitespace-nowrap">HTX-12345678</dd>
              <dt className="text-muted-foreground">Flight</dt>
              <dd className="font-mono whitespace-nowrap">BA2490</dd>
              <dt className="text-muted-foreground">Pickup</dt>
              <dd className="tabular-nums">
                Sat 6 Dec, 14:35 <span className="text-xs text-muted-foreground">UK time</span>
              </dd>
            </dl>

            <ul className="flex flex-wrap gap-2" aria-label="Status colours">
              {statuses.map((s) => (
                <li key={s.label} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${s.className}`}>
                  {s.label}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
