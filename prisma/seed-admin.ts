// Create or reset the admin account. Run with `npm run db:seed-admin`.
// ADMIN_EMAIL (and optional ADMIN_NAME) come from the environment. ADMIN_PASSWORD may be set too,
// but leave it unset: the script then asks for the password in the terminal with hidden input,
// so it never lands in a file, the hPanel settings or shell history.
// Re-running resets the password and ends existing sessions. 2FA, if already enabled, is left as it is.
import "dotenv/config";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { askHidden } from "@/lib/cli/hidden-prompt";

async function readPassword(): Promise<{ password: string; fromEnv: boolean }> {
  const fromEnv = process.env.ADMIN_PASSWORD;
  if (fromEnv) return { password: fromEnv, fromEnv: true };

  for (;;) {
    const password = await askHidden("Admin password (hidden): ");
    const problem = passwordProblem(password);
    if (problem) {
      console.error(`Password: ${problem}. Try again.`);
      continue;
    }
    const again = await askHidden("Type it again: ");
    if (again !== password) {
      console.error("The passwords do not match. Try again.");
      continue;
    }
    return { password, fromEnv: false };
  }
}

async function main() {
  const email = z.email().safeParse(process.env.ADMIN_EMAIL?.trim().toLowerCase());
  const name = process.env.ADMIN_NAME?.trim() || "Admin";
  if (!email.success) throw new Error("ADMIN_EMAIL must be set to a valid email address");

  const { password, fromEnv } = await readPassword();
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
  if (fromEnv) console.log("Remove ADMIN_PASSWORD from the environment now that it has been used.");
}

main()
  .catch((err) => {
    console.error("Admin seed failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
