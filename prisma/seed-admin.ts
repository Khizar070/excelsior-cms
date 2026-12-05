// Create or reset the admin account from ADMIN_EMAIL and ADMIN_PASSWORD (env vars only).
// Run with `npm run db:seed-admin`. Re-running resets the password and ends existing sessions.
// 2FA, if already enabled, is left as it is.
import "dotenv/config";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, passwordProblem } from "@/lib/auth/password";

async function main() {
  const email = z.email().safeParse(process.env.ADMIN_EMAIL?.trim().toLowerCase());
  const password = process.env.ADMIN_PASSWORD ?? "";
  const name = process.env.ADMIN_NAME?.trim() || "Admin";

  if (!email.success) throw new Error("ADMIN_EMAIL must be set to a valid email address");
  const problem = passwordProblem(password);
  if (problem) throw new Error(`ADMIN_PASSWORD: ${problem}`);

  const passwordHash = await hashPassword(password);
  const existing = await db.user.findUnique({ where: { email: email.data } });
  if (existing) {
    await db.user.update({
      where: { id: existing.id },
      data: { passwordHash, role: "admin", active: true, sessionVersion: { increment: 1 } },
    });
    console.log("Admin account updated: password reset, existing sessions ended.");
  } else {
    await db.user.create({ data: { email: email.data, name, passwordHash, role: "admin" } });
    console.log("Admin account created.");
  }
  console.log("Remove ADMIN_PASSWORD from the environment now that it has been used.");
}

main()
  .catch((err) => {
    console.error("Admin seed failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
