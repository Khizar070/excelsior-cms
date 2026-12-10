# Design system

Read this before building or changing any UI. Screen-by-screen content is in `08-screens.md`.

## Principles

1. **Mobile first.** Design and build every screen at 360 px wide first, then add layout for larger screens with `sm:`, `md:`, `lg:`, `xl:`. A screen is not done until it works on a phone with one hand.
2. **shadcn/ui for every component.** Use the shadcn component before writing a custom one. Customise through theme tokens, not one-off classes.
3. **Information first.** This is an operations tool. Pickup time, route, passenger count and status must be readable at a glance. No decorative images, gradients or illustrations.
4. **Two themes, one brand.** Light and dark both built on brand purple `#60198A`. Theme switch available on every page.
5. **Accessible.** WCAG 2.1 AA contrast, visible focus, full keyboard use, labels on every control.

## Brand colours

| Name | Hex | Use |
|---|---|---|
| Brand purple | `#60198A` | Primary buttons, active navigation, links, focus ring, dark theme sidebar and header |
| White | `#FFFFFF` | Light theme background and surfaces, text on purple |

Contrast check: white on `#60198A` is about 10.5:1, which passes AA and AAA for all text sizes. Purple text on white passes too.

## Theme tokens

Set these as the shadcn CSS variables in `globals.css` (`:root` for light, `.dark` for dark). Hex values are given; convert to the colour format the installed shadcn version uses (oklch for Tailwind v4).

### Light theme

| Token | Value | Notes |
|---|---|---|
| `--background` | `#FFFFFF` | Page |
| `--foreground` | `#1A1023` | Body text, near-black with a purple tint |
| `--card` / `--popover` | `#FFFFFF` | |
| `--card-foreground` / `--popover-foreground` | `#1A1023` | |
| `--primary` | `#60198A` | |
| `--primary-foreground` | `#FFFFFF` | |
| `--secondary` | `#F3EAF8` | Soft purple tint for secondary buttons and selected rows |
| `--secondary-foreground` | `#60198A` | |
| `--muted` | `#F7F4FA` | Table header, subtle panels |
| `--muted-foreground` | `#6B5E75` | Labels, helper text |
| `--accent` | `#F3EAF8` | Hover backgrounds |
| `--accent-foreground` | `#60198A` | |
| `--border` / `--input` | `#E7DFEE` | |
| `--ring` | `#60198A` | Focus ring |
| `--destructive` | `#C62828` | |
| `--sidebar` | `#FFFFFF` | Sidebar background with a right border |
| `--sidebar-primary` | `#60198A` | Active nav item background |
| `--sidebar-primary-foreground` | `#FFFFFF` | |

### Dark theme

The brand purple is the identity of the dark theme: sidebar and top bar are `#60198A`. The page background is a very dark shade of the same purple so text stays easy to read for long shifts. A page fully in `#60198A` would tire the eyes and make status colours hard to tell apart.

| Token | Value | Notes |
|---|---|---|
| `--background` | `#12081A` | Page, darkest shade of the brand purple |
| `--foreground` | `#F7F2FA` | |
| `--card` / `--popover` | `#1C0F27` | Surfaces |
| `--card-foreground` / `--popover-foreground` | `#F7F2FA` | |
| `--primary` | `#60198A` | Buttons keep the exact brand colour |
| `--primary-foreground` | `#FFFFFF` | |
| `--secondary` | `#2A1640` | |
| `--secondary-foreground` | `#F7F2FA` | |
| `--muted` | `#22122F` | |
| `--muted-foreground` | `#B9A8C8` | |
| `--accent` | `#2E1846` | Hover |
| `--accent-foreground` | `#FFFFFF` | |
| `--border` / `--input` | `#36214D` | |
| `--ring` | `#C99BEA` | Light purple so focus is visible on dark surfaces |
| `--destructive` | `#EF5350` | |
| `--sidebar` | `#60198A` | Brand purple sidebar |
| `--sidebar-foreground` | `#FFFFFF` | |
| `--sidebar-primary` | `#FFFFFF` | Active nav item: white pill |
| `--sidebar-primary-foreground` | `#60198A` | |
| `--sidebar-accent` | `#4D1470` | Nav hover |
| `--sidebar-border` | `#4D1470` | |
| Links on dark surfaces | `#C99BEA` | `#60198A` text is too dark on `#12081A` |

### Status colours

Never rely on colour alone: every status badge also shows its text label.

| Status | Label | Light (bg / text) | Dark (bg / text) |
|---|---|---|---|
| PCON | New, needs accepting | `#FFF4E0` / `#8A5300` | `#3A2A0A` / `#FFC266` |
| PAMM | Amended, needs accepting | `#E6F0FF` / `#0B4FB3` | `#0F2547` / `#8DB8FF` |
| PCAN | Cancelled, needs accepting | `#FDE8E8` / `#B3261E` | `#401414` / `#FF8A80` |
| ACON / AAMM | Accepted | `#E7F6EC` / `#1B6B3A` | `#0F2E1C` / `#7FD6A0` |
| ACAN | Cancelled | `#F1EEF3` / `#5E5468` | `#2A2232` / `#B9A8C8` |
| Unassigned driver | No driver | outline badge, muted text | outline badge, muted text |
| Open query | Query open | `#FFF4E0` / `#8A5300` with icon | `#3A2A0A` / `#FFC266` with icon |
| Demo data loaded (top bar chip, tokens `demo` / `demo-foreground`) | Demo data | `#FFF4E0` / `#8A5300` | `#3A2A0A` / `#FFC266` |

## Theme switching

- Two themes only: Light and Dark. There is no System option (decided 2026-12-09).
- `next-themes` with `attribute="class"`, `themes={["light", "dark"]}`, `enableSystem={false}`, `defaultTheme="light"`. The choice is saved in `localStorage` (`theme`) and survives reloads and visits.
- A saved value other than `light` or `dark` (such as `system` from the old three-way switch) is rewritten to `light` by a small inline script in `<head>` of `app/layout.tsx`, which runs before next-themes' own script.
- Top bar (desktop and mobile) and the login page: `ThemeToggle`, one icon button, no dropdown. It shows a moon in Light and a sun in Dark (swapped by CSS on `.dark`, so no hydration flash), and its `aria-label` names the theme it will switch to ("Switch to dark theme" / "Switch to light theme").
- Settings > Appearance: a two-option radio group, Light and Dark.
- Switch animation: the new theme spreads out as a circle from the click point. All switching goes through `useThemeSwitch()` (`src/components/use-theme-switch.ts`), which sets `--x` / `--y` (px) on `<html>` and calls `document.startViewTransition(() => flushSync(() => setTheme(next)))`, so the class changes inside the transition. `globals.css` turns off the default fade on `::view-transition-old(root)` / `::view-transition-new(root)`, keeps the old view below the new one, and animates the new view from `clip-path: circle(0% at var(--x) var(--y))` to `circle(150% at var(--x) var(--y))`, 0.4 s ease-in-out.
- Keyboard switches (no pointer position) grow from the centre of the button or option.
- Without `startViewTransition`, or with `prefers-reduced-motion: reduce`, the theme switches instantly with no animation.
- No flash of the wrong theme on load (`suppressHydrationWarning` on `<html>`). Theme change must not reflow the layout.

## Typography

- Font: **Space Grotesk** for all UI text, loaded with `next/font/google` (`Space_Grotesk`, weights 400, 500, 600, 700, `display: swap`, subset `latin`). Set it as the `--font-sans` variable used by Tailwind and shadcn.
- **Space Mono** (same family) for booking refs, flight numbers, registration plates and code-like values, loaded the same way as `--font-mono`.
- Base size 16 px on mobile and desktop. Inputs at least 16 px so iOS does not zoom.
- Scale: page title 24 px semibold (20 px on mobile), section title 18 px semibold, body 16 px, small/meta 14 px, badges 12 px medium. Never below 12 px.
- Space Grotesk is slightly wide: keep table cells and badges from wrapping by testing at 360 px.
- Use tabular numbers (`tabular-nums`) for times, prices and counts so columns line up.

## Layout and spacing

- Spacing on Tailwind's 4 px scale. Page padding 16 px on mobile, 24 px from `md`, 32 px from `xl`.
- Max content width 1440 px, centred.
- Radius: shadcn default `--radius: 0.625rem`. Cards and inputs use it; badges are fully rounded.
- Breakpoints (Tailwind defaults): `sm` 640, `md` 768, `lg` 1024, `xl` 1280.

### App shell

| | Phone (< 768) | Tablet (768–1023) | Desktop (>= 1024) |
|---|---|---|---|
| Navigation | Top bar menu button opens the shadcn `Sheet` sidebar. Bottom tab bar: Dashboard, Pending, Day sheet, Bookings | `Sidebar` fixed as the collapsed icon rail (44 px buttons). No bottom tabs, except on booking detail (under its action bar) | shadcn `Sidebar`, collapsible to icons |
| Top bar | Page title, "Demo data" chip (only while DEMO- bookings exist), sync status dot (opens a sync sheet), theme toggle | Breadcrumb, "Demo data" chip (same rule), sync status chip, "Sync now", theme toggle, account menu | Same as tablet, plus the sidebar toggle |
| Dialogs | `Drawer` (bottom sheet) | `Drawer` | `Dialog` |
| Tables | Card list, one card per row | Card list in two columns where tables would be cramped (Pending, Bookings, Day sheet); compact tables elsewhere | `Table` with sorting, sticky header |
| Primary action on detail pages | Sticky bottom action bar | Sticky bottom action bar | Buttons in the page header |

The tablet icon rail is pure CSS (the `sidebar-icon` custom variant in `globals.css` matches the collapsed state or a 768–1023 px viewport), so it is right on the first paint with no layout jump.

Dates: pick them with `DateField` / `DatePopover` (`src/components/date-field.tsx`): the shadcn Calendar in a Popover, en-GB, weeks from Monday, shown as "8 Dec 2026". No native `<input type="date">` (it follows the browser locale, e.g. 12/08/2026). Passenger counts in lists show the total ("7 pax", `Pax` component, breakdown in the tooltip); vehicle names go through `formatVehicleName` so "1–3" never breaks.

## Responsive rules

- No horizontal page scroll at any width from 320 px.
- Tap targets at least 44 x 44 px on touch screens.
- Data tables turn into stacked cards below `md`. Each card shows: pickup time and date, status badge, route (from to to), passenger count, vehicle type, driver or "No driver".
- Filters collapse into a "Filters" button that opens a `Sheet` on mobile; on desktop they sit in a toolbar above the table.
- Long text (addresses, notes) wraps; refs and flight numbers never wrap.
- Test every screen at 360, 390, 768, 1024 and 1440 px in both themes before calling it done.

## Components (shadcn)

Install only what is used. Expected set:

`sidebar`, `sheet`, `drawer`, `dialog`, `alert-dialog`, `button`, `badge`, `card`, `table` (with TanStack Table), `tabs`, `input`, `textarea`, `select`, `command` + `popover` (searchable driver and vehicle pickers), `calendar` + `popover` (date picker), `form` (react-hook-form + zod), `label`, `checkbox`, `switch`, `dropdown-menu`, `tooltip`, `separator`, `scroll-area`, `skeleton`, `sonner` (toasts), `alert`, `breadcrumb`, `pagination`, `avatar`, `input-otp` (2FA code).

Icons: `lucide-react` only.

## Formatting

| Data | Format |
|---|---|
| Travel times (local) | `Sat 6 Dec, 14:35` with a small "UK time" hint where the source is local; 24-hour clock |
| System times (UTC) | Converted to Europe/London, same format |
| Relative | "12 min ago" for sync status and notes, full time in a tooltip |
| Money | From minor units with `decimalplaces`, e.g. `€127.80`; credits shown with sign |
| Phone | As received; E.164 for drivers, e.g. `+44 7700 900123` |
| Refs, flights, plates | Monospace, copy-to-clipboard button |

## States every screen needs

- **Loading:** `Skeleton` in the shape of the content, never a full-page spinner.
- **Empty:** short sentence of what will appear here and, where useful, one action ("No pending bookings. New bookings appear here after each sync.").
- **Error:** `Alert` with what failed and a retry button. Never show raw API errors or stack traces.
- **Success:** `sonner` toast for actions ("Booking TEST-123456 accepted").
- **Destructive or external actions** (accept, cancel acceptance, send to HolidayTaxis, delete driver): confirmation with `AlertDialog` that says exactly what will be sent.
  - Exception, driver events: the Assign driver window (Dialog / Drawer) is itself the confirmation. It lists every DELETE and PUT in order with the exact fields and body before "Save and send to HolidayTaxis" is pressed, so no second AlertDialog follows (decided 8 Dec 2026).

## Accessibility

- AA contrast in both themes (tokens above are chosen for it; re-check any new colour).
- Visible focus ring on every interactive element.
- Everything reachable and usable by keyboard; dialogs trap focus and close with Esc.
- Icon-only buttons have `aria-label`.
- Respect `prefers-reduced-motion`; keep motion to short fades and slides.
