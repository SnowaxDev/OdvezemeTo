/** POST /api/poptavka – odeslání formuláře „Cena z fotek do 24 hodin“. */
import type { APIRoute } from "astro";
import { getServices } from "../../lib/server/services";
import { clientIp } from "../../lib/server/http";
import { handlePoptavka } from "../../lib/server/handlers/poptavka";

export const prerender = false;

export const POST: APIRoute = async (ctx) =>
  handlePoptavka(ctx.request, { services: await getServices(), ip: clientIp(ctx.request, () => ctx.clientAddress) });
