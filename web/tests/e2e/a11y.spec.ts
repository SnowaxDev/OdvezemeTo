// Přístupnost (axe-core, WCAG 2.2 A/AA): selže na závažných a kritických nálezech.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PAGES } from "./pages";

test.use({ reducedMotion: "reduce" }); // finální stav animací, ať axe měří skutečné barvy
for (const width of [1440, 390]) {
  for (const path of PAGES) {
    test(`a11y ${width} ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.waitForTimeout(300);
      const res = await new AxeBuilder({ page: page as any }) /* typy Page z @axe-core vs @playwright/test */.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
}
