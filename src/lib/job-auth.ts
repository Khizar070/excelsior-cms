import { createHash, timingSafeEqual } from "node:crypto";

export const JOB_SECRET_HEADER = "x-job-secret";

/**
 * Constant-time comparison of the provided secret with the expected one.
 * Both are hashed first so differing lengths do not leak through timing or throw.
 */
export function secretsMatch(provided: string | null | undefined, expected: string | null | undefined): boolean {
  if (!provided || !expected) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** True when the request carries the job secret in the x-job-secret header (never a query string). */
export function isAuthorisedJobRequest(request: Request, expected = process.env.JOB_SECRET): boolean {
  return secretsMatch(request.headers.get(JOB_SECRET_HEADER), expected);
}
