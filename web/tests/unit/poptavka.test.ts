import { beforeEach, describe, expect, it } from "vitest";
import { handlePoptavka, NOJS_REDIRECT } from "../../src/lib/server/handlers/poptavka";
import { MESSAGES, CONSENT_TEXT_VERSION } from "../../src/lib/shared/quote-schema";
import type { MockServices } from "../../src/lib/server/services";
import { DRAFT, IP, jsonRequest, services, storePhoto, validBody } from "./helpers";

let s: MockServices;
beforeEach(() => { s = services(); });

const post = (body: unknown, ip: string | null = IP) => handlePoptavka(jsonRequest(body), { services: s, ip });

describe("POST /api/poptavka (JSON, mock režim)", () => {
  it("úspěch: uloží poptávku s fotkami, pošle mail majiteli i zákazníkovi", async () => {
    const p1 = await storePhoto(s, "aaaaaaaa-0000-4000-8000-000000000001");
    const p2 = await storePhoto(s, "aaaaaaaa-0000-4000-8000-000000000002");
    const res = await post(validBody({ photos: [{ pathname: p1, size: 2048, width: 2000, height: 1500 }, { pathname: p2, size: 2048 }] }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);

    const inq = await s.db.getInquiry(body.id);
    expect(inq).not.toBeNull();
    expect(inq!.contactKind).toBe("email");
    expect(inq!.contact).toBe("jana@example.cz");
    expect(inq!.photos.map((p) => p.blobPathname)).toEqual([p1, p2]);
    expect(inq!.consentTextVersion).toBe(CONSENT_TEXT_VERSION);
    expect(inq!.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(inq!.ipHash).not.toContain(IP);
    expect(inq!.sourcePage).toBe("/kontakt/");
    expect(inq!.retentionUntil.getTime()).toBeGreaterThan(Date.now() + 360 * 864e5);

    const owner = s.mailer.sent.find((m) => m.tag === "owner")!;
    expect(owner.to).toBe("majitel@example.test");
    expect(owner.subject).toBe("Nová poptávka: Byt – Dvůr Králové nad Labem");
    expect(owner.replyTo).toBe("jana@example.cz");
    expect(owner.html).toContain("/api/foto/poptavky/");
    expect(owner.text).toContain("sig=");
    const customer = s.mailer.sent.find((m) => m.tag === "customer")!;
    expect(customer.to).toBe("jana@example.cz");
    expect(customer.text).toContain("Fotky máme, děkujeme. Do 24 hodin Vám pošleme písemnou cenu a návrh termínu.");
    expect(customer.text).not.toContain("Je nám líto");
    expect(customer.text).not.toMatch(/Kč|doklad o likvidaci/i);

    const kinds = (await s.db.listEvents(body.id)).map((e) => e.kind);
    expect(kinds).toEqual(["created", "mail_owner_sent", "mail_customer_sent"]);
  });

  it("telefonní kontakt: zákazníkovi se nic neposílá", async () => {
    const res = await post(validBody({ kontakt: "603 123 456" }));
    expect(res.status).toBe(200);
    expect(s.mailer.sent.map((m) => m.tag)).toEqual(["owner"]);
    expect(s.mailer.sent[0]!.replyTo).toBeUndefined();
  });

  it("pozůstalost: jedna věta soustrasti, bez emoji", async () => {
    await post(validBody({ typ: "pozustalost" }));
    const customer = s.mailer.sent.find((m) => m.tag === "customer")!;
    expect(customer.text.match(/Je nám líto Vaší ztráty\./g)).toHaveLength(1);
    expect(customer.html).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("400 s českými chybami u polí", async () => {
    const res = await post(validBody({ adresa: "", kontakt: "xx", souhlas: false }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.errors).toMatchObject({
      adresa: MESSAGES.adresaRequired, kontakt: MESSAGES.kontaktInvalid, souhlas: MESSAGES.souhlas,
    });
    expect(s.db.inquiries.size).toBe(0);
  });

  it("cizí pathname fotky je odmítnut", async () => {
    const foreign = await storePhoto(s, "bbbbbbbb-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000000");
    const res = await post(validBody({ photos: [{ pathname: foreign, size: 2048 }] }));
    expect(res.status).toBe(400);
    expect((await res.json()).errors.fotky).toBe(MESSAGES.fotkyInvalid);
    expect(s.db.inquiries.size).toBe(0);
  });

  it("fotka, která v úložišti neexistuje, je odmítnuta", async () => {
    const res = await post(validBody({ photos: [{ pathname: `poptavky/${DRAFT}/cccccccc-0000.jpg`, size: 100 }] }));
    expect(res.status).toBe(400);
  });

  it("fotku nejde použít ve dvou poptávkách", async () => {
    const p = await storePhoto(s);
    expect((await post(validBody({ photos: [{ pathname: p, size: 2048 }] }))).status).toBe(200);
    expect((await post(validBody({ photos: [{ pathname: p, size: 2048 }] }))).status).toBe(400);
  });

  it("429 po 5 poptávkách z jedné IP za hodinu", async () => {
    for (let i = 0; i < 5; i++) expect((await post(validBody())).status).toBe(200);
    const res = await post(validBody());
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("Teď toho přišlo moc najednou. Zkuste to prosím za chvíli.");
    expect((await post(validBody(), "198.51.100.1")).status).toBe(200);
  });

  it("selhání e-mailu poptávku neztratí", async () => {
    s.mailer.failWith = new Error("Resend nedostupný");
    const res = await post(validBody());
    expect(res.status).toBe(200);
    const { id } = await res.json();
    expect(await s.db.getInquiry(id)).not.toBeNull();
    const kinds = (await s.db.listEvents(id)).map((e) => e.kind);
    expect(kinds).toEqual(["created", "mail_owner_failed", "mail_customer_failed"]);
  });

  it("503, když chybí konfigurace", async () => {
    const res = await handlePoptavka(jsonRequest(validBody()), { services: null, ip: IP });
    expect(res.status).toBe(503);
  });

  it("neplatný JSON → 400", async () => {
    const req = new Request("https://odvezemeto.test/api/poptavka", { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
    expect((await handlePoptavka(req, { services: s, ip: IP })).status).toBe(400);
  });
});

describe("antispam", () => {
  it("vyplněný honeypot = tichý úspěch, nic se neuloží ani neodešle", async () => {
    const res = await post(validBody({ website: "https://spam.example" }));
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    expect(s.db.inquiries.size).toBe(0);
    expect(s.mailer.sent).toHaveLength(0);
  });

  it("odeslání za méně než 3 s = tichý úspěch", async () => {
    const res = await post(validBody({ elapsedMs: 1200 }));
    expect((await res.json()).ok).toBe(true);
    expect(s.db.inquiries.size).toBe(0);
  });

  it("chybějící časová značka u JSON = tichý úspěch", async () => {
    const { elapsedMs: _e, ...rest } = validBody();
    await post(rest);
    expect(s.db.inquiries.size).toBe(0);
  });

  it("Turnstile: když je nastavený, bez platného tokenu 400", async () => {
    s = services({ TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET_KEY: "secret" });
    s.fetch = (async () => new Response(JSON.stringify({ success: false }))) as typeof fetch;
    const res = await post(validBody({ turnstileToken: "spatny" }));
    expect(res.status).toBe(400);
    expect((await res.json()).errors.turnstile).toBe(MESSAGES.turnstile);
    s.fetch = (async () => new Response(JSON.stringify({ success: true }))) as typeof fetch;
    expect((await post(validBody({ turnstileToken: "dobry" }))).status).toBe(200);
  });
});

describe("no-JS fallback (multipart)", () => {
  const form = (extra: (fd: FormData) => void = () => {}) => {
    const fd = new FormData();
    fd.set("typ", "sklep");
    fd.set("adresa", "Trutnov");
    fd.set("jmeno", "Petr");
    fd.set("kontakt", "+420 603 123 456");
    fd.set("souhlas", "on");
    fd.set("website", "");
    extra(fd);
    return new Request("https://odvezemeto.test/api/poptavka", { method: "POST", body: fd, headers: { referer: "https://odvezemeto.test/sklepy-garaze-pudy/" } });
  };
  const jpeg = (bytes: number, name = "a.jpg") => new File([new Uint8Array(bytes)], name, { type: "image/jpeg" });

  it("úspěch → 303 na /poptavka/odeslano/ a fotky v úložišti", async () => {
    const res = await handlePoptavka(form((fd) => { fd.append("fotky", jpeg(1000)); fd.append("fotky", jpeg(2000, "b.jpg")); }), { services: s, ip: IP });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(NOJS_REDIRECT.ok);
    const [inq] = [...s.db.inquiries.values()];
    expect(inq!.photos).toHaveLength(2);
    expect(inq!.sourcePage).toBe("/sklepy-garaze-pudy/");
    expect(s.storage.objects.size).toBe(2);
  });

  it("víc než 3 fotky → /poptavka/fotky/", async () => {
    const res = await handlePoptavka(form((fd) => { for (let i = 0; i < 4; i++) fd.append("fotky", jpeg(100)); }), { services: s, ip: IP });
    expect(res.headers.get("location")).toBe(NOJS_REDIRECT.photos);
    expect(s.db.inquiries.size).toBe(0);
  });

  it("celkem nad 4 MB → /poptavka/fotky/", async () => {
    const res = await handlePoptavka(form((fd) => { fd.append("fotky", jpeg(3 * 1024 * 1024)); fd.append("fotky", jpeg(1.5 * 1024 * 1024)); }), { services: s, ip: IP });
    expect(res.headers.get("location")).toBe(NOJS_REDIRECT.photos);
  });

  it("chybějící povinné pole → /poptavka/chyba/", async () => {
    const res = await handlePoptavka(form((fd) => fd.delete("souhlas")), { services: s, ip: IP });
    expect(res.headers.get("location")).toBe(NOJS_REDIRECT.invalid);
  });

  it("bez konfigurace → /poptavka/server/", async () => {
    const res = await handlePoptavka(form(), { services: null, ip: IP });
    expect(res.headers.get("location")).toBe(NOJS_REDIRECT.server);
  });
});
