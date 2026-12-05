/** Reálná DB: Neon (HTTP driver) + Drizzle ORM. */
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, asc, desc, eq, gt, gte, ilike, inArray, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { adminLoginTokens, inquiries, inquiryEvents, inquiryPhotos, rateLimits } from "./schema";
import type { Db, EventKind, InquiryListQuery, InquiryPatch, InquiryRecord, InquiryStatus, InquirySummary, NewInquiry, NewPhoto } from "../ports";

type Row = typeof inquiries.$inferSelect;

function toRecord(r: Row, photos: NewPhoto[]): InquiryRecord {
  return {
    id: r.id,
    status: r.status,
    type: (r.type as InquiryRecord["type"]) ?? null,
    address: r.address,
    floor: r.floor,
    name: r.name,
    contact: r.contact,
    contactKind: r.contactKind,
    note: r.note,
    consentAt: r.consentAt ?? r.createdAt,
    consentTextVersion: r.consentTextVersion ?? "",
    sourcePage: r.sourcePage,
    ipHash: r.ipHash,
    userAgent: r.userAgent,
    createdAt: r.createdAt,
    retentionUntil: r.retentionUntil,
    priceNote: r.priceNote,
    scheduledAt: r.scheduledAt,
    deletedAt: r.deletedAt,
    photos,
  };
}

// Pozor: ve vnořeném dotazu musí být vnější sloupec plně kvalifikovaný ("inquiries"."id"). Drizzle by ${inquiries.id}
// vykreslil jen jako "id" a Postgres by ho vzal jako sloupec vnitřní tabulky (bigint) → chyba uuid = bigint.
const photoCountSql = sql<number>`(select count(*)::int from "inquiry_photos" p where p.inquiry_id = "inquiries"."id")`;
const lastOwnerMailSql = sql<string | null>`(select e.kind from "inquiry_events" e where e.inquiry_id = "inquiries"."id" and e.kind like 'mail_owner_%' order by e.id desc limit 1)`;
const summaryFields = {
  id: inquiries.id, createdAt: inquiries.createdAt, status: inquiries.status, type: inquiries.type,
  address: inquiries.address, name: inquiries.name, contact: inquiries.contact, contactKind: inquiries.contactKind,
  scheduledAt: inquiries.scheduledAt, photoCount: photoCountSql, lastOwnerMail: lastOwnerMailSql,
};
type SummaryRow = { [K in keyof typeof summaryFields]: unknown } & Pick<InquirySummary, "id" | "createdAt" | "status" | "address" | "name" | "contact" | "contactKind" | "scheduledAt">;
function toSummary(r: SummaryRow): InquirySummary {
  return {
    id: r.id, createdAt: r.createdAt, status: r.status, type: (r.type as InquiryRecord["type"]) ?? null,
    address: r.address, name: r.name, contact: r.contact, contactKind: r.contactKind, scheduledAt: r.scheduledAt,
    photoCount: Number(r.photoCount), mailFailed: r.lastOwnerMail === "mail_owner_failed",
  };
}

export function createDrizzleDb(databaseUrl: string): Db {
  const db = drizzle({ client: neon(databaseUrl) });

  async function photosFor(ids: string[]) {
    const map = new Map<string, NewPhoto[]>();
    if (!ids.length) return map;
    const rows = await db.select().from(inquiryPhotos).where(inArray(inquiryPhotos.inquiryId, ids));
    for (const p of rows) {
      const list = map.get(p.inquiryId) ?? [];
      list.push({ blobPathname: p.blobPathname, size: p.size, width: p.width, height: p.height });
      map.set(p.inquiryId, list);
    }
    return map;
  }

  return {
    async createInquiry(inq: NewInquiry, photos: NewPhoto[]) {
      const id = crypto.randomUUID();
      const insertInquiry = db.insert(inquiries).values({ id, ...inq });
      const insertEvent = db.insert(inquiryEvents).values({ inquiryId: id, at: inq.createdAt, kind: "created", payload: { photos: photos.length } });
      if (photos.length) {
        const insertPhotos = db.insert(inquiryPhotos).values(photos.map((p) => ({ ...p, inquiryId: id, createdAt: inq.createdAt })));
        await db.batch([insertInquiry, insertPhotos, insertEvent]);
      } else {
        await db.batch([insertInquiry, insertEvent]);
      }
      return { id };
    },

    async addEvent(inquiryId: string, kind: EventKind, payload: unknown = null) {
      await db.insert(inquiryEvents).values({ inquiryId, kind, payload: payload as object | null });
    },

    async getInquiry(id: string) {
      const [row] = await db.select().from(inquiries).where(eq(inquiries.id, id)).limit(1);
      if (!row) return null;
      return toRecord(row, (await photosFor([id])).get(id) ?? []);
    },

    async listEvents(inquiryId: string) {
      const rows = await db.select().from(inquiryEvents).where(eq(inquiryEvents.inquiryId, inquiryId)).orderBy(asc(inquiryEvents.id));
      return rows.map((e) => ({ inquiryId: e.inquiryId, at: e.at, kind: e.kind as EventKind, payload: e.payload }));
    },

    async listInquiries(q: InquiryListQuery) {
      const conds: SQL[] = [isNull(inquiries.deletedAt)];
      if (q.status) conds.push(eq(inquiries.status, q.status));
      const term = q.search?.trim();
      if (term) {
        const p = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
        conds.push(or(ilike(inquiries.name, p), ilike(inquiries.address, p), ilike(inquiries.contact, p))!);
      }
      const where = and(...conds);
      const [rows, [cnt]] = await Promise.all([
        db.select(summaryFields).from(inquiries).where(where)
          .orderBy(q.oldestFirst ? asc(inquiries.createdAt) : desc(inquiries.createdAt)).limit(q.limit).offset(q.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(inquiries).where(where),
      ]);
      return { items: rows.map(toSummary), total: Number(cnt?.n ?? 0) };
    },

    async upcomingScheduled(from: Date, limit: number) {
      const rows = await db.select(summaryFields).from(inquiries)
        .where(and(isNull(inquiries.deletedAt), eq(inquiries.status, "termin"), gte(inquiries.scheduledAt, from)))
        .orderBy(asc(inquiries.scheduledAt)).limit(limit);
      return rows.map(toSummary);
    },

    async createdSince(since: Date) {
      const rows = await db.select({ at: inquiries.createdAt }).from(inquiries)
        .where(and(isNull(inquiries.deletedAt), gte(inquiries.createdAt, since)));
      return rows.map((r) => r.at);
    },

    async countStatusChanges(to: InquiryStatus, since: Date) {
      const [row] = await db.select({ n: sql<number>`count(distinct ${inquiryEvents.inquiryId})::int` }).from(inquiryEvents)
        .where(and(eq(inquiryEvents.kind, "status_changed"), gte(inquiryEvents.at, since), sql`${inquiryEvents.payload}->>'to' = ${to}`));
      return Number(row?.n ?? 0);
    },

    async countByStatus() {
      const rows = await db.select({ status: inquiries.status, n: sql<number>`count(*)::int` })
        .from(inquiries).where(isNull(inquiries.deletedAt)).groupBy(inquiries.status);
      const out: Record<InquiryStatus, number> = { nova: 0, naceneno: 0, termin: 0, hotovo: 0, zruseno: 0 };
      for (const r of rows) out[r.status] = Number(r.n);
      return out;
    },

    async patchInquiry(id: string, patch: InquiryPatch, author: string) {
      const [row] = await db.select({ status: inquiries.status, priceNote: inquiries.priceNote, scheduledAt: inquiries.scheduledAt })
        .from(inquiries).where(eq(inquiries.id, id)).limit(1);
      if (!row) return;
      const set: Partial<typeof inquiries.$inferInsert> = {};
      const events: (typeof inquiryEvents.$inferInsert)[] = [];
      if (patch.status && patch.status !== row.status) {
        set.status = patch.status;
        events.push({ inquiryId: id, kind: "status_changed", payload: { from: row.status, to: patch.status, by: author } });
      }
      if (patch.retentionUntil) set.retentionUntil = patch.retentionUntil;
      const fields: string[] = [];
      if (patch.priceNote !== undefined && patch.priceNote !== row.priceNote) { set.priceNote = patch.priceNote; fields.push("price_note"); }
      if (patch.scheduledAt !== undefined && (patch.scheduledAt?.getTime() ?? null) !== (row.scheduledAt?.getTime() ?? null)) {
        set.scheduledAt = patch.scheduledAt; fields.push("scheduled_at");
      }
      if (fields.length) events.push({ inquiryId: id, kind: "updated", payload: { fields, by: author } });
      if (!Object.keys(set).length) return;
      const update = db.update(inquiries).set(set).where(eq(inquiries.id, id));
      if (events.length) await db.batch([update, db.insert(inquiryEvents).values(events)]);
      else await update;
    },

    async createLoginToken(tokenHash: string, email: string, expiresAt: Date, now: Date) {
      await db.insert(adminLoginTokens).values({ tokenHash, email, expiresAt, createdAt: now });
    },

    async consumeLoginToken(tokenHash: string, now: Date) {
      const [row] = await db.update(adminLoginTokens).set({ usedAt: now })
        .where(and(eq(adminLoginTokens.tokenHash, tokenHash), isNull(adminLoginTokens.usedAt), gt(adminLoginTokens.expiresAt, now)))
        .returning({ email: adminLoginTokens.email });
      return row?.email ?? null;
    },

    async pruneLoginTokens(before: Date) {
      await db.delete(adminLoginTokens).where(lt(adminLoginTokens.expiresAt, before));
    },

    async findExpired(now: Date, limit: number) {
      const rows = await db.select().from(inquiries)
        .where(and(lt(inquiries.retentionUntil, now), isNull(inquiries.deletedAt)))
        .orderBy(asc(inquiries.retentionUntil))
        .limit(limit);
      const photos = await photosFor(rows.map((r) => r.id));
      return rows.map((r) => toRecord(r, photos.get(r.id) ?? []));
    },

    async anonymize(id: string, now: Date) {
      await db.batch([
        db.delete(inquiryPhotos).where(eq(inquiryPhotos.inquiryId, id)),
        db.update(inquiries).set({
          address: null, floor: null, name: null, contact: null, note: null,
          ipHash: null, userAgent: null, priceNote: null, sourcePage: null, deletedAt: now,
        }).where(eq(inquiries.id, id)),
      ]);
    },

    async knownPhotoPathnames(pathnames: string[]) {
      if (!pathnames.length) return new Set<string>();
      const rows = await db.select({ p: inquiryPhotos.blobPathname }).from(inquiryPhotos).where(inArray(inquiryPhotos.blobPathname, pathnames));
      return new Set(rows.map((r) => r.p));
    },

    async hit(key: string, windowStart: Date) {
      const [row] = await db.insert(rateLimits)
        .values({ key, windowStart, count: 1 })
        .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + 1` } })
        .returning({ count: rateLimits.count });
      return row?.count ?? 1;
    },

    async prune(before: Date) {
      await db.delete(rateLimits).where(lt(rateLimits.windowStart, before));
    },
  };
}
