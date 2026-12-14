// Vygeneruje public/og.png (1200×630) – náhled při sdílení odkazu. Spuštění: node scripts/og-image.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // předinstalovaný globálně (nebo: npm i -D playwright)
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// fontsource CSS (s unicode-range pro latin + latin-ext) s absolutními cestami k souborům
const fontCss = (pkg, w, fam) => ["latin", "latin-ext"].map((sub) =>
  fs.readFileSync(`${root}/node_modules/@fontsource/${pkg}/${sub}-${w}.css`, "utf8")
    .replaceAll("./files/", `file://${root}/node_modules/@fontsource/${pkg}/files/`)
    .replace(/font-family:\s*'[^']+'/g, `font-family:${fam}`)).join("\n");
const fonts = fontCss("montserrat", 900, "M") + fontCss("montserrat", 800, "M") + fontCss("manrope", 600, "B");
const icon = `file://${root}/public/assets/odvezemeto-brand/icon.svg`;
const html = `<!doctype html><html><head><style>
${fonts}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#140D22;color:#fff;font-family:B;position:relative;overflow:hidden;padding:72px 80px}
.logo{display:flex;align-items:center;gap:18px;font-family:M;font-weight:800;font-size:44px;letter-spacing:-.035em}
.logo span{color:#CDB8FF}
.logo .ic{width:62px;height:66px;background:#FAF8F4;border-radius:14px 4px 14px 14px;display:grid;place-items:center}
.logo .ic img{width:46px}
h1{font-family:M;font-weight:900;font-size:142px;line-height:.92;letter-spacing:-.035em;margin-top:54px}
h1 em{font-style:normal;color:#CDB8FF;display:block}
p{position:absolute;left:80px;bottom:64px;font-size:30px;color:#BEB2DE}
p b{color:#fff}
.frame{position:absolute;right:-40px;top:120px;width:420px;height:400px;border:34px solid #CDB8FF;border-right:0;border-radius:60px 0 0 60px;opacity:.18}
.box{position:absolute;right:70px;top:250px;width:150px;height:150px;background:#7B3CF0;border-radius:22px 6px 22px 22px;box-shadow:12px 12px 0 #5A22C8}
</style></head><body>
<div class="frame"></div><div class="box"></div>
<div class="logo"><div class="ic"><img src="${icon}"></div><div>Odveze<span>meTo.cz</span></div></div>
<h1>Uděláme<em>místo.</em></h1>
<p><b>Cena z fotek do 24 hodin.</b> Vyklízení – Dvůr Králové a okolí</p>
</body></html>`;
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
const tmp = path.join(root, "scripts", ".og-tmp.html");
fs.writeFileSync(tmp, html);
await pg.goto("file://" + tmp, { waitUntil: "networkidle" });
await pg.evaluate(() => document.fonts.ready);
await pg.screenshot({ path: path.join(root, "public/og.png") });
await b.close();
fs.unlinkSync(tmp);
console.log("public/og.png hotovo");
