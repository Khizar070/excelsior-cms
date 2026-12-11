"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { raiseQuery, reconfirmPickup, type OpResult } from "@/connectors/holidaytaxis/booking-ops";
import { getActionUser } from "@/lib/auth/session";
import { UNAUTHORISED, type Unauthorised } from "@/lib/auth/unauthorised";
import { addLocalNote } from "@/modules/bookings/detail";

const FAILED: OpResult = { ok: false, message: "Something went wrong on the server. Refresh the booking and check its history before trying again." };
const id = z.string().min(1).max(40);
const text = (max: number) => z.string().max(max);

const Reconfirm = z.object({
  bookingId: id,
  pickupLocal: text(16),
  accommodation: text(255),
  address1: text(255),
  address2: text(255),
  address3: text(255),
});

/** Reconfirm the departure pickup (time and address are sent together). Manual action. */
export async function reconfirmAction(raw: z.input<typeof Reconfirm>): Promise<OpResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const p = Reconfirm.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  const { bookingId, ...input } = p.data;
  try {
    const r = await reconfirmPickup(bookingId, input, user.id);
    revalidatePath("/", "layout");
    return r;
  } catch {
    return FAILED;
  }
}

const Query = z.object({ bookingId: id, type: text(40), note: text(4000) });

/** Raise one query type at HolidayTaxis. Manual action. */
export async function raiseQueryAction(raw: z.input<typeof Query>): Promise<OpResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const p = Query.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  try {
    const r = await raiseQuery(p.data.bookingId, p.data.type, p.data.note, user.id);
    revalidatePath("/", "layout");
    return r;
  } catch {
    return FAILED;
  }
}

const Note = z.object({ bookingId: id, text: text(4000) });

/** Local note, kept in the portal only. */
export async function addNoteAction(raw: z.input<typeof Note>): Promise<OpResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const p = Note.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  try {
    const r = await addLocalNote(p.data.bookingId, p.data.text, user);
    if (r.ok) revalidatePath("/bookings/[ref]", "page");
    return r;
  } catch {
    return { ok: false, message: "The note could not be saved. Try again." };
  }
}
