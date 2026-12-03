/**
 * Sdílené schéma formuláře „Cena z fotek do 24 hodin“.
 * Importuje ho server (API /api/poptavka) i klient (src/scripts/quote-form.js).
 * Používáme `zod/mini`, aby byl klientský bundle co nejmenší.
 */
import * as z from "zod/mini";

/* ---------- konstanty ---------- */

export const INQUIRY_TYPES = ["byt", "dum", "sklep", "pozustalost", "firma", "jine"] as const;
export type InquiryType = (typeof INQUIRY_TYPES)[number];

export const TYPE_LABELS: Record<InquiryType, string> = {
  byt: "Byt",
  dum: "Dům",
  sklep: "Sklep / garáž / půda",
  pozustalost: "Byt po blízkém",
  firma: "Firma / SVJ",
  jine: "Něco jiného",
};

export const LIMITS = {
  maxPhotos: 15,
  maxPhotoBytes: 10 * 1024 * 1024,
  /** no-JS fallback (multipart přes Vercel funkci, limit těla ~4,5 MB) */
  maxPhotosNoJs: 3,
  maxTotalBytesNoJs: 4 * 1024 * 1024,
  address: 200,
  name: 120,
  floor: 120,
  note: 3000,
  contact: 254,
  /** odeslání rychlejší než tohle = bot */
  minFillMs: 3000,
  /** delší strana fotky po zmenšení v prohlížeči */
  maxImageSide: 2000,
  jpegQuality: 0.8,
} as const;

export const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;
export const PHOTO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** Verze textu souhlasu – měň při každé změně textu u zaškrtávátka nebo GDPR stránky. */
export const CONSENT_TEXT_VERSION = "2026-12-v1";

/** Hlášky – texty pro „povinné“ odpovídají spanům `.err` v QuoteForm.astro. */
export const MESSAGES = {
  typ: "Vyberte prosím, co potřebujete vyklidit.",
  adresaRequired: "Napište prosím, kde to je – stačí obec.",
  adresaLong: `Adresa je moc dlouhá – stačí obec a ulice (max. ${LIMITS.address} znaků).`,
  patroLong: `Tohle pole je moc dlouhé (max. ${LIMITS.floor} znaků).`,
  jmenoRequired: "Jak Vás máme oslovit?",
  jmenoLong: `Jméno je moc dlouhé (max. ${LIMITS.name} znaků).`,
  kontaktRequired: "Bez kontaktu Vám cenu nepošleme.",
  kontaktInvalid: "Napište prosím telefon (9 číslic, třeba s +420) nebo e-mail ve tvaru jmeno@domena.cz.",
  poznamkaLong: `Poznámka je moc dlouhá (max. ${LIMITS.note} znaků).`,
  souhlas: "Bez souhlasu Vám cenu poslat nemůžeme.",
  fotkyTooMany: `Najednou můžete poslat nejvýš ${LIMITS.maxPhotos} fotek.`,
  fotkyInvalid: "Některou z fotek se nepodařilo ověřit. Zkuste ji prosím odebrat a nahrát znovu.",
  fotkaTooBig: "Fotka je moc velká (max. 10 MB).",
  fotkaBadType: "Tenhle formát neumíme. Pošlete prosím fotku jako JPG, PNG, WEBP nebo HEIC.",
  fotkyNoJs: `Bez JavaScriptu můžete poslat nejvýš ${LIMITS.maxPhotosNoJs} fotky do 4 MB celkem.`,
  turnstile: "Ověření, že nejste robot, se nepovedlo. Zkuste to prosím znovu.",
  draft: "Formulář je potřeba načíst znovu. Obnovte prosím stránku.",
} as const;

/* ---------- kontakt: e-mail, nebo telefon ---------- */

export type ContactKind = "email" | "phone";
export interface ParsedContact { kind: ContactKind; value: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

/** Rozpozná e-mail nebo CZ/SK telefon a vrátí normalizovanou hodnotu (null = neplatné). */
export function parseContact(raw: string): ParsedContact | null {
  const v = (raw ?? "").trim();
  if (!v || v.length > LIMITS.contact) return null;
  if (v.includes("@")) {
    return EMAIL_RE.test(v) ? { kind: "email", value: v.toLowerCase() } : null;
  }
  const digits = v.replace(/[\s\-./()]/g, "");
  let cc: string | null = null;
  let nsn: string | null = null;
  let m: RegExpMatchArray | null;
  if ((m = digits.match(/^(?:\+|00)(420|421)(\d{9})$/))) { cc = m[1]; nsn = m[2]; }
  else if ((m = digits.match(/^0(\d{9})$/))) { cc = "421"; nsn = m[1]; } // SK s národní nulou (0905…)
  else if ((m = digits.match(/^([1-9]\d{8})$/))) { cc = "420"; nsn = m[1]; }
  if (!cc || !nsn) return null;
  return { kind: "phone", value: `+${cc} ${nsn.slice(0, 3)} ${nsn.slice(3, 6)} ${nsn.slice(6)}` };
}

/* ---------- fotky ---------- */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isDraftId = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

export const PHOTO_PREFIX = "poptavky/";
export const draftPrefix = (draftId: string) => `${PHOTO_PREFIX}${draftId.toLowerCase()}/`;

/** Platná cesta fotky: poptavky/<draftId>/<náhodný-název>.<přípona> */
export function isPhotoPathForDraft(pathname: string, draftId: string): boolean {
  if (typeof pathname !== "string" || !isDraftId(draftId)) return false;
  const prefix = draftPrefix(draftId);
  if (!pathname.startsWith(prefix)) return false;
  return /^[a-z0-9-]{8,64}\.(jpg|png|webp|heic|heif)$/.test(pathname.slice(prefix.length));
}

/* ---------- schéma polí ---------- */

const optText = (max: number, msg: string) =>
  z.optional(z.string().check(z.trim(), z.maxLength(max, msg)));

export const fieldSchemas = {
  typ: z.optional(z.enum(INQUIRY_TYPES, MESSAGES.typ)),
  adresa: z.string(MESSAGES.adresaRequired).check(
    z.trim(),
    z.minLength(2, { error: MESSAGES.adresaRequired, abort: true }),
    z.maxLength(LIMITS.address, MESSAGES.adresaLong),
  ),
  patro: optText(LIMITS.floor, MESSAGES.patroLong),
  jmeno: z.string(MESSAGES.jmenoRequired).check(
    z.trim(),
    z.minLength(1, { error: MESSAGES.jmenoRequired, abort: true }),
    z.maxLength(LIMITS.name, MESSAGES.jmenoLong),
  ),
  kontakt: z.string(MESSAGES.kontaktRequired).check(
    z.trim(),
    z.minLength(1, { error: MESSAGES.kontaktRequired, abort: true }),
    z.refine((v) => parseContact(v) !== null, MESSAGES.kontaktInvalid),
  ),
  poznamka: optText(LIMITS.note, MESSAGES.poznamkaLong),
  souhlas: z.literal(true, MESSAGES.souhlas),
} as const;

export type QuoteFieldName = keyof typeof fieldSchemas;

export const photoSchema = z.object({
  pathname: z.string().check(z.maxLength(200)),
  size: z.number().check(z.int(), z.positive(), z.lte(LIMITS.maxPhotoBytes)),
  width: z.optional(z.number().check(z.int(), z.positive(), z.lte(20000))),
  height: z.optional(z.number().check(z.int(), z.positive(), z.lte(20000))),
});
export type PhotoInput = z.infer<typeof photoSchema>;

export const quotePayloadSchema = z.object({
  ...fieldSchemas,
  draftId: z.string(MESSAGES.draft).check(z.regex(UUID_RE, MESSAGES.draft)),
  photos: z._default(
    z.array(photoSchema, MESSAGES.fotkyInvalid).check(z.maxLength(LIMITS.maxPhotos, MESSAGES.fotkyTooMany)),
    [],
  ),
  sourcePage: z.optional(z.string().check(z.maxLength(200))),
  /* antispam – kontroluje se zvlášť, tady jen typ */
  website: z.optional(z.string()),
  elapsedMs: z.optional(z.number()),
  turnstileToken: z.optional(z.string().check(z.maxLength(4096))),
});
export type QuotePayload = z.infer<typeof quotePayloadSchema>;

export type FieldErrors = Partial<Record<QuoteFieldName | "fotky" | "draftId" | "turnstile", string>>;

/** Validace jednoho pole na klientu; vrací hlášku, nebo null. */
export function validateField(name: QuoteFieldName, value: unknown): string | null {
  const schema = fieldSchemas[name];
  if (!schema) return null;
  const v = name === "typ" && value === "" ? undefined : value;
  const r = schema.safeParse(v);
  return r.success ? null : (r.error.issues[0]?.message ?? null);
}

/** Validace celého payloadu (server). Chyby mapuje na názvy polí formuláře. */
export function parseQuotePayload(input: unknown):
  | { ok: true; data: QuotePayload & { contact: ParsedContact } }
  | { ok: false; errors: FieldErrors } {
  const raw = (input && typeof input === "object" ? { ...(input as Record<string, unknown>) } : {}) as Record<string, unknown>;
  if (raw.typ === "" || raw.typ === null) delete raw.typ;
  const r = quotePayloadSchema.safeParse(raw);
  if (!r.success) {
    const errors: FieldErrors = {};
    for (const issue of r.error.issues) {
      let key = String(issue.path[0] ?? "");
      if (key === "photos") key = "fotky";
      if (!key || key === "website" || key === "elapsedMs" || key === "sourcePage") continue;
      if (key === "turnstileToken") key = "turnstile";
      if (!(key in errors)) (errors as Record<string, string>)[key] = issue.message;
    }
    if (Object.keys(errors).length === 0) errors.draftId = MESSAGES.draft;
    return { ok: false, errors };
  }
  const contact = parseContact(r.data.kontakt)!;
  return { ok: true, data: { ...r.data, contact } };
}
