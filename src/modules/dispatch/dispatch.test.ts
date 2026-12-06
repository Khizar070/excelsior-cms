import { describe, expect, it } from "vitest";
import { E164_RE, formatPhone, toE164 } from "./phone";
import { driverFormSchema, normaliseRegistration, vehicleFormSchema } from "./schemas";

describe("E.164 phone numbers (+44 default)", () => {
  it.each([
    ["07700 900123", "+447700900123"],
    ["07700-900-123", "+447700900123"],
    ["+44 7700 900123", "+447700900123"],
    ["+44 (0)7700 900123", "+447700900123"],
    ["+4407700900123", "+447700900123"],
    ["0044 7700 900123", "+447700900123"],
    ["7700900123", "+447700900123"],
    ["+33 6 12 34 56 78", "+33612345678"],
    ["0033 6 12 34 56 78", "+33612345678"],
  ])("%s -> %s", (input, out) => {
    expect(toE164(input)).toBe(out);
    expect(E164_RE.test(out)).toBe(true);
  });

  it.each(["", "abc", "+0 123", "123", "+1234567890123456"])("rejects %j", (input) => {
    expect(toE164(input)).toBeNull();
  });

  it("formats UK numbers for display and leaves others as stored", () => {
    expect(formatPhone("+447700900123")).toBe("+44 7700 900123");
    expect(formatPhone("+33612345678")).toBe("+33612345678");
  });
});

describe("driver form", () => {
  const base = { name: " Priya Shah ", phone: "07700 900102", preferredContact: "SMS" as const, contactMethods: ["VOICE" as const], licenseNumber: "", active: true };

  it("normalises the phone, trims text and always includes the preferred method", () => {
    expect(driverFormSchema.parse(base)).toEqual({
      name: "Priya Shah",
      phoneE164: "+447700900102",
      preferredContact: "SMS",
      contactMethods: ["VOICE", "SMS"],
      licenseNumber: null,
      active: true,
    });
  });

  it("reports an invalid phone on the phone field", () => {
    const r = driverFormSchema.safeParse({ ...base, phone: "12" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["phone"]);
  });

  it("requires a name and a known contact method", () => {
    expect(driverFormSchema.safeParse({ ...base, name: "" }).success).toBe(false);
    expect(driverFormSchema.safeParse({ ...base, preferredContact: "EMAIL" }).success).toBe(false);
  });
});

describe("vehicle form", () => {
  const base = { make: "Toyota", model: "", colour: "Silver", registration: " ln22  htx ", seats: "4", description: "", active: true };

  it("upper-cases the plate, turns blanks into null and seats into a number", () => {
    expect(vehicleFormSchema.parse(base)).toEqual({
      make: "Toyota",
      model: null,
      colour: "Silver",
      registration: "LN22 HTX",
      seats: 4,
      description: null,
      active: true,
    });
    expect(vehicleFormSchema.parse({ ...base, seats: "" }).seats).toBeNull();
  });

  it("rejects missing plates, odd characters and bad seat counts", () => {
    expect(vehicleFormSchema.safeParse({ ...base, registration: "" }).success).toBe(false);
    expect(vehicleFormSchema.safeParse({ ...base, registration: "AB#12" }).success).toBe(false);
    expect(vehicleFormSchema.safeParse({ ...base, seats: "0" }).success).toBe(false);
    expect(vehicleFormSchema.safeParse({ ...base, seats: "two" }).success).toBe(false);
  });

  it("normalises spacing in plates", () => {
    expect(normaliseRegistration("  ab12   cde ")).toBe("AB12 CDE");
  });
});
