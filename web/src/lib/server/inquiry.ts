/**
 * Jádro odeslání poptávky: uložení do DB a e-maily.
 * Selhání e-mailu poptávku neztratí – zapíše se do auditu a odpověď je stále úspěch.
 */
import { CONSENT_TEXT_VERSION, type ParsedContact, type QuotePayload } from "../shared/quote-schema";
import type { NewPhoto } from "./ports";
import type { Services } from "./services";
import { computeRetentionUntil } from "./retention";
import { PHOTO_LINK_DAYS, signPhotoPath } from "./security";
import { customerMail, ownerMail } from "./mail/templates";

export interface SubmitMeta {
  ipHash: string | null;
  userAgent: string | null;
  sourcePage: string | null;
  /** origin pro absolutní odkazy na fotky v e-mailu */
  origin: string;
}

const clean = (v: string | undefined | null) => (v && v.trim() ? v.trim() : null);

export async function submitInquiry(
  services: Services,
  data: QuotePayload & { contact: ParsedContact },
  photos: NewPhoto[],
  meta: SubmitMeta,
): Promise<{ id: string }> {
  const { db, mailer, config } = services;
  const now = services.now();

  const record = {
    type: data.typ ?? null,
    address: data.adresa,
    floor: clean(data.patro),
    name: data.jmeno,
    contact: data.contact.value,
    contactKind: data.contact.kind,
    note: clean(data.poznamka),
    consentAt: now,
    consentTextVersion: CONSENT_TEXT_VERSION,
    sourcePage: meta.sourcePage,
    ipHash: meta.ipHash,
    userAgent: meta.userAgent,
    createdAt: now,
    retentionUntil: computeRetentionUntil("nova", now),
  };

  const { id } = await db.createInquiry(record, photos);

  /* e-mail majiteli */
  const base = (config.siteUrl || meta.origin).replace(/\/$/, "");
  try {
    const mail = ownerMail({
      id, ...record,
      photos: photos.map((p) => ({ url: base + signPhotoPath(p.blobPathname, config.photoLinkSecret, now), size: p.size })),
      photoLinkDays: PHOTO_LINK_DAYS,
    });
    const r = await mailer.send({
      tag: "owner", to: config.ownerEmail, ...mail,
      replyTo: record.contactKind === "email" ? record.contact : undefined,
    });
    await safeEvent(services, id, "mail_owner_sent", { messageId: r.id });
  } catch (err) {
    console.error(`[poptávka ${id}] e-mail majiteli se nepodařilo odeslat`, err);
    await safeEvent(services, id, "mail_owner_failed", { error: errMsg(err) });
  }

  /* potvrzení zákazníkovi – jen když dal e-mail */
  if (record.contactKind === "email") {
    try {
      const mail = customerMail({ type: record.type, address: record.address, photoCount: photos.length });
      const r = await mailer.send({ tag: "customer", to: record.contact, ...mail, replyTo: config.ownerEmail || undefined });
      await safeEvent(services, id, "mail_customer_sent", { messageId: r.id });
    } catch (err) {
      console.error(`[poptávka ${id}] potvrzení zákazníkovi se nepodařilo odeslat`, err);
      await safeEvent(services, id, "mail_customer_failed", { error: errMsg(err) });
    }
  }

  return { id };
}

const errMsg = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 500);

async function safeEvent(services: Services, id: string, kind: Parameters<Services["db"]["addEvent"]>[1], payload: unknown) {
  try {
    await services.db.addEvent(id, kind, payload);
  } catch (err) {
    console.error(`[poptávka ${id}] audit „${kind}“ se nepodařilo zapsat`, err);
  }
}
