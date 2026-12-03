/**
 * Porty (rozhraní) serverových služeb. Každý port má reálnou implementaci
 * (Neon/Drizzle, Vercel Blob, Resend) a mock implementaci (paměť) pro vývoj a testy.
 */
import type { ContactKind, InquiryType } from "../shared/quote-schema";

export type InquiryStatus = "nova" | "naceneno" | "termin" | "hotovo" | "zruseno";

export type EventKind =
  | "created"
  | "mail_owner_sent" | "mail_owner_failed"
  | "mail_customer_sent" | "mail_customer_failed"
  | "status_changed"
  | "deleted_by_retention";

export interface NewInquiry {
  type: InquiryType | null;
  address: string;
  floor: string | null;
  name: string;
  contact: string;
  contactKind: ContactKind;
  note: string | null;
  consentAt: Date;
  consentTextVersion: string;
  sourcePage: string | null;
  ipHash: string | null;
  userAgent: string | null;
  createdAt: Date;
  retentionUntil: Date;
}

export interface NewPhoto { blobPathname: string; size: number; width: number | null; height: number | null }

export interface InquiryRecord extends Omit<NewInquiry, "address" | "name" | "contact" | "contactKind"> {
  id: string;
  status: InquiryStatus;
  address: string | null;
  name: string | null;
  contact: string | null;
  contactKind: ContactKind | null;
  priceNote: string | null;
  scheduledAt: Date | null;
  deletedAt: Date | null;
  photos: NewPhoto[];
}

export interface InquiryEvent { inquiryId: string; at: Date; kind: EventKind; payload: unknown }

export interface InquiryRepo {
  /** Uloží poptávku, fotky a událost „created“ najednou. */
  createInquiry(inquiry: NewInquiry, photos: NewPhoto[]): Promise<{ id: string }>;
  addEvent(inquiryId: string, kind: EventKind, payload?: unknown): Promise<void>;
  getInquiry(id: string): Promise<InquiryRecord | null>;
  listEvents(inquiryId: string): Promise<InquiryEvent[]>;
  /** Změna stavu včetně přepočtu retence (pro budoucí administraci). */
  updateStatus(id: string, status: InquiryStatus, retentionUntil: Date): Promise<void>;
  /** Poptávky s prošlou retencí, které ještě nejsou anonymizované. */
  findExpired(now: Date, limit: number): Promise<InquiryRecord[]>;
  /** Smaže řádky fotek a vynuluje osobní údaje; nastaví deleted_at. */
  anonymize(id: string, now: Date): Promise<void>;
  /** Které z daných cest fotek patří k nějaké poptávce. */
  knownPhotoPathnames(pathnames: string[]): Promise<Set<string>>;
}

export interface RateLimiter {
  /** Zvýší čítač pro klíč v okně a vrátí nový stav. */
  hit(key: string, windowStart: Date): Promise<number>;
  prune(before: Date): Promise<void>;
}

export interface Db extends InquiryRepo, RateLimiter {}

export interface StoredObject { pathname: string; size: number; contentType: string; uploadedAt: Date }

export interface Storage {
  head(pathname: string): Promise<StoredObject | null>;
  get(pathname: string): Promise<(StoredObject & { body: ReadableStream<Uint8Array> }) | null>;
  put(pathname: string, body: Uint8Array | ArrayBuffer | Blob, contentType: string): Promise<StoredObject>;
  delete(pathnames: string[]): Promise<void>;
  list(prefix: string, cursor?: string): Promise<{ objects: StoredObject[]; cursor?: string; hasMore: boolean }>;
}

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** k rozlišení v auditu a v testech */
  tag: "owner" | "customer";
}

export interface Mailer {
  send(msg: MailMessage): Promise<{ id: string }>;
}
