/** Drobné HTTP pomocníky pro API routy. */

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export const unavailable = () =>
  json({ ok: false, error: "Služba je dočasně nedostupná. Zkuste to prosím později." }, 503);

export const serverError = () =>
  json({ ok: false, error: "Na serveru se něco pokazilo. Zkuste to prosím znovu." }, 500);

export const tooMany = () =>
  json({ ok: false, error: "Teď toho přišlo moc najednou. Zkuste to prosím za chvíli." }, 429, { "retry-after": "600" });

export function redirect(location: string, status = 303): Response {
  return new Response(null, { status, headers: { location, "cache-control": "no-store" } });
}

/** IP klienta: Astro clientAddress (Vercel), jinak hlavičky proxy. */
export function clientIp(request: Request, getClientAddress?: () => string): string | null {
  try {
    const a = getClientAddress?.();
    if (a) return a;
  } catch { /* některá prostředí clientAddress neumí */ }
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim() || null;
  return request.headers.get("x-real-ip");
}
