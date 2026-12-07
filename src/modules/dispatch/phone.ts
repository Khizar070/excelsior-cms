// Driver phone numbers. HolidayTaxis needs E.164 (`^\+[1-9]\d{1,14}$`, docs/02-holidaytaxis-api.md 2.10).
// Staff usually type UK numbers ("07700 900123"), so the country code defaults to +44.
// Pure and client-safe: the form shows the normalised number before saving.

export const E164_RE = /^\+[1-9]\d{1,14}$/;

/**
 * Normalise a typed phone number to E.164, or null when it cannot be one.
 * "07700 900123" -> "+447700900123", "+44 (0)7700 900123" -> "+447700900123",
 * "0033 6 12 34 56 78" -> "+33612345678", "7700900123" -> "+447700900123".
 */
export function toE164(input: string, defaultCountryCode = "44"): string | null {
  let s = input.trim();
  if (!s) return null;
  // "(0)" after a country code is a trunk prefix that must not be dialled internationally.
  s = s.replace(/\(0\)/g, "");
  if (/[^\d+\s().\-/]/.test(s)) return null;
  const plus = s.startsWith("+");
  let digits = s.replace(/\D/g, "");
  if (!digits) return null;

  let e164: string;
  if (plus) e164 = `+${digits}`;
  else if (digits.startsWith("00")) e164 = `+${digits.slice(2)}`;
  else if (digits.startsWith("0")) e164 = `+${defaultCountryCode}${digits.slice(1)}`;
  else e164 = `+${defaultCountryCode}${digits}`;

  // "+440..." (country code followed by the trunk 0) is a common typing slip for UK numbers.
  if (e164.startsWith("+440")) e164 = `+44${e164.slice(4)}`;
  digits = e164.slice(1);
  return E164_RE.test(e164) && digits.length >= 8 ? e164 : null;
}

/** "+447700900123" -> "+44 7700 900123" for UK numbers; other countries as stored. */
export function formatPhone(e164: string): string {
  const uk = /^\+44(\d{4})(\d{6})$/.exec(e164);
  return uk ? `+44 ${uk[1]} ${uk[2]}` : e164;
}

/**
 * Digit strings to look for in stored E.164 numbers: what was typed, plus the international form of
 * a national (07700... -> 447700...) or 00-prefixed (0033... -> 33...) number.
 */
export function phoneSearchDigits(term: string): string[] {
  const digits = term.replace(/\D/g, "");
  if (digits.length < 3) return [];
  const out = new Set([digits]);
  if (digits.startsWith("00")) out.add(digits.slice(2));
  else if (digits.startsWith("0")) out.add(`44${digits.slice(1)}`);
  return [...out].filter((d) => d.length >= 3);
}
