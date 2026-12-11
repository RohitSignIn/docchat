import { config } from "./config.js";

export const mailEnabled = () => Boolean(config.RESEND_API_KEY && config.MAIL_FROM);

/** Sends through Resend's HTTP API. Returns false when email isn't configured. */
export async function sendMail(to: string, subject: string, text: string, html: string): Promise<boolean> {
  if (!mailEnabled()) {
    if (config.NODE_ENV !== "production") console.log(`\n[mail not configured] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${config.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: config.MAIL_FROM, to: [to], subject, text, html }),
  });
  if (!res.ok) {
    console.error("Resend error", res.status, (await res.text()).slice(0, 300));
    return false;
  }
  return true;
}
