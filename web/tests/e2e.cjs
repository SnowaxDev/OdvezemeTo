/**
 * E2E kontrola produkčního webu v prohlížeči.
 *   npx astro dev --port 4321   (v jiném terminálu; bez RESEND_API_KEY se poptávka jen vypíše)
 *   node tests/e2e.cjs http://localhost:4321
 * Kontroluje: všechny stránky 1440/390 (přetečení, JS chyby, jeden h1, odhalené nadpisy),
 * formulář (validace, úspěch s fotkou, chyby ze serveru, výpadek sítě), 404, POST bez JS.
 */
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = (process.argv[2] || "http://localhost:4321").replace(/\/$/, "");
const PAGES = ["/", "/vyklizeni-bytu", "/vyklizeni-domu", "/sklepy-garaze-pudy", "/pozustalost", "/pred-prodejem",
  "/po-najemnikovi", "/firmy-a-svj", "/jak-to-funguje", "/pro-realitky", "/o-nas", "/faq", "/kontakt", "/ochrana-osobnich-udaju"];
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? "ok  " : "FAIL"} ${msg}`); if (!cond) fails++; };

(async () => {
  const b = await chromium.launch();

  for (const w of [1440, 390]) {
    for (const pg of PAGES) {
      const p = await b.newPage({ viewport: { width: w, height: 900 } });
      const errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      p.on("console", (m) => { if (m.type() === "error" && !/vite|hmr|dev-toolbar/i.test(m.text())) errs.push(m.text()); });
      p.on("requestfailed", (r) => { if (!/\.(mp4|webm)/.test(r.url())) errs.push("request " + r.url()); });
      await p.goto(BASE + pg, { waitUntil: "networkidle" });
      const H = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H; y += 450) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(50); }
      await p.waitForTimeout(900);
      const r = await p.evaluate(() => ({
        ov: document.documentElement.scrollWidth - innerWidth,
        h1: document.querySelectorAll("h1").length,
        wipeOff: [...document.querySelectorAll(".wipe")].filter((e) => !e.classList.contains("is-in")).length,
        fonts: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")),
        google: [...document.querySelectorAll("link[href*='googleapis']")].length,
      }));
      const fontsOk = r.fonts.some((f) => /Montserrat/.test(f)) && r.fonts.some((f) => /Manrope/.test(f));
      ok(r.ov <= 0 && r.h1 === 1 && !errs.length && !r.wipeOff && fontsOk && !r.google,
        `${w} ${pg.padEnd(26)} ov=${r.ov} h1=${r.h1} wipeOff=${r.wipeOff} fonty=${fontsOk} google=${r.google} err=${JSON.stringify(errs)}`);
      await p.close();
    }
  }

  // 404 se skutečným stavem
  {
    const p = await b.newPage();
    const res = await p.goto(BASE + "/tahle-stranka-neni");
    ok(res.status() === 404 && (await p.locator("h1").innerText()).includes("prázdno"), `404 stav=${res.status()}`);
    await p.close();
  }

  // formulář
  const img = path.join(require("os").tmpdir(), "odvezemeto-e2e.png");
  {
    const p0 = await b.newPage({ viewport: { width: 1200, height: 900 } });
    await p0.setContent('<canvas id="c" width="3000" height="2000"></canvas>');
    const data = await p0.evaluate(() => { const c = document.getElementById("c"), x = c.getContext("2d");
      const id = x.createImageData(3000, 2000); for (let i = 0; i < id.data.length; i++) id.data[i] = (i % 4 === 3) ? 255 : (Math.random() * 255) | 0; x.putImageData(id, 0, 0); for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 7},60%,50%)`; x.fillRect(Math.random() * 3000, Math.random() * 2000, 200, 200); }
      return c.toDataURL("image/png").split(",")[1]; });
    fs.writeFileSync(img, Buffer.from(data, "base64"));
    await p0.close();
  }

  const formPage = async () => {
    const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
    await p.goto(BASE + "/kontakt", { waitUntil: "networkidle" });
    return [p, p.locator("form[data-quote]").first()];
  };
  const fill = async (f, o = {}) => {
    await f.locator('input[name="typ"][value="byt"]').check({ force: true });
    await f.locator('input[name="adresa"]').fill(o.adresa ?? "Dvůr Králové, Legionářská");
    await f.locator('input[name="jmeno"]').fill("Jana Testovací");
    await f.locator('input[name="kontakt"]').fill(o.kontakt ?? "+420 600 000 000");
    await f.locator('input[name="souhlas"]').check({ force: true });
  };

  { // klientská validace
    const [p, f] = await formPage();
    await f.locator('button[type="submit"]').click();
    const focused = await p.evaluate(() => document.activeElement && document.activeElement.name);
    const errs = await f.locator(".field.has-error").count();
    ok(errs >= 4 && focused === "adresa", `validace: ${errs} chybných polí, fokus na ${focused}`);
    await p.close();
  }
  { // úspěch s fotkou (zmenšení na klientu)
    const [p, f] = await formPage();
    await fill(f);
    await f.locator('input[name="fotky"]').setInputFiles(img);
    await p.evaluate(() => {
      const of = window.fetch;
      window.__sent = null;
      window.fetch = (u, o) => { const fs = o.body.getAll("fotky"); window.__sent = { n: fs.length, size: fs.reduce((a, f) => a + f.size, 0), type: fs[0] && fs[0].type, accept: o.headers.Accept }; return of(u, o); };
    });
    await f.locator('button[type="submit"]').click();
    await Promise.race([f.locator(".form__success").waitFor({ state: "visible", timeout: 15000 }), f.locator(".form__error").waitFor({ state: "visible", timeout: 15000 })]);
    const orig = fs.statSync(img).size;
    const sent = await p.evaluate(() => window.__sent);
    const foc = await p.evaluate(() => document.activeElement.className);
    ok(sent && sent.accept === "application/json" && sent.n === 1 && sent.type === "image/jpeg" && sent.size < orig && foc === "form__success",
      `úspěch: 1 fotka zmenšena ${orig} → ${sent && sent.size} B (${sent && sent.type}), fokus=${foc} ${await f.locator(".form__error").innerText().catch(() => "")}`);
    await p.close();
  }
  { // chyba ze serveru se zobrazí u pole
    const [p, f] = await formPage();
    await fill(f, { kontakt: "+420 600 000 000" });
    await p.route("**/api/poptavka", (r) => r.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ ok: false, chyby: { kontakt: "Serverová hláška kontaktu" } }) }));
    await f.locator('button[type="submit"]').click();
    await p.waitForTimeout(500);
    const msg = await f.locator('input[name="kontakt"]').evaluate((el) => el.closest(".field").querySelector(".err").textContent);
    const btn = await f.locator('button[type="submit"]').isEnabled();
    ok(msg === "Serverová hláška kontaktu" && btn, `chyba serveru u pole: "${msg}", tlačítko znovu aktivní=${btn}`);
    await p.close();
  }
  { // výpadek sítě
    const [p, f] = await formPage();
    await fill(f);
    await p.route("**/api/poptavka", (r) => r.abort("internetdisconnected"));
    await f.locator('button[type="submit"]').click();
    await f.locator(".form__error").waitFor({ state: "visible", timeout: 5000 });
    const t = await f.locator(".form__error").innerText();
    const kept = await f.locator('input[name="jmeno"]').inputValue();
    ok(/připojení/.test(t) && kept === "Jana Testovací", `výpadek sítě: "${t.slice(0, 50)}…", údaje zůstaly=${!!kept}`);
    await p.close();
  }

  // API přímo: validace, honeypot, POST bez JS (303), metoda GET
  {
    const post = async (fields, accept = "application/json") => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.append(k, v);
      return fetch(BASE + "/api/poptavka", { method: "POST", body: fd, headers: { accept, origin: BASE }, redirect: "manual" });
    };
    const good = { typ: "dum", adresa: "Jaroměř", jmeno: "Petr", kontakt: "petr@example.cz", souhlas: "on" };
    let r = await post({ ...good, kontakt: "x" });
    let j = await r.json();
    ok(r.status === 422 && j.chyby && j.chyby.kontakt, `API 422 s chybou kontaktu`);
    r = await post({ ...good, web: "http://spam" });
    ok(r.status === 200, `API honeypot tiše 200`);
    r = await post(good, "text/html");
    ok(r.status === 303 && r.headers.get("location") === "/odeslano", `API bez JS → 303 ${r.headers.get("location")}`);
    r = await post({ ...good, souhlas: "" }, "text/html");
    ok(r.status === 303 && /chyba=/.test(r.headers.get("location") || ""), `API bez JS s chybou → ${decodeURIComponent(r.headers.get("location") || "")}`);
    const g = await fetch(BASE + "/api/poptavka");
    ok(g.status === 405 || g.status === 404, `GET /api/poptavka → ${g.status}`);
  }

  await b.close();
  console.log(fails ? `\n${fails} chyb` : "\nVše v pořádku");
  process.exit(fails ? 1 : 0);
})();
