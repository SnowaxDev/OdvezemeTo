/**
 * Retence osobních údajů (GDPR).
 * - nova / naceneno / termin / zruseno: 12 měsíců od vytvoření
 * - hotovo: 24 měsíců od dokončení
 * Po uplynutí: smažou se fotky (blob + řádky) a osobní údaje poptávky se vynulují.
 * Osiřelé bloby (nahrané, ale bez odeslané poptávky) se mažou po 48 hodinách.
 */
import type { Db, InquiryStatus, Storage } from "./ports";
import { PHOTO_PREFIX } from "../shared/quote-schema";

export function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, lastDay));
  return r;
}

/** Datum, do kdy smíme poptávku držet. `base` = vytvoření (u „hotovo“ okamžik dokončení). */
export function computeRetentionUntil(status: InquiryStatus, base: Date): Date {
  return addMonths(base, status === "hotovo" ? 24 : 12);
}

export const ORPHAN_AGE_MS = 48 * 60 * 60 * 1000;

export interface RetentionResult {
  anonymized: number;
  photosDeleted: number;
  orphansDeleted: number;
  errors: number;
}

export async function runRetention(
  { db, storage }: { db: Db; storage: Storage },
  now = new Date(),
  log: (msg: string, err?: unknown) => void = (m, e) => console.error(m, e ?? ""),
): Promise<RetentionResult> {
  const result: RetentionResult = { anonymized: 0, photosDeleted: 0, orphansDeleted: 0, errors: 0 };

  /* 1) poptávky s prošlou retencí (po dávkách, max. 10 kol na jeden běh) */
  for (let round = 0; round < 10; round++) {
    const batch = await db.findExpired(now, 100);
    if (!batch.length) break;
    for (const inq of batch) {
      try {
        const paths = inq.photos.map((p) => p.blobPathname);
        if (paths.length) await storage.delete(paths);
        await db.anonymize(inq.id, now);
        await db.addEvent(inq.id, "deleted_by_retention", { photos: paths.length });
        result.anonymized++;
        result.photosDeleted += paths.length;
      } catch (err) {
        result.errors++;
        log(`[retence] poptávku ${inq.id} se nepodařilo smazat`, err);
      }
    }
    if (batch.length < 100) break;
  }

  /* 2) osiřelé bloby starší 48 h */
  const cutoff = now.getTime() - ORPHAN_AGE_MS;
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const { objects, cursor: next, hasMore } = await storage.list(PHOTO_PREFIX, cursor);
    const old = objects.filter((o) => o.uploadedAt.getTime() < cutoff).map((o) => o.pathname);
    if (old.length) {
      try {
        const known = await db.knownPhotoPathnames(old);
        const orphans = old.filter((p) => !known.has(p));
        if (orphans.length) await storage.delete(orphans);
        result.orphansDeleted += orphans.length;
      } catch (err) {
        result.errors++;
        log("[retence] mazání osiřelých fotek selhalo", err);
      }
    }
    if (!hasMore || !next) break;
    cursor = next;
  }

  /* 3) staré záznamy rate limitu a prošlé přihlašovací odkazy do administrace */
  try {
    await db.prune(new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000));
    await db.pruneLoginTokens(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  } catch (err) {
    result.errors++;
    log("[retence] čištění rate limitů a přihlašovacích odkazů selhalo", err);
  }

  return result;
}
