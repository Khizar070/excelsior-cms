"use client";

import { Moon, Sun } from "lucide-react";
import type { MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { centreOf, useThemeSwitch } from "@/components/use-theme-switch";

/** Top bar theme switch: one icon button that flips between Light and Dark. */
export function ThemeToggle() {
  const { theme, switchTheme } = useThemeSwitch();
  const label = theme === null ? "Switch theme" : theme === "dark" ? "Switch to light theme" : "Switch to dark theme";

  function onClick(e: MouseEvent<HTMLButtonElement>) {
    // detail is 0 when the button is pressed from the keyboard: grow from the button's centre instead.
    const origin = e.detail > 0 ? { x: e.clientX, y: e.clientY } : centreOf(e.currentTarget);
    switchTheme(document.documentElement.classList.contains("dark") ? "light" : "dark", origin);
  }

  return (
    <Button variant="ghost" size="icon" className="size-11" aria-label={label} title={label} onClick={onClick}>
      {/* Icons swap by CSS on the .dark class, so server and client markup match (no hydration flash). */}
      <Moon className="size-5 dark:hidden" aria-hidden />
      <Sun className="hidden size-5 dark:block" aria-hidden />
    </Button>
  );
}
