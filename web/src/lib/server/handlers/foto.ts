/** GET /api/foto/<pathname>?exp=…&sig=… – podepsaný odkaz na private fotku (pro e-mail majiteli). */
import { ALLOWED_PHOTO_TYPES, PHOTO_PREFIX } from "../../shared/quote-schema";
import { verifyPhotoSignature } from "../security";
import type { HandlerCtx } from "./poptavka";

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export async function handleFoto(request: Request, pathname: string, ctx: HandlerCtx): Promise<Response> {
  const services = ctx.services;
  if (!services) return text("Služba je dočasně nedostupná.", 503);
  if (!pathname.startsWith(PHOTO_PREFIX) || pathname.includes("..")) return text("Fotka nenalezena.", 404);
  const url = new URL(request.url);
  const v = verifyPhotoSignature(pathname, url.searchParams.get("exp"), url.searchParams.get("sig"), services.config.photoLinkSecret, services.now());
  if (v === "invalid") return text("Odkaz není platný.", 403);
  if (v === "expired") return text("Platnost odkazu vypršela.", 410);
  try {
    const obj = await services.storage.get(pathname);
    if (!obj) return text("Fotka nenalezena (mohla být smazána po uplynutí lhůty).", 404);
    const type = (ALLOWED_PHOTO_TYPES as readonly string[]).includes(obj.contentType) ? obj.contentType : "application/octet-stream";
    return new Response(obj.body, {
      status: 200,
      headers: {
        "content-type": type,
        "cache-control": "private, max-age=3600",
        "content-disposition": "inline",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        ...(obj.size ? { "content-length": String(obj.size) } : {}),
      },
    });
  } catch (err) {
    console.error("[foto] stažení selhalo", err);
    return text("Fotku se nepodařilo načíst.", 500);
  }
}
