/** Paměťová DB pro MOCK režim a testy – stejné rozhraní jako reálná (Drizzle). */
import type { Db, EventKind, InquiryEvent, InquiryRecord, InquiryStatus, NewInquiry, NewPhoto } from "../ports";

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

  async updateStatus(id: string, status: InquiryStatus, retentionUntil: Date) {
    const r = this.inquiries.get(id);
    if (!r) return;
    const from = r.status;
    r.status = status;
    r.retentionUntil = retentionUntil;
    this.events.push({ inquiryId: id, at: new Date(), kind: "status_changed", payload: { from, to: status } });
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
