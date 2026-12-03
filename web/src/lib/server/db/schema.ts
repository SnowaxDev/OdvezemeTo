/**
 * Databázové schéma (Postgres / Neon, Drizzle ORM).
 * Migrace: `npm run db:generate` → web/db/migrations, `npm run db:migrate`.
 */
import { sql } from "drizzle-orm";
import {
  pgTable, pgEnum, uuid, text, timestamp, integer, bigserial, jsonb, primaryKey, index,
} from "drizzle-orm/pg-core";

export const inquiryStatus = pgEnum("inquiry_status", ["nova", "naceneno", "termin", "hotovo", "zruseno"]);
export const contactKind = pgEnum("contact_kind", ["email", "phone"]);

export const inquiries = pgTable("inquiries", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  status: inquiryStatus("status").notNull().default("nova"),
  type: text("type"),
  /* osobní údaje – po uplynutí retence se vynulují (anonymizace) */
  address: text("address"),
  floor: text("floor"),
  name: text("name"),
  contact: text("contact"),
  contactKind: contactKind("contact_kind"),
  note: text("note"),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  consentTextVersion: text("consent_text_version"),
  sourcePage: text("source_page"),
  ipHash: text("ip_hash"),
  userAgent: text("user_agent"),
  priceNote: text("price_note"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  retentionUntil: timestamp("retention_until", { withTimezone: true }).notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("inquiries_retention_idx").on(t.retentionUntil),
  index("inquiries_created_idx").on(t.createdAt),
]);

export const inquiryPhotos = pgTable("inquiry_photos", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  inquiryId: uuid("inquiry_id").notNull().references(() => inquiries.id, { onDelete: "cascade" }),
  blobPathname: text("blob_pathname").notNull().unique(),
  size: integer("size").notNull(),
  width: integer("width"),
  height: integer("height"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("inquiry_photos_inquiry_idx").on(t.inquiryId)]);

export const inquiryEvents = pgTable("inquiry_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  inquiryId: uuid("inquiry_id").notNull().references(() => inquiries.id, { onDelete: "cascade" }),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  kind: text("kind").notNull(),
  payload: jsonb("payload"),
}, (t) => [index("inquiry_events_inquiry_idx").on(t.inquiryId)]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.windowStart] })]);

/** Jednorázové přihlašovací odkazy do administrace (v DB jen SHA-256 hash tokenu). */
export const adminLoginTokens = pgTable("admin_login_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("admin_login_tokens_expires_idx").on(t.expiresAt)]);
