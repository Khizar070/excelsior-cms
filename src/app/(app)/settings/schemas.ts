import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/password-rules";

// Settings forms (client validation with react-hook-form, re-checked in the server actions).

export const profileFormSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(191),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(191)),
  currentPassword: z.string().max(PASSWORD_MAX_LENGTH),
});
export type ProfileFormValues = z.infer<typeof profileFormSchema>;

export const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(PASSWORD_MAX_LENGTH),
    newPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `At least ${PASSWORD_MIN_LENGTH} characters`)
      .max(PASSWORD_MAX_LENGTH, `At most ${PASSWORD_MAX_LENGTH} characters`),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "The passwords do not match" });
export type PasswordFormValues = z.infer<typeof passwordFormSchema>;

/** Empty = use the default (ALERT_EMAIL_TO or info@). */
export const alertEmailSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.email("Enter a valid email address").max(191)])),
});
