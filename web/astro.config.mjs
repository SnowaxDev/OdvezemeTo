// @ts-check
import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";
import sitemap from "@astrojs/sitemap";

/** Doména webu. odvezemeto.cz je zatím obsazená – na Vercelu nastavte SITE_URL na skutečnou doménu. */
const site = process.env.SITE_URL || "https://odvezemeto.cz";

export default defineConfig({
  site,
  output: "static",
  adapter: vercel(),
  trailingSlash: "never",
  compressHTML: true,
  integrations: [
    sitemap({
      filter: (page) => !/\/(404|odeslano)(\.html)?$/.test(page),
      i18n: undefined,
    }),
  ],
});
