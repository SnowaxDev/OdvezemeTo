// E2E administrace poptávek proti mock serveru (astro dev, MOCK_SERVICES=1, viz playwright.config.ts).
// Admin v mock režimu: admin@example.test (bez ADMIN_EMAILS). Magic link se čte z /api/dev/mock-maily.
import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import sharp from "sharp";
import AxeBuilder from "@axe-core/playwright";
import { API_PORT } from "../../playwright.config";

const BASE = `http://localhost:${API_PORT}`;
const ADMIN = "admin@example.test";
test.describe.configure({ mode: "serial" });
test.use({ baseURL: BASE, viewport: { width: 390, height: 844 } });

const suffix = Date.now().toString(36);
const EMAIL_NAME = `Eva Admintest ${suffix}`;
const PHONE_NAME = `Karel Admintest ${suffix}`;

async function seed(request: APIRequestContext, jmeno: string, kontakt: string, withPhoto: boolean) {
  const draftId = crypto.randomUUID();
  const photos = [];
  if (withPhoto) {
    const pathname = `poptavky/${draftId}/${crypto.randomUUID()}.jpg`;
    const body = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 140, g: 133, b: 125 } } }).jpeg().toBuffer();
    const up = await request.put(`/api/upload?${new URLSearchParams({ draftId, pathname })}`, { data: body, headers: { "content-type": "image/jpeg" } });
    expect(up.status()).toBe(200);
    photos.push({ pathname, size: body.length, width: 800, height: 600 });
  }
  const res = await request.post("/api/poptavka", {
    data: { typ: "byt", adresa: "Trutnov, Horská 5", jmeno, kontakt, souhlas: true, draftId, photos, sourcePage: "/kontakt/", website: "", elapsedMs: 8000 },
  });
  expect(res.status()).toBe(200);
}

async function noOverflow(page: Page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(w).toBeLessThanOrEqual(390);
}

async function axe(page: Page) {
  const res = await new AxeBuilder({ page: page as any }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("astro-dev-toolbar").analyze();
  const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

async function login(page: Page) {
  await page.goto("/admin/prihlaseni/");
  await page.locator("#adm-email").fill(ADMIN);
  await page.getByRole("button", { name: "Poslat přihlašovací odkaz" }).click();
  await expect(page.getByRole("status")).toContainText("Pokud je adresa povolená, poslali jsme odkaz.");
  const m = await (await page.request.get("/api/dev/mock-maily")).json();
  const mail = m.mails.filter((x: any) => x.tag === "admin_login" && x.to === ADMIN).at(-1);
  expect(mail, "mail s přihlašovacím odkazem").toBeTruthy();
  const link = new URL(mail.text.match(/https?:\/\/\S+/)[0]);
  expect(link.pathname).toBe("/admin/overit/");
  return link.pathname + link.search;
}

test("nepřihlášený: stránky přesměrují na přihlášení, API vrací 401, cizí origin 403", async ({ page, request }) => {
  await page.goto("/admin/");
  await expect(page).toHaveURL(/\/admin\/prihlaseni\/$/);
  await expect(page.locator("main h1")).toHaveText("Přihlášení");
  expect(await page.locator('meta[name="robots"]').getAttribute("content")).toBe("noindex, nofollow");
  const api = await request.get("/api/admin/odhlasit");
  expect(api.status()).toBe(401);
  expect(api.headers()["cache-control"]).toBe("no-store");
  const cross = await request.post("/admin/prihlaseni/", { form: { akce: "odkaz", email: ADMIN }, headers: { origin: "https://evil.example" } });
  expect(cross.status()).toBe(403);
  await page.goto("/admin/poptavka/00000000-0000-4000-8000-000000000000/");
  await expect(page).toHaveURL(/\/admin\/prihlaseni\/$/);
});

test("neznámá adresa dostane stejnou odpověď a žádný mail", async ({ page }) => {
  await page.goto("/admin/prihlaseni/");
  await page.locator("#adm-email").fill(`nikdo-${suffix}@example.com`);
  await page.getByRole("button", { name: "Poslat přihlašovací odkaz" }).click();
  await expect(page.getByRole("status")).toContainText("Pokud je adresa povolená, poslali jsme odkaz.");
  const m = await (await page.request.get("/api/dev/mock-maily")).json();
  expect(m.mails.some((x: any) => x.to === `nikdo-${suffix}@example.com`)).toBe(false);
});

test("přihlášení, přehled, filtr, detail, odpověď, změna stavu, odhlášení", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page.request, EMAIL_NAME, `eva.${suffix}@example.com`, true);
  await seed(page.request, PHONE_NAME, "+420 603 111 222", false);

  const verify = await login(page);
  // GET odkazu token nespotřebuje (prefetch e-mailových klientů)
  await page.goto(verify);
  await page.goto(verify);
  await expect(page.getByRole("button", { name: "Přihlásit se" })).toBeVisible();
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/admin\/$/);
  await expect(page.locator("main h1")).toHaveText("Přehled poptávek");
  await expect(page.locator(".adm-who__mail")).toHaveText(ADMIN);
  // odkaz je jednorázový
  const again = await page.request.post("/admin/overit/", { form: { t: new URL(verify, BASE).searchParams.get("t")! }, headers: { origin: BASE }, maxRedirects: 0 });
  expect(again.status()).toBe(200);
  expect(await again.text()).toContain("Odkaz už neplatí");

  // přehled
  const row = (name: string) => page.locator(".adm-table tbody tr", { hasText: name });
  await expect(row(EMAIL_NAME)).toBeVisible();
  // fronta „cena do 24 hodin“: nové poptávky s odpočtem a počtem fotek
  await expect(page.locator(".adm-qi", { hasText: PHONE_NAME })).toContainText("0 fotek");
  await expect(page.locator(".adm-qi", { hasText: EMAIL_NAME })).toContainText("zbývá do 24 h");
  await expect(page.locator(".adm-kpi--hero .adm-kpi__val")).not.toHaveText("0");
  await axe(page);
  // hledání (bez JS jde o GET formulář)
  await page.locator("#adm-q").fill(PHONE_NAME);
  await page.locator("#adm-q").press("Enter");
  await expect(page).toHaveURL(/q=Karel/);
  await expect(row(PHONE_NAME)).toBeVisible();
  await expect(row(EMAIL_NAME)).toHaveCount(0);
  await expect(page.locator(".adm-table mark").first()).toHaveText(PHONE_NAME);
  await page.getByRole("link", { name: "Zrušit hledání" }).click();
  await expect(row(EMAIL_NAME)).toBeVisible();
  await noOverflow(page);
  await page.locator(".adm-filter a", { hasText: "Termín" }).click();
  await expect(page).toHaveURL(/stav=termin/);
  await expect(row(EMAIL_NAME)).toHaveCount(0);
  await page.locator(".adm-filter a", { hasText: "Nová" }).click();
  await expect(page.locator(".adm-filter a[aria-current=page]")).toContainText("Nová");

  // detail – e-mailový kontakt: fotka, odpověď s cenou, přepnutí na Naceněno
  await page.locator(".adm-table__name", { hasText: EMAIL_NAME }).click();
  await expect(page.locator("main h1")).toHaveText(EMAIL_NAME);
  const img = page.locator(".adm-gallery img").first();
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator(".adm-sla")).toContainText("do slíbené ceny zbývá");
  await axe(page);
  // lightbox fotek
  await page.locator(".adm-gallery a").first().click();
  await expect(page.locator(".adm-lb")).toBeVisible();
  await expect(page.locator("[data-lb-count]")).toHaveText("Fotka 1 z 1");
  await page.keyboard.press("Escape");
  await expect(page.locator(".adm-lb")).toBeHidden();
  await expect(page.locator(".adm-log")).toContainText("Poptávka přijata");
  await noOverflow(page);

  const text = page.locator("#f-text");
  await expect(text).toHaveValue(/^Dobrý den,/);
  // nedoplněná šablona se neodešle
  await page.getByRole("button", { name: /Odeslat odpověď/ }).click();
  await expect(page.getByRole("alert")).toContainText("zůstalo „…“");
  const filled = (await text.inputValue()).replace("Cena za vyklizení: …", "Cena za vyklizení: 7 900 Kč včetně odvozu.").replace("navrhujeme …", "úterý 15. prosince v 8:00.");
  await text.fill(filled);
  await page.getByRole("button", { name: /Odeslat odpověď/ }).click();
  await expect(page.getByRole("status")).toContainText("Odpověď zákazníkovi odeslána");
  const m = await (await page.request.get("/api/dev/mock-maily")).json();
  const reply = m.mails.filter((x: any) => x.tag === "reply").at(-1);
  expect(reply.to).toBe(`eva.${suffix}@example.com`);
  expect(reply.text).toContain("7 900 Kč");
  await page.getByRole("button", { name: "Přepnout stav na Naceněno" }).click();
  await expect(page.locator("[data-status-badge]")).toHaveText("Naceněno");
  await expect(page.locator(".adm-sla")).toHaveCount(0);
  await expect(page.locator(".adm-log")).toContainText(`Stav: Nová → Naceněno (${ADMIN})`);
  await expect(page.locator(".adm-log")).toContainText("Odpověď s cenou odeslána");

  // detail – telefon: místo formuláře tel: a změna stavu s termínem
  await page.goto("/admin/");
  await page.locator(".adm-table__name", { hasText: PHONE_NAME }).click();
  await expect(page.locator("#f-text")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Zavolat/ }).first()).toHaveAttribute("href", "tel:+420603111222");
  await page.getByRole("radio", { name: "Termín" }).check();
  await page.locator("#f-cena").fill("Byt 2+1, 6 500 Kč");
  await page.locator("#f-termin").fill("2026-12-15T08:00");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("status")).toHaveText("Uloženo.");
  await expect(page.locator("#f-termin")).toHaveValue("2026-12-15T08:00");
  await expect(page.locator(".adm-log")).toContainText("Stav: Nová → Termín");
  await expect(page.getByRole("radio", { name: "Termín" })).toBeChecked();
  await page.goto("/admin/?stav=termin");
  await expect(row(PHONE_NAME)).toBeVisible();
  await expect(page.locator(".adm-agenda", { hasText: PHONE_NAME })).toBeVisible();

  // odhlášení
  await page.getByRole("button", { name: "Odhlásit" }).click();
  await expect(page).toHaveURL(/\/admin\/prihlaseni\/\?odhlaseno=1$/);
  await expect(page.getByRole("status")).toHaveText("Byli jste odhlášeni.");
  await page.goto("/admin/");
  await expect(page).toHaveURL(/\/admin\/prihlaseni\/$/);
  expect(errors).toEqual([]);
});
