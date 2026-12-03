// Chování z HANDOFF.md, které musí zůstat zachované.
import { test, expect } from "@playwright/test";

test.describe("vyklízecí místnost", () => {
  test("tlačítko Vyklidit vyklidí místnost, konec až po odnesení všech kusů, reset funguje", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    const room = page.locator("[data-room]");
    await room.scrollIntoViewIfNeeded();
    await expect(page.locator(".room__count b")).toHaveText("11");
    await page.click("[data-room-go]");
    await expect(room).toHaveClass(/is-done/, { timeout: 8000 });
    await expect(page.locator(".room__count b")).toHaveText("0");
    await page.click("[data-room-go]"); // Zaplnit znovu
    await expect(page.locator(".room__count b")).toHaveText("11");
    await page.waitForTimeout(1500); // zastaralé časovače z předchozího kola nesmí místnost „dokončit“
    await expect(room).not.toHaveClass(/is-done/);
    expect(errors).toEqual([]);
  });

  test("stres: rychlé střídání vyklidit/zaplnit nerozbije stav", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await page.locator("[data-room]").scrollIntoViewIfNeeded();
    for (let i = 0; i < 40; i++) { await page.click("[data-room-go]"); await page.waitForTimeout(i % 7 === 0 ? 250 : 30); }
    await page.waitForTimeout(4000);
    const n = Number(await page.locator(".room__count b").textContent());
    const done = await page.locator("[data-room]").evaluate((r) => r.classList.contains("is-done"));
    expect(done ? n === 0 : true, "konec jen když jsou odnesené všechny kusy").toBe(true);
    expect(errors).toEqual([]);
  });

  test("klik na kus ho odnese", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-room]").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await page.locator(".room .item").first().click();
    await expect(page.locator(".room__count b")).toHaveText("10", { timeout: 3000 });
  });
});

test.describe("páska", () => {
  test("pauza se pamatuje v localStorage", async ({ page }) => {
    await page.goto("/");
    const btn = page.locator(".ribbon__toggle").first();
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => localStorage.getItem("ribbonPaused"))).toBe("1");
    await page.reload();
    await expect(page.locator(".ribbon__toggle").first()).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("horizontální kroky", () => {
  test("přišpendlí se jen při ≥ 900×720", async ({ page }) => {
    await page.goto("/");
    const pinned = await page.evaluate(() => (document.querySelector(".hsteps[data-hscroll]") as any)?._pin);
    expect(pinned).toBe(true);
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.reload();
    expect(await page.evaluate(() => (document.querySelector(".hsteps[data-hscroll]") as any)?._pin)).toBe(false);
    await page.setViewportSize({ width: 800, height: 900 });
    await page.reload();
    expect(await page.evaluate(() => (document.querySelector(".hsteps[data-hscroll]") as any)?._pin)).toBe(false);
  });
});

test.describe("navigace", () => {
  test("dropdown Služby: otevření hoverem a první klik ho nezavře; Escape vrátí fokus", async ({ page }) => {
    await page.goto("/");
    const trig = page.locator(".nav__trigger");
    await trig.hover();
    await expect(page.locator(".nav__item")).toHaveClass(/is-open/);
    await trig.click();
    await expect(page.locator(".nav__item")).toHaveClass(/is-open/);
    await expect(trig).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(page.locator(".nav__item")).not.toHaveClass(/is-open/);
    await expect(trig).toBeFocused();
  });

  test("mobilní menu: fokus uvnitř, Escape zavře, scroll zamčený", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const toggle = page.locator(".menu-toggle");
    await toggle.click();
    await expect(page.locator("#mobile-nav")).toHaveClass(/is-open/);
    await expect(page.locator("body")).toHaveClass(/menu-open/);
    await page.waitForTimeout(150);
    for (let i = 0; i < 30; i++) await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => !!document.activeElement && (document.getElementById("mobile-nav")!.contains(document.activeElement) || document.activeElement.classList.contains("menu-toggle")));
    expect(inside, "fokus zůstává v menu").toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.locator("#mobile-nav")).not.toHaveClass(/is-open/);
    await expect(toggle).toBeFocused();
  });

  test("aktivní stránka má aria-current", async ({ page }) => {
    await page.goto("/faq/");
    await expect(page.locator('.nav a[aria-current="page"]')).toHaveText("Otázky");
  });

  test("kotva #cena-z-fotek na kontaktu nezajede pod hlavičku", async ({ page }) => {
    await page.goto("/kontakt/#cena-z-fotek");
    await page.waitForTimeout(800);
    const top = await page.locator("#cena-z-fotek").evaluate((e) => e.getBoundingClientRect().top);
    const header = await page.locator(".site-header").evaluate((e) => e.getBoundingClientRect().bottom);
    expect(top).toBeGreaterThanOrEqual(header - 2);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("vše ve finálním stavu bez scrollu, kroky nepřišpendlené", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      // viditelnost bez scrollu: řeší CSS media query (třída is-in se nastavovat nemusí)
      revealOff: [...document.querySelectorAll(".reveal")].filter((e) => { const c = getComputedStyle(e); return c.opacity !== "1" || c.transform !== "none"; }).length,
      wipeOff: [...document.querySelectorAll(".wipe")].filter((e) => { const c = getComputedStyle(e); return /100%/.test(c.clipPath); /* skrytý stav = inset(… 100% …) */ }).length,
      pin: (document.querySelector(".hsteps[data-hscroll]") as any)?._pin,
    }));
    expect(r.revealOff).toBe(0);
    expect(r.wipeOff).toBe(0);
    expect(r.pin).toBe(false);
  });
});

test("film: titulky jsou k dispozici", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".film__video track[kind=captions]")).toHaveAttribute("srclang", "cs");
});
