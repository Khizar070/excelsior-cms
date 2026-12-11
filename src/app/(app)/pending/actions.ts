"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { acceptBooking, type AcceptResult } from "@/connectors/holidaytaxis/acknowledge";
import { getActionUser } from "@/lib/auth/session";
import { UNAUTHORISED, type Unauthorised } from "@/lib/auth/unauthorised";

const Input = z.object({
  bookingId: z.string().min(1).max(40),
  expectedStatus: z.enum(["PCON", "PAMM", "PCAN"]),
});

/**
 * Accept one pending booking (manual admin action). Bulk accept calls this once per booking,
 * one after the other, so each booking gets its own PUT, result and history event.
 */
export async function acceptBookingAction(raw: z.input<typeof Input>): Promise<AcceptResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const parsed = Input.safeParse(raw);
  if (!parsed.success) return { ok: false, ref: null, message: "Invalid request." };

  try {
    const result = await acceptBooking({ ...parsed.data, userId: user.id });
    if (result.ok) revalidatePath("/", "layout");
    return result;
  } catch {
    return { ok: false, ref: null, message: "Something went wrong on the server. Nothing may have been sent; refresh and check the booking." };
  }
}
