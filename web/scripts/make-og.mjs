// Vygeneruje public/og.png (1200×630) v brandu: node scripts/make-og.mjs
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
const f = (p) => "data:font/woff2;base64," + fs.readFileSync(path.resolve("node_modules/@fontsource", p)).toString("base64");
const icon = fs.readFileSync("public/assets/odvezemeto-brand/icon.svg", "utf8").replace('stroke="#1F1530"', 'stroke="#FFFFFF"').replace(/#7A3BE0/g, "#7B3CF0");
const html = `<!doctype html><html lang="cs"><head><meta charset="utf-8"><style>
@font-face{font-family:M;font-weight:900;src:url(${f("montserrat/files/montserrat-latin-ext-900-normal.woff2")});unicode-range:U+0100-024F}
@font-face{font-family:M;font-weight:900;src:url(${f("montserrat/files/montserrat-latin-900-normal.woff2")})}
@font-face{font-family:M;font-weight:800;src:url(${f("montserrat/files/montserrat-latin-ext-800-normal.woff2")});unicode-range:U+0100-024F}
@font-face{font-family:M;font-weight:800;src:url(${f("montserrat/files/montserrat-latin-800-normal.woff2")})}
@font-face{font-family:R;font-weight:600;src:url(${f("manrope/files/manrope-latin-ext-600-normal.woff2")});unicode-range:U+0100-024F}
@font-face{font-family:R;font-weight:600;src:url(${f("manrope/files/manrope-latin-600-normal.woff2")})}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#140D22;color:#fff;font-family:R;position:relative;overflow:hidden;padding:72px 80px}
.logo{display:flex;align-items:center;gap:18px}
.logo svg{width:64px;height:68px}
.logo svg .ic-frame{stroke:#fff}
.w{font-family:M;font-weight:800;font-size:40px;letter-spacing:-.035em}.w span{color:#CDB8FF}
h1{font-family:M;font-weight:900;font-size:150px;line-height:.95;letter-spacing:-.04em;margin-top:56px}
h1 span{color:#CDB8FF}
p{font-size:30px;font-weight:600;color:#BEB2DE;margin-top:34px}
p b{color:#fff;font-weight:600}
.frame{position:absolute;right:-70px;bottom:-90px;width:520px;opacity:.12}
.frame path{stroke:#CDB8FF}.frame rect{fill:#CDB8FF}
</style></head><body>
<div class="logo">${icon}<span class="w">Odveze<span>meTo.cz</span></span></div>
<h1>Uděláme <span>místo.</span></h1>
<p><b>Cena z&nbsp;fotek do 24&nbsp;hodin.</b> Vyklízení · Dvůr Králové a&nbsp;okolí</p>
<svg class="frame" viewBox="0 0 120 128" aria-hidden="true"><path d="M78 22H34a14 14 0 0 0-14 14v56a14 14 0 0 0 14 14h44" fill="none" stroke-width="12" stroke-linecap="round"/><rect x="62" y="42" width="48" height="48" rx="9"/></svg>
</body></html>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.setContent(html, { waitUntil: "load" });
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: "public/og.png" });
await b.close();
console.log("public/og.png");
