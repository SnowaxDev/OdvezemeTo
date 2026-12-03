/** Paměťový mailer pro MOCK režim a testy: e-maily jen zaloguje a uloží. */
import type { MailMessage, Mailer } from "../ports";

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
