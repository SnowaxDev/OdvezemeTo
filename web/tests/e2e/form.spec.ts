// E2E formuláře „Cena z fotek“ proti API v mock režimu (astro dev, viz playwright.config.ts).
// Pozor: rate limit je 5 poptávek/h z jedné IP – testy v tomto souboru odesílají celkem 3.
import { test, expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { API_PORT } from "../../playwright.config";

const BASE = `http://localhost:${API_PORT}`;
test.describe.configure({ mode: "serial" });
test.use({ baseURL: BASE, viewport: { width: 390, height: 844 } });

const jpeg = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 140, g: 133, b: 125 } } }).jpeg().toBuffer();

async function fill(page: Page, kontakt = "jana.novakova@example.com") {
  const f = page.locator("#cena-z-fotek form[data-quote]");
  await f.locator('input[name="typ"][value="byt"]').check({ force: true });
  await f.locator('input[name="adresa"]').fill("Dvůr Králové, Legionářská");
  await f.locator('input[name="jmeno"]').fill("Jana Nováková");
  await f.locator('input[name="kontakt"]').fill(kontakt);
  await f.locator('input[name="souhlas"]').check({ force: true });
  return f;
}
const mocks = async (page: Page) => (await page.request.get(`${BASE}/api/dev/mock-maily`)).json();

test("prázdné odeslání: chyby u polí a fokus na první chybné", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/kontakt/");
  const f = page.locator("#cena-z-fotek form[data-quote]");
  await f.locator('button[type="submit"]').click();
  await expect(f.locator('input[name="adresa"]')).toBeFocused();
  await expect(f.locator('input[name="adresa"]')).toHaveAttribute("aria-invalid", "true");
  await expect(f.locator('input[name="jmeno"]')).toHaveAttribute("aria-invalid", "true");
  await expect(f.locator('input[name="kontakt"]')).toHaveAttribute("aria-invalid", "true");
  expect(errors).toEqual([]);
});

test("úspěch s fotkami: upload, zmenšení, potvrzení a maily", async ({ page }) => {
  await page.goto("/kontakt/");
  const f = await fill(page);
  await f.locator('input[type="file"]').setInputFiles([
    { name: "obyvak.jpg", mimeType: "image/jpeg", buffer: await jpeg(3000, 2000) },
    { name: "sklep.jpg", mimeType: "image/jpeg", buffer: await jpeg(1200, 900) },
  ]);
  await expect(f.locator(".drop__item")).toHaveCount(2);
  await page.waitForTimeout(3200); // antispam: odeslání dřív než za 3 s je tiše zahozeno
  await f.locator('button[type="submit"]').click();
  await expect(f).toHaveClass(/is-sent/, { timeout: 20_000 });
  await expect(f.locator(".form__success")).toBeFocused();
  await expect(f.locator(".form__success-t")).toHaveText(/Fotky máme/);

  const m = await mocks(page);
  // mock server sdílí i admin.spec.ts → hledat podle údajů, ne „poslední“
  const inq = m.inquiries.filter((x: any) => x.name === "Jana Nováková" && x.contact === "jana.novakova@example.com").at(-1);
  expect(inq.address).toBe("Dvůr Králové, Legionářská");
  expect(inq.contactKind ?? inq.contact_kind).toBe("email");
  const toOwner = m.mails.filter((x: any) => /Nová poptávka/.test(x.subject) && (x.html as string).includes("Jana Nováková")).at(-1);
  const toCustomer = m.mails.find((x: any) => JSON.stringify(x.to).includes("jana.novakova@example.com"));
  expect(toOwner, "mail majiteli").toBeTruthy();
  expect(toCustomer, "potvrzení zákazníkovi").toBeTruthy();
  for (const mail of [toOwner, toCustomer]) expect(mail.html + mail.text).not.toMatch(/\d\s?Kč|doklad o likvidaci/i);
  // podepsaný odkaz na fotku z mailu majiteli funguje, zfalšovaný ne
  const link = (toOwner.html as string).match(/href="([^"]*\/api\/foto\/[^"]+)"/)![1].replace(/&amp;/g, "&");
  const url = new URL(link); url.host = `localhost:${API_PORT}`; url.protocol = "http:";
  const img = await page.request.get(url.toString());
  expect(img.status()).toBe(200);
  const meta = await sharp(await img.body()).metadata();
  expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(2000);
  url.searchParams.set("sig", "x" + url.searchParams.get("sig")!.slice(1));
  expect((await page.request.get(url.toString())).status()).toBe(403);
});

test("výpadek sítě: hláška, Zkusit znovu, data zůstanou; pak úspěch bez fotek", async ({ page }) => {
  await page.goto("/kontakt/");
  const f = await fill(page, "+420 777 123 456");
  await page.waitForTimeout(3200);
  await page.route("**/api/poptavka", (r) => r.abort());
  await f.locator('button[type="submit"]').click();
  await expect(f.locator(".form__alert")).toContainText("Odeslání se nepovedlo");
  await expect(f.locator('input[name="jmeno"]')).toHaveValue("Jana Nováková");
  await expect(f.locator('button[type="submit"]')).toBeEnabled();
  await page.unroute("**/api/poptavka");
  await f.locator(".form__alert button", { hasText: "Zkusit znovu" }).click();
  await expect(f).toHaveClass(/is-sent/, { timeout: 15_000 });
  await expect(f.locator(".form__success-t")).toHaveText(/Poptávku máme/);
  const m = await mocks(page);
  expect(m.mails.filter((x: any) => JSON.stringify(x.to).includes("777"))).toHaveLength(0); // na telefon se mail neposílá
});

test("honeypot: bot dostane falešný úspěch a nic se neuloží", async ({ page }) => {
  await page.goto("/kontakt/");
  const before = (await mocks(page)).inquiries.length;
  const f = await fill(page);
  await f.locator('input[name="website"]').fill("http://spam.example", { force: true });
  await page.waitForTimeout(3200);
  await f.locator('button[type="submit"]').click();
  await expect(f).toHaveClass(/is-sent/, { timeout: 15_000 });
  expect((await mocks(page)).inquiries.length).toBe(before);
});

test("bez JavaScriptu: odeslání skončí na stránce s potvrzením", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL: BASE });
  const page = await ctx.newPage();
  await page.goto("/kontakt/");
  const f = page.locator("#cena-z-fotek form[data-quote]");
  await f.locator('input[name="adresa"]').fill("Trutnov");
  await f.locator('input[name="jmeno"]').fill("Petr");
  await f.locator('input[name="kontakt"]').fill("petr@example.com");
  await f.locator('input[name="souhlas"]').check({ force: true });
  await page.waitForTimeout(3200);
  await f.locator('button[type="submit"]').click({ force: true });
  await page.waitForURL(/\/poptavka\/odeslano\/$/);
  await expect(page.locator("h1")).toContainText("Fotky máme");
  await ctx.close();
});
