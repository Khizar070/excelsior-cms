import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";
import { getSetting, SettingKey } from "@/lib/settings";

// Outgoing alert emails over SMTP (Hostinger mailbox). Configured only through env vars.
// When SMTP_HOST is not set: skip quietly in development, warn in production.

export function isMailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transport: Transporter | undefined;

/** Tests only: replace the SMTP transport (e.g. nodemailer's stream transport). */
export function setMailTransportForTests(t: Transporter | undefined) {
  transport = t;
}

function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  return transport;
}

/** Default when neither Settings nor ALERT_EMAIL_TO names a recipient (01-scope-and-decisions.md). */
export const DEFAULT_ALERT_EMAIL = "info@excelsiorcarslondon.co.uk";

/** Where alerts go: the address saved in Settings, else ALERT_EMAIL_TO, else the default. */
export async function alertRecipient(): Promise<string> {
  let saved: string | null = null;
  try {
    saved = await getSetting(SettingKey.alertEmailTo);
  } catch {
    // DB unavailable: fall back to the environment.
  }
  return saved || process.env.ALERT_EMAIL_TO || DEFAULT_ALERT_EMAIL;
}

export interface AlertMail {
  subject: string;
  text: string;
}

/** The message as handed to nodemailer: plain text only, no HTML, attachments or raw content. */
export function buildAlertMessage(mail: AlertMail, from: string, to: string): SendMailOptions {
  return { from, to, subject: `[Excelsior CMS] ${mail.subject}`, text: mail.text };
}

/** Send an alert to the alert recipient (see alertRecipient). Returns false when skipped. Never throws. */
export async function sendAlert(mail: AlertMail): Promise<boolean> {
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV === "production") console.warn("[mail] SMTP is not configured; alert not sent");
    return false;
  }
  const to = await alertRecipient();
  const from = process.env.ALERT_EMAIL_FROM || process.env.SMTP_USER;
  if (!from) {
    console.warn("[mail] ALERT_EMAIL_FROM not set; alert not sent");
    return false;
  }
  try {
    await getTransport().sendMail(buildAlertMessage(mail, from, to));
    return true;
  } catch (err) {
    // No message details in logs (they can contain addresses).
    console.error("[mail] alert failed:", err instanceof Error ? err.name : "unknown error");
    return false;
  }
}
