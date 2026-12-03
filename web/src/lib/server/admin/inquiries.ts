/** Logika administrace poptávek: změny stavu a údajů, odpověď zákazníkovi, popisky auditu, čas v Europe/Prague. */
import type { InquiryEvent, InquiryRecord, InquiryStatus } from "../ports";
import type { Services } from "../services";
import { computeRetentionUntil } from "../retention";
import { replyMail } from "../mail/templates";

export const STATUSES: InquiryStatus[] = ["nova", "naceneno", "termin", "hotovo", "zruseno"];
export const STATUS_LABELS: Record<InquiryStatus, string> = {
  nova: "Nová", naceneno: "Naceněno", termin: "Termín", hotovo: "Hotovo", zruseno: "Zrušeno",
};
export const isStatus = (v: unknown): v is InquiryStatus => typeof v === "string" && (STATUSES as string[]).includes(v);

export const PAGE_SIZE = 30;
export const LIMITS = { priceNote: 2000, reply: 5000 };

/* ---------- čas v Europe/Prague ---------- */

const TZ = "Europe/Prague";

function tzOffsetMs(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - utcMs;
}

/** „2026-12-10T09:30“ (pražský čas z <input type="datetime-local">) → Date; neplatné = null. */
export function pragueLocalToDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let utc = guess - tzOffsetMs(guess);
  utc = guess - tzOffsetMs(utc); // korekce kolem přechodu letního času
  return new Date(utc);
}

/** Date → hodnota pro <input type="datetime-local"> v pražském čase. */
export function dateToPragueLocal(d: Date | null | undefined): string {
  if (!d) return "";
  const local = new Date(d.getTime() + tzOffsetMs(d.getTime()));
  return local.toISOString().slice(0, 16);
}

export const fmtPrague = (d: Date | string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) =>
  new Intl.DateTimeFormat("cs-CZ", { ...opts, timeZone: TZ }).format(new Date(d));

/* ---------- změny z administrace ---------- */

export interface ChangeInput { status?: unknown; priceNote?: unknown; scheduledAt?: unknown }
export type ActionResult = { ok: true } | { ok: false; error: string };

export async function saveInquiryChanges(services: Services, id: string, input: ChangeInput, author: string): Promise<ActionResult> {
  const inq = await services.db.getInquiry(id);
  if (!inq || inq.deletedAt) return { ok: false, error: "Poptávka neexistuje nebo už byla smazána." };
  if (!isStatus(input.status)) return { ok: false, error: "Neplatný stav." };
  const priceNote = typeof input.priceNote === "string" ? input.priceNote.trim() : "";
  if (priceNote.length > LIMITS.priceNote) return { ok: false, error: `Poznámka k ceně je moc dlouhá (max. ${LIMITS.priceNote} znaků).` };
  const rawDate = typeof input.scheduledAt === "string" ? input.scheduledAt.trim() : "";
  const scheduledAt = rawDate ? pragueLocalToDate(rawDate) : null;
  if (rawDate && !scheduledAt) return { ok: false, error: "Termín má neplatný formát." };

  const status = input.status;
  const now = services.now();
  const retentionUntil = status !== inq.status
    ? computeRetentionUntil(status, status === "hotovo" ? now : inq.createdAt) // hotovo: 24 měsíců od dokončení
    : undefined;
  await services.db.patchInquiry(id, { status, retentionUntil, priceNote: priceNote || null, scheduledAt }, author);
  return { ok: true };
}

/* ---------- odpověď zákazníkovi ---------- */

export function defaultReplyText(inq: Pick<InquiryRecord, "priceNote" | "scheduledAt">): string {
  const termin = inq.scheduledAt
    ? `Termín: ${fmtPrague(inq.scheduledAt, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}.`
    : "Termín: navrhujeme …";
  return [
    "Dobrý den,",
    "",
    `děkujeme za fotky. Cena za vyklizení: ${inq.priceNote?.trim() || "…"}`,
    "",
    termin,
    "",
    "Cena platí, když fotky odpovídají skutečnosti. Když na místě najdeme výrazně víc, řekneme Vám to před začátkem práce.",
    "",
    "S pozdravem",
    "OdvezemeTo.cz",
  ].join("\n");
}

const FORBIDDEN = [/doklad o likvidaci/i, /\p{Extended_Pictographic}/u];

export async function sendReply(services: Services, id: string, rawText: unknown, author: string): Promise<ActionResult> {
  const inq = await services.db.getInquiry(id);
  if (!inq || inq.deletedAt) return { ok: false, error: "Poptávka neexistuje nebo už byla smazána." };
  if (inq.contactKind !== "email" || !inq.contact) return { ok: false, error: "Zákazník nechal telefon – zavolejte nebo napište SMS." };
  const text = typeof rawText === "string" ? rawText.replace(/\r\n/g, "\n").trim() : "";
  if (text.length < 20) return { ok: false, error: "Text odpovědi je prázdný nebo moc krátký." };
  if (text.length > LIMITS.reply) return { ok: false, error: `Text odpovědi je moc dlouhý (max. ${LIMITS.reply} znaků).` };
  if (text.includes("…")) return { ok: false, error: "V textu zůstalo „…“ – doplňte prosím cenu a termín." };
  if (FORBIDDEN.some((re) => re.test(text))) return { ok: false, error: "Text obsahuje nepovolený obrat („doklad o likvidaci“) nebo emoji." };
  try {
    const mail = replyMail(text);
    const r = await services.mailer.send({ tag: "reply", to: inq.contact, ...mail, replyTo: services.config.ownerEmail || undefined });
    await services.db.addEvent(id, "reply_sent", { by: author, messageId: r.id, text });
    return { ok: true };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    console.error(`[admin] odpověď k poptávce ${id} se nepodařilo odeslat`, err);
    await services.db.addEvent(id, "reply_failed", { by: author, error: msg }).catch(() => {});
    return { ok: false, error: "E-mail se nepodařilo odeslat. Zkuste to prosím znovu, nebo zákazníkovi napište přímo." };
  }
}

/* ---------- audit česky ---------- */

const FIELD_LABELS: Record<string, string> = { price_note: "poznámka k ceně", scheduled_at: "termín" };

export function eventLabel(e: InquiryEvent): { title: string; detail?: string } {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  const by = typeof p.by === "string" ? ` (${p.by})` : "";
  const st = (v: unknown) => (isStatus(v) ? STATUS_LABELS[v] : String(v));
  switch (e.kind) {
    case "created": return { title: `Poptávka přijata${typeof p.photos === "number" ? `, fotek: ${p.photos}` : ""}` };
    case "mail_owner_sent": return { title: "E-mail majiteli odeslán" };
    case "mail_owner_failed": return { title: "E-mail majiteli se nepodařilo odeslat", detail: p.error as string | undefined };
    case "mail_customer_sent": return { title: "Potvrzení zákazníkovi odesláno" };
    case "mail_customer_failed": return { title: "Potvrzení zákazníkovi se nepodařilo odeslat", detail: p.error as string | undefined };
    case "status_changed": return { title: `Stav: ${st(p.from)} → ${st(p.to)}${by}` };
    case "updated": return { title: `Upraveno: ${(Array.isArray(p.fields) ? p.fields : []).map((f) => FIELD_LABELS[f as string] ?? f).join(", ")}${by}` };
    case "reply_sent": return { title: `Odpověď s cenou odeslána${by}`, detail: p.text as string | undefined };
    case "reply_failed": return { title: `Odpověď se nepodařilo odeslat${by}`, detail: p.error as string | undefined };
    case "deleted_by_retention": return { title: "Osobní údaje smazány po uplynutí lhůty" };
    default: return { title: e.kind };
  }
}

/** Jen změna stavu (např. „Přepnout na Naceněno“ po odeslání odpovědi). */
export async function setInquiryStatus(services: Services, id: string, status: unknown, author: string): Promise<ActionResult> {
  const inq = await services.db.getInquiry(id);
  if (!inq || inq.deletedAt) return { ok: false, error: "Poptávka neexistuje nebo už byla smazána." };
  return saveInquiryChanges(services, id, { status, priceNote: inq.priceNote ?? "", scheduledAt: dateToPragueLocal(inq.scheduledAt) }, author);
}

export const isInquiryId = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
