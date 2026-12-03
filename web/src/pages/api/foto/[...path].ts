/** GET /api/foto/<pathname>?exp=…&sig=… – podepsaný odkaz na private fotku. */
import type { APIRoute } from "astro";
import { getServices } from "../../../lib/server/services";
import { handleFoto } from "../../../lib/server/handlers/foto";

export const prerender = false;

export const GET: APIRoute = async ({ request, params }) =>
  handleFoto(request, params.path ?? "", { services: await getServices(), ip: null });
