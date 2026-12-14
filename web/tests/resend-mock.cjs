/**
 * Test cesty „e-mail opravdu odchází“: falešný Resend server zachytí, co by se poslalo.
 *   node tests/resend-mock.cjs   (spustí mock na :4999 a vlastní dev server s RESEND_API_URL;
 *                                jiný dev server tohoto projektu nesmí běžet)
 */
const http = require("http");
const { spawn, execSync } = require("child_process");
const got = [];
const srv = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    got.push({ auth: req.headers.authorization, body: JSON.parse(b) });
    res.writeHead(200, { "content-type": "application/json" }); res.end('{"id":"test"}');
  });
}).listen(4999);
const env = { ...process.env, RESEND_API_KEY: "re_test", RESEND_API_URL: "http://127.0.0.1:4999/emails", POPTAVKA_TO: "majitel@example.cz", POPTAVKA_FROM: "OdvezemeTo.cz <poptavky@example.cz>" };
const dev = spawn("npx", ["astro", "dev", "--port", "4322"], { env, stdio: "ignore" });
let fails = 0; const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) fails++; };
(async () => {
  for (let i = 0; i < 40; i++) { try { if ((await fetch("http://localhost:4322/")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const fd = new FormData();
  Object.entries({ typ: "pozustalost", adresa: "Hostinné", jmeno: "Eva", kontakt: "eva@example.cz", souhlas: "on", poznamka: "Klíče u sousedky", zdroj: "poz" }).forEach(([k, v]) => fd.append(k, v));
  fd.append("fotky", new Blob([Buffer.from("/9j/4AAQSkZJRg==", "base64")], { type: "image/jpeg" }), "sklep 1.jpg");
  const r = await fetch("http://localhost:4322/api/poptavka", { method: "POST", body: fd, headers: { accept: "application/json", origin: "http://localhost:4322" } });
  const j = await r.json();
  ok(r.status === 200 && j.ok, `odpověď ${r.status} ${JSON.stringify(j)}`);
  const [m, z] = got;
  ok(got.length === 2, `odeslány 2 e-maily (majitel + potvrzení), skutečně ${got.length}`);
  ok(m && m.auth === "Bearer re_test" && m.body.to[0] === "majitel@example.cz" && m.body.reply_to === "eva@example.cz", "e-mail majiteli: adresát, klíč, reply_to zákazníka");
  ok(m && m.body.attachments.length === 1 && /^fotka-1-sklep_1\.jpg$/.test(m.body.attachments[0].filename), `příloha: ${m && m.body.attachments.map((a) => a.filename)}`);
  ok(m && /Byt po blízkém – Hostinné/.test(m.body.subject) && /Klíče u sousedky/.test(m.body.text), `předmět: ${m && m.body.subject}`);
  ok(z && z.body.to[0] === "eva@example.cz" && /Je nám líto Vaší ztráty/.test(z.body.text), "potvrzení zákazníkovi v citlivém tónu");
  // telefon místo e-mailu → jen e-mail majiteli
  got.length = 0;
  const fd2 = new FormData();
  Object.entries({ typ: "sklep", adresa: "Trutnov", jmeno: "Karel", kontakt: "+420 600 111 222", souhlas: "on" }).forEach(([k, v]) => fd2.append(k, v));
  await fetch("http://localhost:4322/api/poptavka", { method: "POST", body: fd2, headers: { accept: "application/json", origin: "http://localhost:4322" } });
  ok(got.length === 1 && !got[0].body.reply_to, `kontakt telefonem: jen 1 e-mail majiteli (${got.length})`);
  dev.kill(); srv.close();
  try { execSync("npx astro dev stop --port 4322", { stdio: "ignore" }); } catch {}
  console.log(fails ? `\n${fails} chyb` : "\nVše v pořádku");
  process.exit(fails ? 1 : 0);
})();
