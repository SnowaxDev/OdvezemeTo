#!/usr/bin/env node
// Brand lint OdvezemeTo (převod tools/lint.py z prototypu) – kontroluje vygenerované stránky v dist/ a CSS v src/styles.
// Použití: npm run build && npm run lint:brand   (exit 1 při nálezu)
import fs from "node:fs";
import path from "node:path";

const DIST = fs.existsSync("dist/client") ? path.resolve("dist/client") : path.resolve("dist");
const PALETTE = new Set(("7a3be0 5b26b8 1f1530 c4adff f7f5fb 645a75 e4deee 8b857d 25d366 ffffff fff 000 000000 " +
  "f1ebfc dccdf8 2a1f40 423658 bdb1dc eceae6 7b3cf0 5a22c8 140d22 cdb8ff faf8f4 5c536b e6e0ec 857c96 6f6489 b3261e efe9fb 221737 3b2f55 beb2de ece8e1").split(" "));
const BANNED = [/harampád/, /\bkrám/, /bordel/, /\bsmetí/, /nebožt/, /po zemřel/, /likvidace pozůstalost/, /doklad o likvidaci/];
const PRICE = /\d[\d\s]*\s?(Kč|,-)|\bod\s+\d+\s?Kč/gi;
const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿]/gu;
const ALLOWED_SYM = new Set(["→", "↔", "–", "✓"]);
const LOWER_VY = /(?<![\p{L}])(vám|vás|váš|vaše|vaši|vašeho|vašich|vašim)(?![\p{L}])/gu;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? (d.name === "_astro" ? [] : walk(path.join(dir, d.name))) : d.name.endsWith(".html") ? [path.join(dir, d.name)] : []);
}
const pages = walk(DIST).sort();
const urlOf = (f) => "/" + path.relative(DIST, f).replace(/index\.html$/, "").replace(/\\/g, "/");
const byUrl = new Map(pages.map((f) => [urlOf(f), f]));
const resolve = (u) => byUrl.get(u) || byUrl.get(u.endsWith("/") ? u : u + "/") || null;

const problems = [];
const todos = new Map();
for (const f of pages) {
  const name = urlOf(f);
  const html = fs.readFileSync(f, "utf8");
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, " ");
  const low = text.toLowerCase();
  for (const b of BANNED) for (const m of low.matchAll(new RegExp(b, "g")))
    problems.push(`${name}: zakázané slovo '${b.source}' … ${low.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\s+/g, " ").trim()}`);
  for (const m of text.matchAll(PRICE)) problems.push(`${name}: cena? '${m[0].trim()}'`);
  for (const m of text.matchAll(EMOJI)) if (!ALLOWED_SYM.has(m[0])) problems.push(`${name}: emoji/symbol ${JSON.stringify(m[0])}`);
  const htmlNoIds = html.replace(/href="[^"]*"|id="[^"]*"|url\(#[^)]*\)|<script[\s\S]*?<\/script>|<link[^>]*>/g, "");
  for (const m of htmlNoIds.matchAll(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g))
    if (!PALETTE.has(m[1].toLowerCase())) problems.push(`${name}: barva mimo paletu #${m[1]}`);
  for (const m of html.matchAll(/href="(\/[^"#?]*)(#[^"]*)?"/g)) {
    const [, u, frag] = m;
    if (/\.(xml|svg|png|jpg|webm|mp4|vtt|txt|css|js|woff2?)$/.test(u) || u.startsWith("/_astro/")) {
      if (!fs.existsSync(path.join(DIST, u))) problems.push(`${name}: chybí soubor ${u}`);
      continue;
    }
    if (u.startsWith("/api/")) continue;
    const t = resolve(u);
    if (!t) { problems.push(`${name}: rozbitý odkaz ${u}`); continue; }
    if (frag && frag.length > 1 && !fs.readFileSync(t, "utf8").includes(`id="${frag.slice(1)}"`)) problems.push(`${name}: kotva ${u}${frag} neexistuje`);
  }
  for (const m of html.matchAll(/href="(#[^"]+)"/g))
    if (!html.includes(`id="${m[1].slice(1)}"`)) problems.push(`${name}: kotva ${m[1]} na stránce neexistuje`);
  for (const m of html.matchAll(/href="([\w-]+\.html)/g)) problems.push(`${name}: odkaz na starou URL ${m[1]}`);
  const is404 = name === "/404.html", isLegal = name === "/ochrana-osobnich-udaju/";
  if (!is404 && !isLegal && !/24 hodin|24 h/.test(text)) problems.push(`${name}: chybí háček 'cena z fotek do 24 hodin'`);
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) problems.push(`${name}: počet h1 = ${h1}`);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
  if (dup.length) problems.push(`${name}: duplicitní id ${JSON.stringify(dup)}`);
  const title = (html.match(/<title>(.*?)<\/title>/) || [])[1] || "";
  if (!title) problems.push(`${name}: chybí title`);
  if (title.length > 70) problems.push(`${name}: title ${title.length} znaků`);
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  if (!desc) problems.push(`${name}: chybí description`);
  const noindex = /name="robots" content="noindex/.test(html);
  if (!is404 && !noindex && !/<link rel="canonical"/.test(html)) problems.push(`${name}: chybí canonical`);
  if (is404 && !/noindex/.test(html)) problems.push(`${name}: 404 musí mít noindex`);
  for (const m of text.matchAll(LOWER_VY)) problems.push(`${name}: malé oslovení '${m[1]}'`);
  for (const m of html.matchAll(/data-todo="([^"]+)"/g)) todos.set(m[1], (todos.get(m[1]) || new Set()).add(name));
}
for (const dir of ["src/styles"]) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".css"))) {
  const s = fs.readFileSync(path.join(dir, f), "utf8").replace(/url\([^)]*\)/g, "");
  for (const m of s.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g))
    if (!PALETTE.has(m[1].toLowerCase())) problems.push(`${f}: barva mimo paletu #${m[1]}`);
}
const uniq = [...new Set(problems)];
console.log(uniq.length ? uniq.join("\n") : "OK – žádné problémy");
console.log(`\n${pages.length} stránek, ${uniq.length} nálezů`);
if (todos.size) console.log("\nPlaceholdery k doplnění (data-todo): " + [...todos.keys()].sort().join(", "));
process.exit(uniq.length ? 1 : 0);
