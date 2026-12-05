import {
  CalendarDays,
  CarFront,
  Clock3,
  LayoutDashboard,
  ListChecks,
  RefreshCw,
  Settings,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

// Navigation from docs/08-screens.md. Mobile bottom tabs: Dashboard, Pending, Day sheet, Bookings.

export type NavBadge = "pending" | "syncFailed";

export interface NavItem {
  href: string;
  label: string;
  /** Shorter label for the bottom tab bar */
  shortLabel?: string;
  icon: LucideIcon;
  badge?: NavBadge;
  tab?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard, tab: true },
  { href: "/pending", label: "Pending", icon: Clock3, badge: "pending", tab: true },
  { href: "/day", label: "Day sheet", shortLabel: "Day", icon: CalendarDays, tab: true },
  { href: "/bookings", label: "Bookings", icon: ListChecks, tab: true },
  { href: "/drivers", label: "Drivers", icon: UsersRound },
  { href: "/vehicles", label: "Vehicles", icon: CarFront },
  { href: "/sync", label: "Sync log", icon: RefreshCw, badge: "syncFailed" },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function pageTitle(pathname: string) {
  return NAV_ITEMS.find((item) => isActive(pathname, item.href))?.label ?? "Excelsior";
}
