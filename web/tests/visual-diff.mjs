// Vizuální srovnání prototypu (../site, python build.py) s Astro buildem (dist).
// node tests/visual-diff.mjs <outdir> [šířky]   – snímky viewportu po celé stránce; vypíše % odlišných pixelů
// a uloží nejhorší dvojici snímků. Prototyp načítá písma z Google Fonts (potřebuje síť).
import { chromium } from "playwright";
import sharp from "sharp";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const out = process.argv[2] || "/tmp/vdiff";
const widths = (process.argv[3] || "1440,1024,390").split(",").map(Number);
fs.mkdirSync(out, { recursive: true });

function serve(root, port, clean) {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    let f = path.join(root, p);
    if (!fs.existsSync(f) && clean) f = path.join(root, p, "index.html");
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
    const ext = path.extname(f);
    const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".webm": "video/webm" };
    res.setHeader("content-type", types[ext] || "application/octet-stream");
    fs.createReadStream(f).pipe(res);
  }).listen(port);
}
const proto = serve(path.resolve("../site"), 4401, false);
const astro = serve(path.resolve(fs.existsSync("dist/client") ? "dist/client" : "dist"), 4402, true);
const pages = fs.readdirSync("../site").filter((f) => f.endsWith(".html")).sort();
const b = await chromium.launch();
async function shots(url, w) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: "reduce" });
  const p = await ctx.newPage();
  // prototyp tahá písma z Google Fonts po síti → počkat na síť, načtení všech řezů a ustálenou výšku stránky
  // (dřív se občas měřilo před doběhnutím písma a výška prototypu kolísala o desítky px)
  await p.goto(url, { waitUntil: "networkidle" });
  await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.fonts].map((f) => f.status === "loading" ? f.loaded.catch(() => null) : null)); });
  let H = 0;
  for (let i = 0, stable = 0; i < 20 && stable < 3; i++) {
    await p.waitForTimeout(250);
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    stable = h === H ? stable + 1 : 0;
    H = h;
  }
  const bufs = [];
  for (let y = 0; y < H; y += 900) {
    await p.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), y);
    await p.waitForTimeout(350);
    bufs.push(await p.screenshot());
  }
  await ctx.close();
  return { H, bufs };
}
let worst = 0;
// stránky, kde se obsah záměrně liší od prototypu (aktualizovaný text) – kontroluje se jen bez selhání
const ALLOW = new Set((process.env.VDIFF_ALLOW || "ochrana-osobnich-udaju").split(",").filter(Boolean));
const failures = [];
for (const w of widths) for (const pg of pages) {
  const slug = pg.replace(".html", "");
  const aUrl = slug === "index" ? "/" : slug === "404" ? "/404.html" : `/${slug}/`;
  const A = await shots(`http://localhost:4401/${pg}`, w), B = await shots(`http://localhost:4402${aUrl}`, w);
  let n = 0, tot = 0, worstShot = -1, worstN = 0;
  for (let k = 0; k < Math.min(A.bufs.length, B.bufs.length); k++) {
    const ra = await sharp(A.bufs[k]).raw().toBuffer(), rb = await sharp(B.bufs[k]).raw().toBuffer();
    const ch = ra.length / (w * 900);
    let m = 0;
    for (let i = 0; i < ra.length; i += ch) if (Math.abs(ra[i] - rb[i]) + Math.abs(ra[i + 1] - rb[i + 1]) + Math.abs(ra[i + 2] - rb[i + 2]) > 30) m++;
    n += m; tot += w * 900;
    if (m > worstN) { worstN = m; worstShot = k; }
  }
  const pct = (100 * n) / tot;
  worst = Math.max(worst, pct);
  if (worstShot >= 0 && worstN / (w * 900) > 0.005) {
    await sharp(A.bufs[worstShot]).toFile(`${out}/${slug}-${w}-${worstShot}-proto.png`);
    await sharp(B.bufs[worstShot]).toFile(`${out}/${slug}-${w}-${worstShot}-astro.png`);
  }
  const ma = { height: A.H }, mb = { height: B.H };
  if (!ALLOW.has(slug) && (A.H !== B.H || pct > 15)) /* rasterizace písem se mezi stroji liší → hlídají se hlavně výšky */ failures.push(`${w} ${pg}: výška ${A.H} vs ${B.H}, ${pct.toFixed(2)} %`);
  console.log(`${pct > 0.5 ? "DIFF" : "ok  "} ${w} ${pg.padEnd(30)} ${pct.toFixed(3)}%  výška ${ma.height} vs ${mb.height}`);
}
await b.close(); proto.close(); astro.close();
console.log("nejhorší:", worst.toFixed(3) + "%");
if (failures.length) { console.error("\nOdchylka od prototypu:\n" + failures.join("\n")); process.exit(1); }
