/**
 * Middleware: ochrana administrace (/admin/*, /api/admin/*).
 * - bez služeb nebo SESSION_SECRET → 503 (administrace vypnutá)
 * - mutace (POST…) jen ze stejného originu (CSRF)
 * - nepřihlášený: HTML → 303 na /admin/prihlaseni/, API → 401 JSON
 * - odpovědi: no-store, noindex
 * Veřejné stránky (prerender) middleware jen propustí.
 */
import { defineMiddleware } from "astro:middleware";
import { getServices } from "./lib/server/services";
import { adminReady } from "./lib/server/admin/auth";
import { isSameOriginRequest } from "./lib/server/admin/csrf";
import { readCookie, SESSION_COOKIE, verifySessionValue } from "./lib/server/admin/session";

const PUBLIC_ADMIN = ["/admin/prihlaseni", "/admin/overit"];

function adminHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-store");
  out.headers.set("x-robots-tag", "noindex, nofollow");
  out.headers.set("referrer-policy", "same-origin");
  out.headers.set("x-frame-options", "DENY");
  out.headers.set("x-content-type-options", "nosniff");
  return out;
}

const textResponse = (body: string, status: number) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
const jsonResponse = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

export const onRequest = defineMiddleware(async (ctx, next) => {
  const path = ctx.url.pathname;
  const isPage = path === "/admin" || path.startsWith("/admin/");
  const isApi = path === "/api/admin" || path.startsWith("/api/admin/");
  if ((!isPage && !isApi) || ctx.isPrerendered) return next();

  const services = await getServices();
  const ready = adminReady(services);
  if (!services || !ready.ok) {
    console.error("[admin] administrace je vypnutá – chybí konfigurace (SESSION_SECRET, ADMIN_EMAILS nebo služby).");
    return adminHeaders(isApi ? jsonResponse({ ok: false, error: "Administrace je vypnutá." }, 503) : textResponse("Administrace je dočasně vypnutá.", 503));
  }

  const method = ctx.request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && !isSameOriginRequest(ctx.request, ctx.url)) {
    const h = ctx.request.headers;
    console.warn(`[admin] POST ${path} odmítnut kontrolou původu: origin=${h.get("origin") ?? "-"} referer=${(h.get("referer") ?? "-").split("/").slice(0, 3).join("/")} sec-fetch-site=${h.get("sec-fetch-site") ?? "-"} očekáváno=${ctx.url.origin}`);
    return adminHeaders(isApi ? jsonResponse({ ok: false, error: "Požadavek z jiného webu byl odmítnut." }, 403) : textResponse("Požadavek z jiného webu byl odmítnut.", 403));
  }

  const session = verifySessionValue(readCookie(ctx.request, SESSION_COOKIE), ready.secret, ready.emails, services.now());
  if (session) ctx.locals.admin = { email: session.email };
  const isPublic = PUBLIC_ADMIN.some((p) => path === p || path.startsWith(`${p}/`));
  if (!session && !isPublic) {
    if (isApi) return adminHeaders(jsonResponse({ ok: false, error: "Nejste přihlášeni." }, 401));
    return adminHeaders(new Response(null, { status: 303, headers: { location: "/admin/prihlaseni/" } }));
  }
  return adminHeaders(await next());
});
