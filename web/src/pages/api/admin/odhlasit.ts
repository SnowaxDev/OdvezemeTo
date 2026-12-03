/** POST /api/admin/odhlasit – smaže session cookie (middleware hlídá přihlášení a origin). */
import type { APIRoute } from "astro";
import { clearSessionCookieHeader } from "../../../lib/server/admin/session";

export const prerender = false;

export const POST: APIRoute = ({ url }) =>
  new Response(null, { status: 303, headers: { location: "/admin/prihlaseni/?odhlaseno=1", "set-cookie": clearSessionCookieHeader(url) } });
