"use client";

import { useTheme } from "next-themes";
import { useCallback, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

export type AppTheme = "light" | "dark";

export type SwitchOrigin = { x: number; y: number };

/** The theme on screen, read from the class next-themes sets on <html>. Anything but "dark" is light. */
function readTheme(): AppTheme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/** Centre of an element, used as the circle's origin when the switch comes from the keyboard. */
export function centreOf(el: Element | null): SwitchOrigin | undefined {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * Light / Dark switching with a circular reveal from the click point (View Transitions API).
 * `theme` is null until mounted: the stored choice is only known in the browser.
 * Falls back to an instant switch without View Transitions or with prefers-reduced-motion.
 */
export function useThemeSwitch() {
  const { setTheme } = useTheme();
  const theme = useSyncExternalStore<AppTheme | null>(subscribe, readTheme, () => null);

  const switchTheme = useCallback(
    (next: AppTheme, origin?: SwitchOrigin) => {
      if (next === readTheme()) return;
      const root = document.documentElement;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (typeof document.startViewTransition !== "function" || reduceMotion) {
        setTheme(next);
        return;
      }
      const { x, y } = origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      root.style.setProperty("--x", `${x}px`);
      root.style.setProperty("--y", `${y}px`);
      document.startViewTransition(() => {
        // flushSync commits the state and runs next-themes' effect, so the class changes inside the transition.
        flushSync(() => setTheme(next));
      });
    },
    [setTheme],
  );

  return { theme, switchTheme };
}
