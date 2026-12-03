/** Odesílání e-mailů přes Resend (reálný režim). */
import { Resend } from "resend";
import type { Mailer } from "../ports";

export function createResendMailer(apiKey: string, from: string): Mailer {
  const resend = new Resend(apiKey);
  return {
    async send(msg) {
      const { data, error } = await resend.emails.send({
        from,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        replyTo: msg.replyTo,
        tags: [{ name: "typ", value: msg.tag }],
      });
      if (error || !data) throw new Error(`Resend: ${error?.message ?? "neznámá chyba"}`);
      return { id: data.id };
    },
  };
}
