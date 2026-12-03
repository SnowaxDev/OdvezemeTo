/**
 * GET /api/dev/mock-maily – jen v MOCK režimu (vývoj, testy): e-maily, které by se odeslaly.
 * V reálném režimu (a tedy vždy v produkci) vrací 404.
 */
import type { APIRoute } from "astro";
import { getServices, getMockServices } from "../../../lib/server/services";
import { json } from "../../../lib/server/http";

export const prerender = false;

export const GET: APIRoute = async () => {
  const s = await getServices();
  const mock = getMockServices();
  // nikdy na Vercelu (ani v preview s MOCK_SERVICES=1) – jen lokální vývoj a CI
  if (process.env.VERCEL || !s || s.config.mode !== "mock" || !mock) return new Response("Nenalezeno", { status: 404 });
  return json({ mails: mock.mailer.sent, inquiries: [...mock.db.inquiries.values()] });
};
