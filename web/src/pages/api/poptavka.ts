/**
 * POST /api/poptavka – formulář „Cena z fotek do 24 hodin“.
 * multipart/form-data → validace → e-mail majiteli (fotky v příloze) + potvrzení zákazníkovi.
 *
 * Proměnné prostředí (Vercel → Settings → Environment Variables):
 *   RESEND_API_KEY        klíč ze služby Resend (odesílání e-mailů)
 *   POPTAVKA_TO           kam chodí poptávky (e-mail majitele, víc adres oddělit čárkou)
 *   POPTAVKA_FROM         odesílatel, např. "OdvezemeTo.cz <poptavky@odvezemeto.cz>" (ověřená doména v Resend)
 *   TURNSTILE_SECRET_KEY  (volitelné) Cloudflare Turnstile; spolu s PUBLIC_TURNSTILE_SITE_KEY
 * Bez RESEND_API_KEY se poptávka v produkci odmítne (aby se tiše neztratila), při vývoji se jen vypíše do konzole.
 */
import type { APIRoute } from "astro";
import { validuj, zkontrolujFotky, emailMajiteli, emailZakaznikovi, predmetMajiteli, druhKontaktu, type Fotka } from "../../lib/poptavka";
import { povolit } from "../../lib/rate-limit";

export const prerender = false;

const env = (k: string): string | undefined => process.env[k] ?? (import.meta.env as Record<string, string | undefined>)[k];

function odpoved(req: Request, status: number, body: { ok: boolean; chyba?: string; chyby?: Record<string, string> }) {
  const chceJson = (req.headers.get("accept") ?? "").includes("application/json");
  if (chceJson) return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
  // Bez JavaScriptu: klasické přesměrování na stránku s výsledkem.
  const cil = body.ok ? "/odeslano" : "/odeslano?chyba=" + encodeURIComponent(body.chyba ?? Object.values(body.chyby ?? {})[0] ?? "Něco se nepovedlo.");
  return new Response(null, { status: 303, headers: { location: cil } });
}

async function overTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = env("TURNSTILE_SECRET_KEY");
  if (!secret) return true;
  if (!token) return false;
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: token, remoteip: ip }),
  }).catch(() => null);
  if (!r?.ok) return false;
  const j = (await r.json().catch(() => ({}))) as { success?: boolean };
  return j.success === true;
}

const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");

async function posliEmail(msg: Record<string, unknown>): Promise<boolean> {
  const r = await fetch(env("RESEND_API_URL") ?? "https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" },
    body: JSON.stringify(msg),
  }).catch((e) => { console.error("[poptavka] resend síť", e); return null; });
  if (!r?.ok) console.error("[poptavka] resend chyba", r?.status, await r?.text().catch(() => ""));
  return !!r?.ok;
}

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || clientAddress || "?";
  if (import.meta.env.PROD && !povolit(ip)) return odpoved(request, 429, { ok: false, chyba: "Odeslali jste toho teď hodně najednou. Zkuste to prosím za chvíli." });

  let fd: FormData;
  try {
    fd = await request.formData();
  } catch {
    return odpoved(request, 400, { ok: false, chyba: "Formulář se nepodařilo přečíst. Zkuste to prosím znovu, případně s menším počtem fotek." });
  }

  // Honeypot: pole „web“ vidí jen roboti. Tváříme se, že je vše v pořádku.
  if (String(fd.get("web") ?? "").trim()) return odpoved(request, 200, { ok: true });

  if (!(await overTurnstile(String(fd.get("cf-turnstile-response") ?? ""), ip)))
    return odpoved(request, 400, { ok: false, chyba: "Ověření, že nejste robot, se nepovedlo. Obnovte prosím stránku a zkuste to znovu." });

  const pole: Record<string, string> = {};
  for (const k of ["typ", "adresa", "patro", "jmeno", "kontakt", "poznamka", "souhlas", "zdroj"]) {
    const v = fd.get(k);
    if (typeof v === "string") pole[k] = v;
  }
  const v = validuj(pole);
  if (!v.ok) return odpoved(request, 422, { ok: false, chyby: v.chyby });

  const soubory = fd.getAll("fotky").filter((f): f is File => typeof f !== "string" && f.size > 0);
  const chybaFotek = zkontrolujFotky(soubory);
  if (chybaFotek) return odpoved(request, 422, { ok: false, chyby: { fotky: chybaFotek } });
  const fotky: Fotka[] = await Promise.all(
    soubory.map(async (f) => ({ name: f.name, type: f.type, size: f.size, data: new Uint8Array(await f.arrayBuffer()) })),
  );

  const p = v.poptavka;
  const majitel = emailMajiteli(p, fotky.length);

  if (!env("RESEND_API_KEY")) {
    if (import.meta.env.PROD) {
      console.error("[poptavka] chybí RESEND_API_KEY – poptávka nebyla doručena", { adresa: p.adresa, kontakt: p.kontakt });
      return odpoved(request, 503, { ok: false, chyba: "Formulář je dočasně mimo provoz. Zkuste to prosím později." });
    }
    console.log("[poptavka] DEV – e-mail by odešel:\n" + majitel.text + `\n(${fotky.length} fotek)`);
    return odpoved(request, 200, { ok: true });
  }

  const komu = (env("POPTAVKA_TO") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const od = env("POPTAVKA_FROM") ?? "OdvezemeTo.cz <onboarding@resend.dev>";
  if (!komu.length) {
    console.error("[poptavka] chybí POPTAVKA_TO");
    return odpoved(request, 503, { ok: false, chyba: "Formulář je dočasně mimo provoz. Zkuste to prosím později." });
  }

  const jeEmail = druhKontaktu(p.kontakt) === "email";
  const ok = await posliEmail({
    from: od,
    to: komu,
    subject: predmetMajiteli(p),
    html: majitel.html,
    text: majitel.text,
    ...(jeEmail ? { reply_to: p.kontakt.trim() } : {}),
    attachments: fotky.map((f, i) => ({ filename: `fotka-${i + 1}-${f.name}`.replace(/[^\w.\-]+/g, "_").slice(0, 80), content: b64(f.data) })),
  });
  if (!ok) return odpoved(request, 502, { ok: false, chyba: "Poptávku se nepodařilo odeslat. Zkuste to prosím znovu za chvíli." });

  if (jeEmail) {
    const z = emailZakaznikovi(p);
    // Potvrzení je bonus – když selže, poptávka už je doručená majiteli.
    await posliEmail({ from: od, to: [p.kontakt.trim()], subject: z.predmet, html: z.html, text: z.text, reply_to: komu[0] });
  }
  return odpoved(request, 200, { ok: true });
};

export const ALL: APIRoute = () => new Response("Method Not Allowed", { status: 405, headers: { allow: "POST" } });
