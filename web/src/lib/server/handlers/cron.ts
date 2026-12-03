/** GET /api/cron/retence – denní retenční job (Vercel Cron, Authorization: Bearer CRON_SECRET). */
import { runRetention } from "../retention";
import { checkBearer } from "../security";
import { json, unavailable } from "../http";
import type { HandlerCtx } from "./poptavka";

export async function handleRetentionCron(request: Request, ctx: HandlerCtx): Promise<Response> {
  const services = ctx.services;
  if (!services) return unavailable();
  if (!services.config.cronSecret) {
    console.error("[retence] CRON_SECRET není nastavený – job neběží.");
    return unavailable();
  }
  if (!checkBearer(request, services.config.cronSecret)) return json({ ok: false }, 401);
  const result = await runRetention(services, services.now());
  console.info("[retence] hotovo", result);
  return json({ ok: result.errors === 0, ...result }, result.errors ? 500 : 200);
}
