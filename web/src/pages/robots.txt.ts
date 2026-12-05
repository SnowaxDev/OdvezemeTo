/** robots.txt s absolutní adresou sitemapy (Google vyžaduje plnou URL); doména se bere z SITE_URL při buildu. */
import type { APIRoute } from "astro";

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  const base = (site?.href ?? "https://odvezemeto.cz/").replace(/\/$/, "");
  const body = ["User-agent: *", "Allow: /", "Disallow: /admin/", "Disallow: /api/", "Disallow: /poptavka/", "", `Sitemap: ${base}/sitemap-index.xml`, ""].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
};
