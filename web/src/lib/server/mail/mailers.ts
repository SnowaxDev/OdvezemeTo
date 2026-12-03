/** Odesílání e-mailů: Resend (reálně) a paměťový mailer (MOCK režim, testy). */
import { Resend } from "resend";
import type { MailMessage, Mailer } from "../ports";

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

export class MemoryMailer implements Mailer {
  sent: (MailMessage & { id: string; at: Date })[] = [];
  /** testy mohou nastavit, aby odesílání selhalo */
  failWith: Error | null = null;

  async send(msg: MailMessage) {
    if (this.failWith) throw this.failWith;
    const id = `mock-${this.sent.length + 1}`;
    this.sent.push({ ...msg, id, at: new Date() });
    console.info(`[mock-mail] ${msg.tag} → ${msg.to}: ${msg.subject}`);
    return { id };
  }
}
