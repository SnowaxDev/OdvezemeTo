// QA všech stránek (převod tools/qa-all.js): overflow, JS chyby, odkrytí nadpisů a reveal po scrollu, jeden h1.
import { test, expect } from "@playwright/test";
import { PAGES } from "./pages";

for (const width of [1440, 1024, 390]) {
  for (const path of PAGES) {
    test(`QA ${width} ${path}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource.*404/.test(m.text())) errors.push(m.text()); });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path, { waitUntil: "load" });
      await page.waitForTimeout(400);
      const H = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H; y += 400) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(40); }
      await page.waitForTimeout(1100);
      const r = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        wipeOff: [...document.querySelectorAll(".wipe")].filter((e) => !e.classList.contains("is-in")).map((e) => e.textContent!.trim().slice(0, 30)),
        revealOff: [...document.querySelectorAll(".reveal")].filter((e) => !e.classList.contains("is-in")).length,
        h1: document.querySelectorAll("h1").length,
        h2BeforeH1: (() => { const hs = [...document.querySelectorAll("h1,h2")]; return hs.length > 0 && hs[0].tagName !== "H1"; })(),
        bodyOverflow: getComputedStyle(document.body).overflowX,
      }));
      expect(r.overflow, "horizontální overflow").toBeLessThanOrEqual(0);
      expect(errors, "JS chyby").toEqual([]);
      expect(r.wipeOff, "neodkryté nadpisy").toEqual([]);
      expect(r.revealOff, "neodkryté .reveal").toBe(0);
      expect(r.h1).toBe(1);
      expect(r.h2BeforeH1, "h2 před h1").toBe(false);
      expect(r.bodyOverflow, "body overflow-x musí být clip (ne hidden – rozbije sticky)").toBe("clip");
    });
  }
}

test("404 vrací HTTP 404 a noindex", async ({ request, page }) => {
  const res = await request.get("/tahle-stranka-neexistuje/");
  expect(res.status()).toBe(404);
  await page.goto("/tahle-stranka-neexistuje/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator("h1")).toContainText(/prázdno/i);
});

test("sitemap a robots", async ({ request }) => {
  const sm = await request.get("/sitemap-0.xml");
  expect(sm.ok()).toBeTruthy();
  const xml = await sm.text();
  for (const p of PAGES.filter((p) => p !== "/404.html" && !p.startsWith("/poptavka/"))) expect(xml, p).toContain(p === "/" ? "</loc>" : p);
  expect(xml).not.toContain("404");
  const rb = await request.get("/robots.txt");
  expect(await rb.text()).toContain("Sitemap:");
});
