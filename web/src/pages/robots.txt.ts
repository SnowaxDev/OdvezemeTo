import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  const origin = (site ?? new URL("https://odvezemeto.cz")).origin;
  return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /odeslano\n\nSitemap: ${origin}/sitemap-index.xml\n`, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
};
