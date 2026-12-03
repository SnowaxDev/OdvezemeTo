/** /api/upload – nahrávání fotek (viz lib/server/handlers/upload.ts). */
import type { APIRoute } from "astro";
import { getServices } from "../../lib/server/services";
import { clientIp } from "../../lib/server/http";
import { handleUploadDirect, handleUploadInfo, handleUploadToken } from "../../lib/server/handlers/upload";

export const prerender = false;

const ctxOf = async (c: Parameters<APIRoute>[0]) => ({ services: await getServices(), ip: clientIp(c.request, () => c.clientAddress) });

export const GET: APIRoute = async (c) => handleUploadInfo(await ctxOf(c));
export const POST: APIRoute = async (c) => handleUploadToken(c.request, await ctxOf(c));
export const PUT: APIRoute = async (c) => handleUploadDirect(c.request, await ctxOf(c));
