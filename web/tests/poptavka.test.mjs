import { test } from "node:test";
import assert from "node:assert/strict";
import { validuj, zkontrolujFotky, druhKontaktu, emailMajiteli, emailZakaznikovi, LIMITY } from "../src/lib/poptavka.ts";
import { povolit } from "../src/lib/rate-limit.ts";

const zaklad = { typ: "byt", adresa: "Dvůr Králové, Legionářská", jmeno: "Jana", kontakt: "jana@example.cz", souhlas: "on" };

test("platná poptávka projde", () => {
  const r = validuj(zaklad);
  assert.equal(r.ok, true);
});

test("chybějící povinná pole mají české hlášky podle pole", () => {
  const r = validuj({ typ: "byt" });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.chyby).sort(), ["adresa", "jmeno", "kontakt", "souhlas"]);
  assert.match(r.chyby.souhlas, /souhlasu/);
});

test("kontakt: telefon i e-mail ano, nesmysl ne", () => {
  assert.equal(druhKontaktu("+420 730 588 372"), "telefon");
  assert.equal(druhKontaktu("730588372"), "telefon");
  assert.equal(druhKontaktu("jana@example.cz"), "email");
  assert.equal(druhKontaktu("zavolejte mi"), null);
  assert.equal(druhKontaktu("12345"), null);
  assert.equal(validuj({ ...zaklad, kontakt: "nevím" }).ok, false);
});

test("neznámý typ se ignoruje, nepadá", () => {
  const r = validuj({ ...zaklad, typ: "hack" });
  assert.equal(r.ok, true);
  assert.equal(r.poptavka.typ, undefined);
});

test("limity fotek", () => {
  const f = (size, type = "image/jpeg") => ({ size, type });
  assert.equal(zkontrolujFotky([f(500_000), f(400_000)]), null);
  assert.match(zkontrolujFotky([f(1000, "application/pdf")]), /obrázky/);
  assert.match(zkontrolujFotky(Array.from({ length: LIMITY.maxFotek + 1 }, () => f(1000))), /nejvýš/);
  assert.match(zkontrolujFotky([f(3_000_000), f(3_000_000)]), /dohromady/);
});

test("e-mail majiteli escapuje HTML a obsahuje údaje", () => {
  const r = validuj({ ...zaklad, poznamka: "<script>alert(1)</script>" });
  const m = emailMajiteli(r.poptavka, 3);
  assert.ok(!m.html.includes("<script>"));
  assert.ok(m.html.includes("&lt;script&gt;"));
  assert.ok(m.text.includes("3 v příloze"));
});

test("potvrzení u pozůstalosti: citlivý tón, bez emoji", () => {
  const r = validuj({ ...zaklad, typ: "pozustalost" });
  const z = emailZakaznikovi(r.poptavka);
  assert.match(z.text, /Je nám líto Vaší ztráty/);
  assert.match(z.text, /Nic nevyhodíme bez dohody/);
  assert.doesNotMatch(z.text, /[\u{1F300}-\u{1FAFF}]/u);
  assert.doesNotMatch(z.text, /\d+\s?Kč/);
});

test("rate limit: 5 za 10 minut na IP", () => {
  const t = 1_000_000;
  for (let i = 0; i < 5; i++) assert.equal(povolit("1.2.3.4", t + i), true);
  assert.equal(povolit("1.2.3.4", t + 10), false);
  assert.equal(povolit("5.6.7.8", t + 10), true);
  assert.equal(povolit("1.2.3.4", t + 11 * 60 * 1000), true);
});
