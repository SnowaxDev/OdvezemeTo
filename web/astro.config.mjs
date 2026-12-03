// @ts-check
import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";
import sitemap from "@astrojs/sitemap";

const site = (process.env.SITE_URL || "https://odvezemeto.cz").replace(/\/$/, "");

export default defineConfig({
  site,
  output: "static", // stránky staticky; API routy mají `export const prerender = false`
  adapter: vercel({ webAnalytics: { enabled: true } }),
  trailingSlash: "ignore",
  build: { format: "directory", inlineStylesheets: "auto" },
  integrations: [
    sitemap({ filter: (p) => !p.includes("/404") && !p.includes("/admin") && !p.includes("/poptavka/") }),
  ],
  image: { responsiveStyles: false },
  vite: {
    build: {
      // písma nikdy nevkládat do CSS jako data URI (kvůli cache a velikosti CSS)
      assetsInlineLimit: (file) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined),
    },
  },
});
