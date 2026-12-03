/** GET /api/cron/retence – denní mazání podle retence (Vercel Cron). */
import type { APIRoute } from "astro";
import { getServices } from "../../../lib/server/services";
import { handleRetentionCron } from "../../../lib/server/handlers/cron";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => handleRetentionCron(request, { services: await getServices(), ip: null });
