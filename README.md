# OdvezemeTo.cz — web (statický prototyp, design v3 „Noc & světlo")

> **Produkční web je ve složce [`web/`](web/README.md)** (Astro + Vercel, funkční formulář „cena z fotek" s odesíláním e-mailů).
> Tento prototyp zůstává zdrojem pravdy pro design.

Vyklízení bytů, domů, pozůstalostí, sklepů a garáží – Dvůr Králové nad Labem a okolí.
Tohle je **finální design jako statický web** (HTML/CSS/JS bez frameworku) – podklad pro produkční kód.

## Struktura
| Cesta | Co to je |
|---|---|
| `src/pages/*.html` | 15 stránek (obsah + front-matter: title, desc, page, url, schema) |
| `src/partials/` | hlavička, patička, formulář „cena z fotek", CTA pás, schody, logo |
| `css/styles.css` | celý design systém: tokeny palety v2, komponenty, motion, V3 layout |
| `js/main.js` | menu, dropdown, formulář, před/po slider |
| `js/motion.js` | vyklízecí místnost (hero), stírání nadpisů, počítadla, kroky, film přehrávač |
| `js/layout.js` | parallax obřích slov, páska (s pauzou), horizontální kroky, otevírání rámečku |
| `assets/` | logo (`odvezemeto-brand/`), video webu (`video/`) |
| `build.py` | sestaví `src/` → `site/` |
| `tools/` | `lint.py` (brand pravidla), `qa-all.js` (overflow/JS chyby/nadpisy), screenshot nástroje |
| `brand-spec.md` | tokeny, kontrasty, audit barev, otevřená TODO |
| `AGENTS-BRIEF.md` | pravidla a komponenty pro další práci |
| `reel-udelame-misto/` | zdroj brand filmu (canvas, `film.js`, hudba `audio/score.py`, docs) |
| `out/reel-udelame-misto/` | finální MP4 (16:9, 9:16), postery, web verze |

## Build a kontrola
```bash
python3 build.py              # → site/
python3 -I tools/lint.py      # brand pravidla: 0 nálezů
node tools/qa-all.js /tmp/qa  # 15 stránek × 1440/390: overflow, JS chyby, nadpisy, h1
```
Otevřít `site/index.html` v prohlížeči (nebo `cd site && python3 -m http.server`).

## Chybí od majitele (blokuje spuštění)
Telefon, e-mail, WhatsApp, IČO a sídlo · backend formuláře · platební podmínky · reálné fotky před/po a fotka týmu ·
finální zásady ochrany osobních údajů · doména (odvezemeto.cz je obsazená) · odměna partnerům. Detail v `brand-spec.md`.
