import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { consumeMagicLink, passwordLogin, requestMagicLink, adminReady } from "../../src/lib/server/admin/auth";
import { createSessionValue, verifySessionValue, sessionCookieHeader } from "../../src/lib/server/admin/session";
import { hashPassword, verifyPassword } from "../../src/lib/server/admin/password";
import { isSameOriginRequest } from "../../src/lib/server/admin/csrf";
import {
  dateToPragueLocal, defaultReplyText, eventLabel, pragueLocalToDate, saveInquiryChanges, sendReply, setInquiryStatus,
} from "../../src/lib/server/admin/inquiries";
import { addMonths } from "../../src/lib/server/retention";
import { handlePoptavka } from "../../src/lib/server/handlers/poptavka";
import { loadConfig } from "../../src/lib/server/config";
import type { MockServices } from "../../src/lib/server/services";
import { IP, jsonRequest, services, validBody } from "./helpers";

const ADMIN = "majitel@example.cz";
const ORIGIN = "https://odvezemeto.test";
const adminServices = (env: Record<string, string> = {}) => services({ ADMIN_EMAILS: ` ${ADMIN.toUpperCase()} , druhy@example.cz`, ...env });
const linkFrom = (s: MockServices) => {
  const m = s.mailer.sent.filter((x) => x.tag === "admin_login").at(-1)!;
  return new URL(m.text.match(/https?:\/\/\S+/)![0]);
};
async function createInquiry(s: MockServices, extra: Record<string, unknown> = {}, ip = IP) {
  const res = await handlePoptavka(jsonRequest(validBody(extra)), { services: s, ip });
  return (await res.json()).id as string;
}

describe("konfigurace administrace", () => {
  it("ADMIN_EMAILS case-insensitive, v mocku záložní secret; v produkci bez SESSION_SECRET vypnuto", () => {
    const s = adminServices();
    expect(s.config.admin.emails).toEqual([ADMIN, "druhy@example.cz"]);
    expect(adminReady(s).ok).toBe(true);
    const REAL = { DATABASE_URL: "x", BLOB_READ_WRITE_TOKEN: "x", RESEND_API_KEY: "x", MAIL_FROM: "x", OWNER_EMAIL: "x", IP_HASH_SALT: "x", PHOTO_LINK_SECRET: "x", ADMIN_EMAILS: ADMIN };
    const prod = loadConfig({ VERCEL_ENV: "production", ...REAL });
    expect(prod.admin.sessionSecret).toBeNull();
    expect(adminReady({ ...s, config: prod }).ok).toBe(false);
    expect(adminReady(null).ok).toBe(false);
  });
});

describe("magic link", () => {
  it("povolená adresa dostane jednorázový odkaz platný 15 minut; v DB je jen hash", async () => {
    const s = adminServices();
    expect(await requestMagicLink(s, "Majitel@Example.cz", IP, ORIGIN)).toBe("sent");
    const url = linkFrom(s);
    expect(url.origin + url.pathname).toBe(`${ORIGIN}/admin/overit/`);
    const token = url.searchParams.get("t")!;
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect([...s.db.loginTokens.keys()][0]).toMatch(/^[0-9a-f]{64}$/);
    expect(s.db.loginTokens.has(token)).toBe(false);
    expect(await consumeMagicLink(s, token)).toBe(ADMIN);
    expect(await consumeMagicLink(s, token)).toBeNull(); // podruhé už ne
  });

  it("expirovaný odkaz neplatí", async () => {
    const s = adminServices();
    await requestMagicLink(s, ADMIN, IP, ORIGIN);
    const token = linkFrom(s).searchParams.get("t")!;
    s.now = () => new Date(Date.now() + 16 * 60_000);
    expect(await consumeMagicLink(s, token)).toBeNull();
  });

  it("cizí e-mail nedostane nic; výsledek pro UI je stejný (stránka vždy hlásí totéž)", async () => {
    const s = adminServices();
    expect(await requestMagicLink(s, "utocnik@example.com", IP, ORIGIN)).toBe("not_allowed");
    expect(s.mailer.sent).toHaveLength(0);
    expect(s.db.loginTokens.size).toBe(0);
    expect(await consumeMagicLink(s, "x".repeat(43))).toBeNull();
  });

  it("odkaz odebraného admina už nepřihlásí", async () => {
    const s = adminServices();
    await requestMagicLink(s, "druhy@example.cz", IP, ORIGIN);
    const token = linkFrom(s).searchParams.get("t")!;
    s.config.admin.emails = [ADMIN];
    expect(await consumeMagicLink(s, token)).toBeNull();
  });

  it("rate limit: 5 žádostí za hodinu z IP i na e-mail", async () => {
    const s = adminServices();
    for (let i = 0; i < 5; i++) expect(await requestMagicLink(s, ADMIN, IP, ORIGIN)).toBe("sent");
    expect(await requestMagicLink(s, ADMIN, IP, ORIGIN)).toBe("limited");
    expect(await requestMagicLink(s, ADMIN, "198.51.100.9", ORIGIN)).toBe("limited"); // limit na e-mail
    expect(await requestMagicLink(s, "druhy@example.cz", "198.51.100.9", ORIGIN)).toBe("sent");
    expect(s.mailer.sent.filter((m) => m.tag === "admin_login")).toHaveLength(6);
  });

  it("MOCK_RATE_LIMIT_SCALE zvedne limity jen v mock režimu", () => {
    expect(services({ MOCK_RATE_LIMIT_SCALE: "10" }).config.rateLimitScale).toBe(10);
    const REAL = { DATABASE_URL: "x", BLOB_READ_WRITE_TOKEN: "x", IP_HASH_SALT: "x", PHOTO_LINK_SECRET: "x", MOCK_RATE_LIMIT_SCALE: "10" };
    expect(loadConfig({ VERCEL_ENV: "preview", ...REAL }).rateLimitScale).toBe(1);
  });
});

describe("session cookie", () => {
  const SECRET = "tajne-session";
  it("platná, expirovaná, zfalšovaná, odebraný e-mail", () => {
    const now = new Date("2026-12-03T10:00:00Z");
    const v = createSessionValue(ADMIN, SECRET, now);
    expect(verifySessionValue(v, SECRET, [ADMIN], now)?.email).toBe(ADMIN);
    expect(verifySessionValue(v, SECRET, [ADMIN], new Date("2026-12-09T10:00:00Z"))).not.toBeNull();
    expect(verifySessionValue(v, SECRET, [ADMIN], new Date("2026-12-10T10:00:01Z"))).toBeNull();
    expect(verifySessionValue(v, "jiny", [ADMIN], now)).toBeNull();
    const [data, sig] = v.split(".");
    const forged = Buffer.from(JSON.stringify({ email: "utocnik@example.com", iat: 0, exp: 9e9 })).toString("base64url");
    expect(verifySessionValue(`${forged}.${sig}`, SECRET, [ADMIN, "utocnik@example.com"], now)).toBeNull();
    expect(verifySessionValue(`${data}.${sig}x`, SECRET, [ADMIN], now)).toBeNull();
    expect(verifySessionValue(v, SECRET, ["jiny@example.cz"], now)).toBeNull();
    expect(verifySessionValue("", SECRET, [ADMIN], now)).toBeNull();
  });
  it("atributy cookie: HttpOnly, SameSite=Lax, Path=/, Secure mimo localhost", () => {
    const prod = sessionCookieHeader("v", new URL("https://odvezemeto.cz/admin/"));
    expect(prod).toMatch(/^odv_admin=v; Path=\/; HttpOnly; SameSite=Lax; Max-Age=604800; Secure$/);
    expect(sessionCookieHeader("v", new URL("http://localhost:4321/"))).not.toContain("Secure");
  });
});

describe("záložní heslo (scrypt)", () => {
  it("hash/ověření, špatné heslo, poškozený hash", async () => {
    const h = await hashPassword("spravne-heslo-123", { N: 1024 });
    expect(h).toMatch(/^scrypt\$1024\$8\$1\$[^$]+\$[^$]+$/);
    expect(await verifyPassword("spravne-heslo-123", h)).toBe(true);
    expect(await verifyPassword("spatne-heslo-123", h)).toBe(false);
    expect(await verifyPassword("spravne-heslo-123", "bcrypt$x")).toBe(false);
    expect(await verifyPassword("spravne-heslo-123", null)).toBe(false);
  });
  it("hash ze skriptu npm run admin:hash-password jde ověřit", async () => {
    const out = execFileSync("node", ["scripts/admin-hash-password.mjs"], { input: "dlouhe-heslo-pro-test\n" }).toString().trim();
    expect(await verifyPassword("dlouhe-heslo-pro-test", out)).toBe(true);
  });
  it("přihlášení heslem: vypnuté bez hashe, OK, cizí e-mail, rate limit", async () => {
    expect(await passwordLogin(adminServices(), ADMIN, "x", IP)).toEqual({ ok: false, reason: "disabled" });
    const s = adminServices({ ADMIN_PASSWORD_HASH: await hashPassword("spravne-heslo-123", { N: 1024 }) });
    expect(await passwordLogin(s, " Majitel@example.cz ", "spravne-heslo-123", IP)).toEqual({ ok: true, email: ADMIN });
    const foreign = await passwordLogin(s, "utocnik@example.com", "spravne-heslo-123", IP);
    expect(foreign).toMatchObject({ ok: false, reason: "invalid" });
    // diagnostika jen pro serverový log: maskované adresy, nikdy heslo ani hash
    expect(!foreign.ok && foreign.detail).toBe("e-mail u***@example.com není v ADMIN_EMAILS (povolené: m***@example.cz, d***@example.cz)");
    const wrong = await passwordLogin(s, ADMIN, "spatne", IP);
    expect(wrong).toMatchObject({ ok: false, reason: "invalid", detail: "heslo nesedí s ADMIN_PASSWORD_HASH" });
    for (let i = 0; i < 3; i++) await passwordLogin(s, ADMIN, "spatne", IP);
    expect(await passwordLogin(s, ADMIN, "spravne-heslo-123", IP)).toMatchObject({ ok: false, reason: "limited" });
    // hash vložený do Vercelu i se zpětnými apostrofy pořád funguje; poškozený hash se v logu pozná
    const quoted = adminServices({ ADMIN_PASSWORD_HASH: `\`${await hashPassword("jine-heslo-456", { N: 1024 })}\` ` });
    expect(await passwordLogin(quoted, ADMIN, "jine-heslo-456", IP)).toEqual({ ok: true, email: ADMIN });
    const broken = adminServices({ ADMIN_PASSWORD_HASH: "nesmysl" });
    expect(await passwordLogin(broken, ADMIN, "x", IP)).toMatchObject({ detail: "ADMIN_PASSWORD_HASH má neplatný formát (má začínat scrypt$)" });
  });
});

describe("CSRF (origin)", () => {
  const req = (h: Record<string, string>) => new Request("https://odvezemeto.cz/admin/poptavka/x/", { method: "POST", headers: h });
  it.each([
    [{ origin: "https://odvezemeto.cz" }, true],
    [{ origin: "https://evil.example" }, false],
    [{ referer: "https://odvezemeto.cz/admin/" }, true],
    [{ referer: "https://evil.example/odvezemeto.cz" }, false],
    [{}, false],
    [{ origin: "null" }, false],
    [{ origin: "https://odvezemeto.cz", "sec-fetch-site": "cross-site" }, false],
  ])("%j → %s", (headers, ok) => {
    expect(isSameOriginRequest(req(headers as Record<string, string>))).toBe(ok);
  });
});

describe("změny poptávky z administrace", () => {
  it("změna stavu přepočte retenci a zapíše autora", async () => {
    const s = adminServices();
    const id = await createInquiry(s);
    const created = (await s.db.getInquiry(id))!.createdAt;
    expect((await saveInquiryChanges(s, id, { status: "naceneno", priceNote: "8 500 Kč vč. odvozu", scheduledAt: "" }, ADMIN)).ok).toBe(true);
    let inq = (await s.db.getInquiry(id))!;
    expect(inq.retentionUntil.toISOString()).toBe(addMonths(created, 12).toISOString());
    expect(inq.priceNote).toBe("8 500 Kč vč. odvozu");

    const done = new Date(created.getTime() + 30 * 864e5);
    s.now = () => done;
    await saveInquiryChanges(s, id, { status: "hotovo", priceNote: "8 500 Kč vč. odvozu", scheduledAt: "2026-12-10T09:30" }, ADMIN);
    inq = (await s.db.getInquiry(id))!;
    expect(inq.retentionUntil.toISOString()).toBe(addMonths(done, 24).toISOString());
    expect(inq.scheduledAt!.toISOString()).toBe("2026-12-10T08:30:00.000Z");

    const ev = (await s.db.listEvents(id)).filter((e) => e.kind === "status_changed");
    expect(ev.map((e) => e.payload)).toEqual([
      { from: "nova", to: "naceneno", by: ADMIN },
      { from: "naceneno", to: "hotovo", by: ADMIN },
    ]);
    expect(eventLabel(ev[1]!).title).toBe(`Stav: Naceněno → Hotovo (${ADMIN})`);
    expect((await s.db.listEvents(id)).some((e) => e.kind === "updated")).toBe(true);

    await setInquiryStatus(s, id, "zruseno", ADMIN);
    inq = (await s.db.getInquiry(id))!;
    expect(inq.retentionUntil.toISOString()).toBe(addMonths(created, 12).toISOString());
    expect(inq.priceNote).toBe("8 500 Kč vč. odvozu"); // ostatní údaje zůstaly
  });

  it("neplatný stav nebo termín", async () => {
    const s = adminServices();
    const id = await createInquiry(s);
    expect((await saveInquiryChanges(s, id, { status: "smazano" }, ADMIN)).ok).toBe(false);
    expect((await saveInquiryChanges(s, id, { status: "nova", scheduledAt: "zitra" }, ADMIN)).ok).toBe(false);
    expect((await saveInquiryChanges(s, crypto.randomUUID(), { status: "nova" }, ADMIN)).ok).toBe(false);
  });

  it("čas v Europe/Prague (zimní i letní)", () => {
    expect(pragueLocalToDate("2026-07-01T10:00")!.toISOString()).toBe("2026-07-01T08:00:00.000Z");
    expect(pragueLocalToDate("2026-12-10T09:30")!.toISOString()).toBe("2026-12-10T08:30:00.000Z");
    expect(dateToPragueLocal(new Date("2026-07-01T08:00:00Z"))).toBe("2026-07-01T10:00");
    expect(pragueLocalToDate("2026-13-01T10:00")).toBeNull();
  });

  it("přehled: nejnovější nahoře, filtr, počty, štítek „mail selhal“, bez anonymizovaných", async () => {
    const s = adminServices({ MOCK_RATE_LIMIT_SCALE: "10" });
    const a = await createInquiry(s, { jmeno: "A" });
    s.mailer.failWith = new Error("x");
    const b = await createInquiry(s, { jmeno: "B" });
    s.mailer.failWith = null;
    const c = await createInquiry(s, { jmeno: "C" });
    s.db.inquiries.get(a)!.createdAt = new Date(Date.now() - 3000);
    s.db.inquiries.get(b)!.createdAt = new Date(Date.now() - 2000);
    await saveInquiryChanges(s, c, { status: "termin" }, ADMIN);
    await s.db.anonymize(a, new Date());
    const { items, total } = await s.db.listInquiries({ limit: 30, offset: 0 });
    expect(total).toBe(2);
    expect(items.map((i) => i.name)).toEqual(["C", "B"]);
    expect(items.find((i) => i.id === b)!.mailFailed).toBe(true);
    expect(items.find((i) => i.id === c)!.mailFailed).toBe(false);
    expect((await s.db.listInquiries({ status: "termin", limit: 30, offset: 0 })).items.map((i) => i.id)).toEqual([c]);
    expect(await s.db.countByStatus()).toEqual({ nova: 1, naceneno: 0, termin: 1, hotovo: 0, zruseno: 0 });
    expect((await s.db.listInquiries({ limit: 1, offset: 1 })).items.map((i) => i.name)).toEqual(["B"]);
  });
});

describe("odpověď zákazníkovi s cenou", () => {
  const text = defaultReplyText({ priceNote: "8 500 Kč", scheduledAt: null }).replace("navrhujeme …", "úterý 15. 12. v 8:00");

  it("šablona: vykání, bez „doklad o likvidaci“, bez emoji, s výhradou ceny", () => {
    const t = defaultReplyText({ priceNote: null, scheduledAt: null });
    expect(t).toMatch(/^Dobrý den,/);
    expect(t).toContain("děkujeme za fotky. Cena za vyklizení: …");
    expect(t).toContain("Cena platí, když fotky odpovídají skutečnosti. Když na místě najdeme výrazně víc, řekneme Vám to před začátkem práce.");
    expect(t).toMatch(/OdvezemeTo\.cz$/);
    expect(t).not.toMatch(/doklad o likvidaci|\p{Extended_Pictographic}/iu);
  });

  it("e-mailový kontakt: odešle s Reply-To majitele a zapíše reply_sent s textem", async () => {
    const s = adminServices();
    const id = await createInquiry(s);
    s.mailer.sent = [];
    expect(await sendReply(s, id, text, ADMIN)).toEqual({ ok: true });
    const m = s.mailer.sent[0]!;
    expect(m.tag).toBe("reply");
    expect(m.to).toBe("jana@example.cz");
    expect(m.replyTo).toBe(s.config.ownerEmail);
    expect(m.text).toContain("8 500 Kč");
    const ev = (await s.db.listEvents(id)).at(-1)!;
    expect(ev.kind).toBe("reply_sent");
    expect(ev.payload).toMatchObject({ by: ADMIN, text });
  });

  it("telefonní kontakt: nic se nepošle", async () => {
    const s = adminServices();
    const id = await createInquiry(s, { kontakt: "603 123 456" });
    s.mailer.sent = [];
    const r = await sendReply(s, id, text, ADMIN);
    expect(r.ok).toBe(false);
    expect(s.mailer.sent).toHaveLength(0);
  });

  it("nedoplněná šablona, zakázaný obrat a selhání mailu", async () => {
    const s = adminServices();
    const id = await createInquiry(s);
    expect((await sendReply(s, id, defaultReplyText({ priceNote: null, scheduledAt: null }), ADMIN)).ok).toBe(false);
    expect((await sendReply(s, id, `${text}\nPošleme doklad o likvidaci.`, ADMIN)).ok).toBe(false);
    s.mailer.failWith = new Error("Resend dole");
    expect((await sendReply(s, id, text, ADMIN)).ok).toBe(false);
    expect((await s.db.listEvents(id)).at(-1)!.kind).toBe("reply_failed");
  });
});

describe("dashboard administrace", () => {
  it("slib 24 h: ok / warn (< 6 h) / late, procento uběhlého limitu", async () => {
    const { slaFor, fmtDuration } = await import("../../src/lib/server/admin/dashboard");
    const now = new Date("2026-12-05T12:00:00Z");
    const h = (n: number) => new Date(now.getTime() - n * 3_600_000);
    expect(slaFor(h(1), now)).toMatchObject({ state: "ok", elapsedPct: 4 });
    expect(slaFor(h(20), now).state).toBe("warn");
    const late = slaFor(h(26), now);
    expect(late.state).toBe("late");
    expect(late.elapsedPct).toBe(100);
    expect(fmtDuration(late.leftMs)).toBe("2 h 00 min");
    expect(fmtDuration(5 * 60_000)).toBe("5 min");
  });

  it("graf: počty po dnech v Europe/Prague, poslední prvek je dnes", async () => {
    const { dailyCounts } = await import("../../src/lib/server/admin/dashboard");
    const now = new Date("2026-12-05T10:00:00Z");
    const d = dailyCounts([
      new Date("2026-12-05T08:00:00Z"),
      new Date("2026-12-04T23:30:00Z"), // v Praze už 5. 12. 0:30
      new Date("2026-12-04T12:00:00Z"),
      new Date("2026-10-01T12:00:00Z"), // mimo okno
    ], now);
    expect(d).toHaveLength(30);
    expect(d.at(-1)).toBe(2);
    expect(d.at(-2)).toBe(1);
    expect(d.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it("hledání, nejstarší nahoře, nejbližší termíny, přechody do Hotovo", async () => {
    const s = adminServices({ MOCK_RATE_LIMIT_SCALE: "10" });
    const a = await createInquiry(s, { jmeno: "Alena Nováková", kontakt: "alena@example.cz" });
    const b = await createInquiry(s, { jmeno: "Bohouš 100%_test", adresa: "Hořice, Husova 1" });
    const c = await createInquiry(s, { jmeno: "Cyril" });
    s.db.inquiries.get(a)!.createdAt = new Date(Date.now() - 3000);
    s.db.inquiries.get(b)!.createdAt = new Date(Date.now() - 2000);

    const find = async (q: string) => (await s.db.listInquiries({ search: q, limit: 30, offset: 0 })).items.map((i) => i.name);
    expect(await find("NOVÁK")).toEqual(["Alena Nováková"]);
    expect(await find("hořice")).toEqual(["Bohouš 100%_test"]);
    expect(await find("ALENA@")).toEqual(["Alena Nováková"]);
    expect(await find("100%_")).toEqual(["Bohouš 100%_test"]);
    expect(await find("nikdo")).toEqual([]);
    expect((await s.db.listInquiries({ status: "nova", oldestFirst: true, limit: 30, offset: 0 })).items.map((i) => i.id)).toEqual([a, b, c]);

    const soon = new Date(Date.now() + 86_400_000);
    const later = new Date(Date.now() + 3 * 86_400_000);
    await saveInquiryChanges(s, a, { status: "termin", scheduledAt: dateToPragueLocal(later) }, ADMIN);
    await saveInquiryChanges(s, b, { status: "termin", scheduledAt: dateToPragueLocal(soon) }, ADMIN);
    const up = await s.db.upcomingScheduled(new Date(), 5);
    expect(up.map((i) => i.id)).toEqual([b, a]);
    expect(up[0]!.scheduledAt).toBeInstanceOf(Date);

    await saveInquiryChanges(s, c, { status: "hotovo" }, ADMIN);
    await saveInquiryChanges(s, c, { status: "naceneno" }, ADMIN);
    await saveInquiryChanges(s, c, { status: "hotovo" }, ADMIN);
    expect(await s.db.countStatusChanges("hotovo", new Date(Date.now() - 60_000))).toBe(1);
    expect(await s.db.countStatusChanges("hotovo", new Date(Date.now() + 60_000))).toBe(0);
    expect(await s.db.createdSince(new Date(Date.now() - 86_400_000))).toHaveLength(3);
  });

  it("loadDashboard: fronta se stavem limitu, týdenní termíny a tok zakázek", async () => {
    const { loadDashboard } = await import("../../src/lib/server/admin/dashboard");
    const s = adminServices({ MOCK_RATE_LIMIT_SCALE: "10" });
    const a = await createInquiry(s, { jmeno: "Stará" });
    await createInquiry(s, { jmeno: "Nová" });
    s.db.inquiries.get(a)!.createdAt = new Date(Date.now() - 30 * 3_600_000);
    const d = await loadDashboard(s);
    expect(d.queue.map((q) => q.name)).toEqual(["Stará", "Nová"]);
    expect(d.queue[0]!.sla.state).toBe("late");
    expect(d.late).toBe(1);
    expect(d.board.nova).toHaveLength(2);
    expect(d.daily.reduce((x, y) => x + y, 0)).toBe(2);
    expect(d.weekCount).toBe(0);
  });
});
