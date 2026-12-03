#!/usr/bin/env node
// Statický server nad buildem (dist/client nebo dist) s čistými URL a 404.html se stavem 404.
// Vercel adapter nepodporuje `astro preview`, proto vlastní server pro QA/a11y testy.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

export const distDir = () => (fs.existsSync("dist/client") ? path.resolve("dist/client") : path.resolve("dist"));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".webm": "video/webm",
  ".vtt": "text/vtt", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".json": "application/json" };

export function serve(port = 4321, root = distDir()) {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = path.join(root, p);
    if (!f.startsWith(root)) { res.statusCode = 400; return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    let status = 200;
    if (!fs.existsSync(f)) { f = path.join(root, "404.html"); status = 404; }
    res.writeHead(status, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  }).listen(port, () => console.log(`static: http://localhost:${port} (${root})`));
}
if (import.meta.url === `file://${process.argv[1]}`) serve(Number(process.env.PORT || process.argv[2] || 4321));
