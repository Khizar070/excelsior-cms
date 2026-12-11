import { isUnauthorised, type Unauthorised } from "./unauthorised";

/** Full page load to /login. A full load, not router.push: the session is gone and nothing cached may be reused. */
export function goToLogin(): void {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- session ended; no server action redirect (Hostinger blocks loopback)
  window.location.assign("/login");
}

/**
 * Wraps a Server Action for a client component. When the action reports that the session has
 * ended, the browser loads /login and the returned promise never settles, so the caller stops
 * there (a bulk accept sends nothing more) and its busy state stays on until the page unloads.
 * Any other result is returned unchanged, with the unauthorised case removed from its type.
 */
export function withSession<A extends unknown[], R>(
  action: (...args: A) => Promise<R | Unauthorised>,
  leave: () => void = goToLogin,
): (...args: A) => Promise<Exclude<R, Unauthorised>> {
  return async (...args: A) => {
    const result = await action(...args);
    if (isUnauthorised(result)) {
      leave();
      return new Promise<never>(() => {});
    }
    return result as Exclude<R, Unauthorised>;
  };
}
