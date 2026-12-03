/** Reálná DB: Neon (HTTP driver) + Drizzle ORM. */
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, asc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { inquiries, inquiryEvents, inquiryPhotos, rateLimits } from "./schema";
import type { Db, EventKind, InquiryRecord, InquiryStatus, NewInquiry, NewPhoto } from "../ports";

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

    async updateStatus(id: string, status: InquiryStatus, retentionUntil: Date) {
      const [row] = await db.select({ status: inquiries.status }).from(inquiries).where(eq(inquiries.id, id)).limit(1);
      if (!row) return;
      await db.batch([
        db.update(inquiries).set({ status, retentionUntil }).where(eq(inquiries.id, id)),
        db.insert(inquiryEvents).values({ inquiryId: id, kind: "status_changed", payload: { from: row.status, to: status } }),
      ]);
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
