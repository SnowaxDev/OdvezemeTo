/** Paměťová DB pro MOCK režim a testy – stejné rozhraní jako reálná (Drizzle). */
import type { Db, EventKind, InquiryEvent, InquiryListQuery, InquiryPatch, InquiryRecord, InquiryStatus, InquirySummary, NewInquiry, NewPhoto } from "../ports";

const STATUSES: InquiryStatus[] = ["nova", "naceneno", "termin", "hotovo", "zruseno"];

export class MemoryDb implements Db {
  inquiries = new Map<string, InquiryRecord>();
  events: InquiryEvent[] = [];
  rates = new Map<string, number>();

  async createInquiry(inquiry: NewInquiry, photos: NewPhoto[]) {
    const id = crypto.randomUUID();
    const known = await this.knownPhotoPathnames(photos.map((p) => p.blobPathname));
    if (known.size) throw new Error("Fotka už patří k jiné poptávce (unikátní blob_pathname).");
    this.inquiries.set(id, {
      ...inquiry,
      id,
      status: "nova",
      priceNote: null,
      scheduledAt: null,
      deletedAt: null,
      photos: photos.map((p) => ({ ...p })),
    });
    this.events.push({ inquiryId: id, at: inquiry.createdAt, kind: "created", payload: { photos: photos.length } });
    return { id };
  }

  async addEvent(inquiryId: string, kind: EventKind, payload: unknown = null) {
    this.events.push({ inquiryId, at: new Date(), kind, payload });
  }

  async getInquiry(id: string) {
    const r = this.inquiries.get(id);
    return r ? structuredClone(r) : null;
  }

  async listEvents(inquiryId: string) {
    return this.events.filter((e) => e.inquiryId === inquiryId);
  }

  private summary(r: InquiryRecord): InquirySummary {
    const lastOwner = this.events.filter((e) => e.inquiryId === r.id && e.kind.startsWith("mail_owner_")).at(-1);
    return {
      id: r.id, createdAt: r.createdAt, status: r.status, type: r.type, address: r.address, name: r.name,
      contact: r.contact, contactKind: r.contactKind, scheduledAt: r.scheduledAt, photoCount: r.photos.length,
      mailFailed: lastOwner?.kind === "mail_owner_failed",
    };
  }

  async listInquiries(q: InquiryListQuery) {
    const term = q.search?.trim().toLocaleLowerCase("cs");
    const dir = q.oldestFirst ? 1 : -1;
    const all = [...this.inquiries.values()]
      .filter((r) => !r.deletedAt && (!q.status || r.status === q.status))
      .filter((r) => !term || [r.name, r.address, r.contact].some((v) => v?.toLocaleLowerCase("cs").includes(term)))
      .sort((a, b) => dir * (a.createdAt.getTime() - b.createdAt.getTime()));
    const items = all.slice(q.offset, q.offset + q.limit).map((r) => this.summary(r));
    return { items: structuredClone(items), total: all.length };
  }

  async upcomingScheduled(from: Date, limit: number) {
    const items = [...this.inquiries.values()]
      .filter((r) => !r.deletedAt && r.status === "termin" && r.scheduledAt && r.scheduledAt >= from)
      .sort((a, b) => a.scheduledAt!.getTime() - b.scheduledAt!.getTime())
      .slice(0, limit).map((r) => this.summary(r));
    return structuredClone(items);
  }

  async createdSince(since: Date) {
    return [...this.inquiries.values()].filter((r) => !r.deletedAt && r.createdAt >= since).map((r) => new Date(r.createdAt));
  }

  async countStatusChanges(to: InquiryStatus, since: Date) {
    const ids = new Set(this.events
      .filter((e) => e.kind === "status_changed" && e.at >= since && (e.payload as { to?: string } | null)?.to === to)
      .map((e) => e.inquiryId));
    return ids.size;
  }

  async countByStatus() {
    const out = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<InquiryStatus, number>;
    for (const r of this.inquiries.values()) if (!r.deletedAt) out[r.status]++;
    return out;
  }

  async patchInquiry(id: string, patch: InquiryPatch, author: string) {
    const r = this.inquiries.get(id);
    if (!r) return;
    const now = new Date();
    if (patch.status && patch.status !== r.status) {
      this.events.push({ inquiryId: id, at: now, kind: "status_changed", payload: { from: r.status, to: patch.status, by: author } });
      r.status = patch.status;
    }
    if (patch.retentionUntil) r.retentionUntil = patch.retentionUntil;
    const fields: string[] = [];
    if (patch.priceNote !== undefined && patch.priceNote !== r.priceNote) { r.priceNote = patch.priceNote; fields.push("price_note"); }
    if (patch.scheduledAt !== undefined && (patch.scheduledAt?.getTime() ?? null) !== (r.scheduledAt?.getTime() ?? null)) {
      r.scheduledAt = patch.scheduledAt; fields.push("scheduled_at");
    }
    if (fields.length) this.events.push({ inquiryId: id, at: now, kind: "updated", payload: { fields, by: author } });
  }

  loginTokens = new Map<string, { email: string; expiresAt: Date; usedAt: Date | null; createdAt: Date }>();

  async createLoginToken(tokenHash: string, email: string, expiresAt: Date, now: Date) {
    this.loginTokens.set(tokenHash, { email, expiresAt, usedAt: null, createdAt: now });
  }

  async consumeLoginToken(tokenHash: string, now: Date) {
    const t = this.loginTokens.get(tokenHash);
    if (!t || t.usedAt || t.expiresAt.getTime() <= now.getTime()) return null;
    t.usedAt = now;
    return t.email;
  }

  async pruneLoginTokens(before: Date) {
    for (const [k, t] of this.loginTokens) if (t.expiresAt.getTime() < before.getTime()) this.loginTokens.delete(k);
  }

  async findExpired(now: Date, limit: number) {
    return [...this.inquiries.values()]
      .filter((r) => !r.deletedAt && r.retentionUntil.getTime() < now.getTime())
      .slice(0, limit)
      .map((r) => structuredClone(r));
  }

  async anonymize(id: string, now: Date) {
    const r = this.inquiries.get(id);
    if (!r) return;
    Object.assign(r, {
      address: null, floor: null, name: null, contact: null, note: null,
      ipHash: null, userAgent: null, priceNote: null, sourcePage: null,
      photos: [], deletedAt: now,
    });
  }

  async knownPhotoPathnames(pathnames: string[]) {
    const wanted = new Set(pathnames);
    const found = new Set<string>();
    for (const r of this.inquiries.values()) for (const p of r.photos) if (wanted.has(p.blobPathname)) found.add(p.blobPathname);
    return found;
  }

  async hit(key: string, windowStart: Date) {
    const k = `${key}|${windowStart.toISOString()}`;
    const n = (this.rates.get(k) ?? 0) + 1;
    this.rates.set(k, n);
    return n;
  }

  async prune(before: Date) {
    for (const k of this.rates.keys()) {
      const iso = k.slice(k.lastIndexOf("|") + 1);
      if (new Date(iso).getTime() < before.getTime()) this.rates.delete(k);
    }
  }
}
