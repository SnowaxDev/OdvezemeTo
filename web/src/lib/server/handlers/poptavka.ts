/**
 * POST /api/poptavka
 * - application/json (formulář s JS; fotky už jsou v úložišti) → JSON odpověď
 * - multipart/form-data (no-JS fallback; max. 3 fotky, celkem ≤ 4 MB) → 303 přesměrování
 */
import {
  ALLOWED_PHOTO_TYPES, LIMITS, MESSAGES, PHOTO_EXT,
  isPhotoPathForDraft, draftPrefix, parseQuotePayload, type FieldErrors,
} from "../../shared/quote-schema";
import type { NewPhoto } from "../ports";
import type { Services } from "../services";
import { submitInquiry } from "../inquiry";
import { checkRateLimit, hashIp, verifyTurnstile } from "../security";
import { json, redirect, serverError, tooMany, unavailable } from "../http";

export interface HandlerCtx { services: Services | null; ip: string | null }

const MAX_JSON_BYTES = 64 * 1024;

/** Kam no-JS fallback přesměruje. */
export const NOJS_REDIRECT = {
  ok: "/kontakt/?odeslano=1#cena-z-fotek",
  invalid: "/kontakt/?chyba=1#cena-z-fotek",
  photos: "/kontakt/?chyba=fotky#cena-z-fotek",
  limit: "/kontakt/?chyba=limit#cena-z-fotek",
  server: "/kontakt/?chyba=server#cena-z-fotek",
} as const;

const fakeOk = () => json({ ok: true, id: crypto.randomUUID() });

function userAgent(req: Request) {
  const ua = req.headers.get("user-agent");
  return ua ? ua.slice(0, 300) : null;
}

function sourceFromReferer(req: Request): string | null {
  const ref = req.headers.get("referer");
  if (!ref) return null;
  try {
    const u = new URL(ref);
    return u.origin === new URL(req.url).origin ? u.pathname.slice(0, 200) : null;
  } catch { return null; }
}

function cleanSourcePage(v: string | undefined): string | null {
  return v && v.startsWith("/") ? v.slice(0, 200) : null;
}

export async function handlePoptavka(request: Request, ctx: HandlerCtx): Promise<Response> {
  const ct = (request.headers.get("content-type") ?? "").toLowerCase();
  const isJson = ct.includes("application/json");
  if (!ctx.services) return isJson ? unavailable() : redirect(NOJS_REDIRECT.server);
  try {
    return isJson ? await handleJson(request, ctx.services, ctx.ip) : await handleForm(request, ctx.services, ctx.ip);
  } catch (err) {
    console.error("[poptávka] neočekávaná chyba", err);
    return isJson ? serverError() : redirect(NOJS_REDIRECT.server);
  }
}

/* ---------- JSON (formulář s JavaScriptem) ---------- */

async function handleJson(request: Request, services: Services, ip: string | null): Promise<Response> {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > MAX_JSON_BYTES) return json({ ok: false, errors: { poznamka: MESSAGES.poznamkaLong } }, 413);
  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > MAX_JSON_BYTES) return json({ ok: false, errors: { poznamka: MESSAGES.poznamkaLong } }, 413);
    body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not object");
  } catch {
    return json({ ok: false, errors: { draftId: MESSAGES.draft } }, 400);
  }

  /* antispam: honeypot a příliš rychlé odeslání → tichý „úspěch“ */
  if (typeof body.website === "string" && body.website.trim() !== "") return fakeOk();
  if (typeof body.elapsedMs !== "number" || body.elapsedMs < LIMITS.minFillMs) return fakeOk();

  const parsed = parseQuotePayload(body);
  if (!parsed.ok) return json({ ok: false, errors: parsed.errors }, 400);
  const data = parsed.data;

  /* fotky musí patřit k tomuto rozpracovanému formuláři */
  const seen = new Set<string>();
  for (const p of data.photos) {
    if (!isPhotoPathForDraft(p.pathname, data.draftId) || seen.has(p.pathname)) {
      return json({ ok: false, errors: { fotky: MESSAGES.fotkyInvalid } }, 400);
    }
    seen.add(p.pathname);
  }

  if (services.config.turnstile) {
    const ok = await verifyTurnstile(services.config.turnstile.secretKey, data.turnstileToken, ip, services.fetch);
    if (!ok) return json({ ok: false, errors: { turnstile: MESSAGES.turnstile } }, 400);
  }

  const ipHash = ip ? hashIp(ip, services.config.ipHashSalt) : null;
  const rl = await checkRateLimit(services.db, "poptavka", ipHash ?? "neznama-ip", services.now());
  if (!rl.allowed) return tooMany();

  /* existence v úložišti + skutečná velikost; fotka nesmí patřit k jiné poptávce */
  const photos: NewPhoto[] = [];
  for (const p of data.photos) {
    const h = await services.storage.head(p.pathname);
    if (!h || h.size > LIMITS.maxPhotoBytes) return json({ ok: false, errors: { fotky: MESSAGES.fotkyInvalid } }, 400);
    photos.push({ blobPathname: p.pathname, size: h.size, width: p.width ?? null, height: p.height ?? null });
  }
  if (photos.length) {
    const used = await services.db.knownPhotoPathnames(photos.map((p) => p.blobPathname));
    if (used.size) return json({ ok: false, errors: { fotky: MESSAGES.fotkyInvalid } }, 400);
  }

  const { id } = await submitInquiry(services, data, photos, {
    ipHash, userAgent: userAgent(request), sourcePage: cleanSourcePage(data.sourcePage), origin: new URL(request.url).origin,
  });
  return json({ ok: true, id });
}

/* ---------- multipart (no-JS fallback) ---------- */

async function handleForm(request: Request, services: Services, ip: string | null): Promise<Response> {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > LIMITS.maxTotalBytesNoJs + 256 * 1024) return redirect(NOJS_REDIRECT.photos);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return redirect(NOJS_REDIRECT.invalid);
  }
  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : undefined;
  };

  if ((str("website") ?? "").trim() !== "") return redirect(NOJS_REDIRECT.ok);
  const elapsed = str("elapsedMs");
  if (elapsed !== undefined && Number(elapsed) < LIMITS.minFillMs) return redirect(NOJS_REDIRECT.ok);

  const files = form.getAll("fotky").filter((f): f is File => typeof f !== "string" && f.size > 0);
  const total = files.reduce((s, f) => s + f.size, 0);
  if (files.length > LIMITS.maxPhotosNoJs || total > LIMITS.maxTotalBytesNoJs) return redirect(NOJS_REDIRECT.photos);
  if (files.some((f) => !(ALLOWED_PHOTO_TYPES as readonly string[]).includes(f.type))) return redirect(NOJS_REDIRECT.photos);

  const draftId = crypto.randomUUID();
  const parsed = parseQuotePayload({
    typ: str("typ"),
    adresa: str("adresa") ?? "",
    patro: str("patro"),
    jmeno: str("jmeno") ?? "",
    kontakt: str("kontakt") ?? "",
    poznamka: str("poznamka"),
    souhlas: form.get("souhlas") !== null,
    draftId,
    photos: [],
    turnstileToken: str("cf-turnstile-response"),
  });
  if (!parsed.ok) return redirect(errorsRedirect(parsed.errors));

  if (services.config.turnstile) {
    const ok = await verifyTurnstile(services.config.turnstile.secretKey, parsed.data.turnstileToken, ip, services.fetch);
    if (!ok) return redirect(NOJS_REDIRECT.invalid);
  }

  const ipHash = ip ? hashIp(ip, services.config.ipHashSalt) : null;
  const rl = await checkRateLimit(services.db, "poptavka", ipHash ?? "neznama-ip", services.now());
  if (!rl.allowed) return redirect(NOJS_REDIRECT.limit);

  const photos: NewPhoto[] = [];
  for (const f of files) {
    const pathname = `${draftPrefix(draftId)}${crypto.randomUUID()}.${PHOTO_EXT[f.type]}`;
    const stored = await services.storage.put(pathname, new Uint8Array(await f.arrayBuffer()), f.type);
    photos.push({ blobPathname: pathname, size: stored.size, width: null, height: null });
  }

  await submitInquiry(services, parsed.data, photos, {
    ipHash, userAgent: userAgent(request), sourcePage: sourceFromReferer(request), origin: new URL(request.url).origin,
  });
  return redirect(NOJS_REDIRECT.ok);
}

function errorsRedirect(errors: FieldErrors): string {
  return errors.fotky ? NOJS_REDIRECT.photos : NOJS_REDIRECT.invalid;
}
