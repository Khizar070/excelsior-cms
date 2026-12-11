"use client";

import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutAction } from "./actions";

/** Ends the session, then a full page load to /login (the action itself never redirects). */
async function signOutAndLeave() {
  await signOutAction();
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full page load after the session cookie changes (no server action redirect: Hostinger blocks loopback)
  window.location.assign("/login");
}

export interface AccountInfo {
  name: string;
  email: string;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}

export function AccountMenu({ user }: { user: AccountInfo }) {
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label="Account menu">
          <Avatar className="size-8">
            <AvatarFallback className="bg-secondary text-secondary-foreground text-xs font-semibold">
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-medium">{user.name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-11">
          <Link href="/settings">
            <Settings className="size-4" aria-hidden />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          className="min-h-11"
          disabled={pending}
          onSelect={(e) => {
            e.preventDefault();
            startTransition(signOutAndLeave);
          }}
        >
          <LogOut className="size-4" aria-hidden />
          {pending ? "Signing out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Account block for the mobile menu sheet: name, Settings and Log out as full-width buttons. */
export function AccountPanel({ user }: { user: AccountInfo }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3 px-1">
        <Avatar className="size-9">
          <AvatarFallback className="bg-sidebar-accent text-sidebar-accent-foreground text-xs font-semibold">
            {initials(user.name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs opacity-80">{user.email}</p>
        </div>
      </div>
      <Button
        variant="ghost"
        className="min-h-11 justify-start"
        disabled={pending}
        onClick={() => startTransition(signOutAndLeave)}
      >
        <LogOut className="size-4" aria-hidden />
        {pending ? "Signing out…" : "Log out"}
      </Button>
    </div>
  );
}
