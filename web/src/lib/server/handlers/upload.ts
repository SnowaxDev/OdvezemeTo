/**
 * /api/upload – nahrávání fotek z prohlížeče.
 *
 * GET  → { mode: "blob" | "direct", maxPhotos, maxBytes, types }
 *        „blob“ = reálný režim: klient si vyžádá token a nahraje fotku přímo do Vercel Blob.
 *        „direct“ = MOCK režim: klient pošle fotku sem (PUT).
 * POST (JSON, jen „blob“) → vydání klientského tokenu přes handleUpload (@vercel/blob/client).
 *        Token je omezený na cestu poptavky/<draftId>/…, typy obrázků a 10 MB; rate limit 30/h/IP.
 * PUT  ?pathname=…&draftId=… (jen „direct“) → uloží tělo požadavku, vrátí { ok, pathname, size }.
 */
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { ALLOWED_PHOTO_TYPES, LIMITS, MESSAGES, isDraftId, isPhotoPathForDraft } from "../../shared/quote-schema";
import type { Services } from "../services";
import { checkRateLimit, hashIp } from "../security";
import { json, serverError, tooMany, unavailable } from "../http";
import type { HandlerCtx } from "./poptavka";

class UploadRejected extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function handleUploadInfo(ctx: HandlerCtx): Response {
  if (!ctx.services) return unavailable();
  return json({
    mode: ctx.services.config.mode === "real" ? "blob" : "direct",
    maxPhotos: LIMITS.maxPhotos,
    maxBytes: LIMITS.maxPhotoBytes,
    types: ALLOWED_PHOTO_TYPES,
  });
}

async function rateLimitUpload(services: Services, ip: string | null) {
  const ipHash = ip ? hashIp(ip, services.config.ipHashSalt) : "neznama-ip";
  const rl = await checkRateLimit(services.db, "upload", ipHash, services.now(), services.config.rateLimitScale);
  if (!rl.allowed) throw new UploadRejected(429, "rate");
}

/** POST: vydání tokenu pro klientský upload do Vercel Blob. */
export async function handleUploadToken(request: Request, ctx: HandlerCtx): Promise<Response> {
  const services = ctx.services;
  if (!services) return unavailable();
  if (services.config.mode !== "real") return json({ ok: false, error: "V tomto režimu se fotky nahrávají přes PUT." }, 400);
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return json({ ok: false, error: "Neplatný požadavek." }, 400);
  }
  try {
    const result = await handleUpload({
      body,
      request,
      token: services.config.blobToken,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let draftId: unknown;
        try { draftId = JSON.parse(clientPayload ?? "{}").draftId; } catch { draftId = null; }
        if (!isDraftId(draftId) || !isPhotoPathForDraft(pathname, draftId)) throw new UploadRejected(400, MESSAGES.fotkyInvalid);
        await rateLimitUpload(services, ctx.ip);
        return {
          allowedContentTypes: [...ALLOWED_PHOTO_TYPES],
          maximumSizeInBytes: LIMITS.maxPhotoBytes,
          addRandomSuffix: false,
          allowOverwrite: false,
          validUntil: services.now().getTime() + 10 * 60 * 1000,
        };
      },
    });
    return json(result);
  } catch (err) {
    if (err instanceof UploadRejected) return err.status === 429 ? tooMany() : json({ ok: false, error: err.message }, err.status);
    console.error("[upload] vydání tokenu selhalo", err);
    return serverError();
  }
}

/** PUT: přímé nahrání (MOCK režim). */
export async function handleUploadDirect(request: Request, ctx: HandlerCtx): Promise<Response> {
  const services = ctx.services;
  if (!services) return unavailable();
  if (services.config.mode === "real") return json({ ok: false, error: "Fotky se nahrávají přímo do úložiště." }, 405);
  const url = new URL(request.url);
  const draftId = url.searchParams.get("draftId") ?? "";
  const pathname = url.searchParams.get("pathname") ?? "";
  const type = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!isPhotoPathForDraft(pathname, draftId)) return json({ ok: false, error: MESSAGES.fotkyInvalid }, 400);
  if (!(ALLOWED_PHOTO_TYPES as readonly string[]).includes(type)) return json({ ok: false, error: MESSAGES.fotkaBadType }, 415);
  if (Number(request.headers.get("content-length") ?? "0") > LIMITS.maxPhotoBytes) return json({ ok: false, error: MESSAGES.fotkaTooBig }, 413);
  try {
    await rateLimitUpload(services, ctx.ip);
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.byteLength === 0) return json({ ok: false, error: MESSAGES.fotkyInvalid }, 400);
    if (data.byteLength > LIMITS.maxPhotoBytes) return json({ ok: false, error: MESSAGES.fotkaTooBig }, 413);
    if (await services.storage.head(pathname)) return json({ ok: false, error: MESSAGES.fotkyInvalid }, 409);
    const stored = await services.storage.put(pathname, data, type);
    return json({ ok: true, pathname: stored.pathname, size: stored.size });
  } catch (err) {
    if (err instanceof UploadRejected) return tooMany();
    console.error("[upload] přímé nahrání selhalo", err);
    return serverError();
  }
}
