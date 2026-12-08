import * as React from "react"

// Breakpoints from the design system:
// - below md (768 px): phones. Navigation is a Sheet plus the bottom tab bar.
// - md to lg (768–1023 px): tablets. Collapsed icon sidebar; dialogs are still drawers.
// - from lg (1024 px): full sidebar, dialogs.

function useMediaQuery(query: string) {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    [query]
  )
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}

/** Below lg (1024 px): dialogs become drawers. */
export function useIsMobile() {
  return useMediaQuery("(max-width: 1023px)")
}

/** Below md (768 px): the sidebar is a Sheet. */
export function useIsPhone() {
  return useMediaQuery("(max-width: 767px)")
}

/** md to lg (768–1023 px): the sidebar is always the collapsed icon rail. */
export function useIsTablet() {
  return useMediaQuery("(min-width: 768px) and (max-width: 1023px)")
}
