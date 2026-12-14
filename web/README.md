# OdvezemeTo.cz – produkční web (Astro + Vercel)

Produkční verze webu. Design a texty jsou převzaté 1:1 ze statického prototypu v kořeni repa (`src/`, `css/`, `js/`),
který zůstává zdrojem pravdy pro design. Nové změny se dělají už tady ve `web/`.

## Co je hotové
| Oblast | Stav |
|---|---|
| 15 stránek + 404 | `src/pages/*.astro`, čisté URL (`/vyklizeni-bytu`), skutečný stav 404 |
| Layout, hlavička, patička | `src/layouts/Base.astro`, `src/components/` |
| Formulář „Cena z fotek“ | `src/components/QuoteForm.astro` → `POST /api/poptavka` |
| Backend poptávky | `src/pages/api/poptavka.ts` + `src/lib/poptavka.ts` (validace zod, e-maily) |
| Fotky | na klientu se zmenší na ~1600 px JPEG (fotka z mobilu ~5 MB → ~0,5 MB), max 12 fotek, posílají se majiteli jako přílohy |
| Antispam | honeypot, limit 5 poptávek / 10 min na IP, volitelně Cloudflare Turnstile |
| Bez JavaScriptu | formulář funguje klasickým POSTem → stránka `/odeslano` |
| Písma | uložená přímo na webu (@fontsource), žádné Google Fonts |
| SEO | canonical, JSON-LD, `sitemap-index.xml`, `robots.txt`, `og.png` 1200×630 |
| Firemní údaje | **jediné místo:** `src/config/firma.ts` (dokud je `null`, web ukazuje placeholder) |

## Spuštění
```bash
cd web
npm install
npm run dev            # http://localhost:4321 – bez RESEND_API_KEY se poptávka jen vypíše do konzole
npm run build          # → dist/ a .vercel/output/
```

## Testy
```bash
npm test                                   # validace, e-maily, limit požadavků
npx astro check                            # typy
python3 -I ../tools/lint.py --site dist/client   # pravidla značky (po buildu)
node tests/e2e.cjs http://localhost:4321   # prohlížeč: 14 stránek × 1440/390, formulář, API (běžící dev server)
node tests/resend-mock.cjs                 # odeslání e-mailů proti falešnému Resend (bez jiného dev serveru)
```
Vše běží i v GitHub Actions (`.github/workflows/web.yml`).

## Nasazení na Vercel
1. Vercel → New Project → repo `OdvezemeTo`, **Root Directory: `web`** (framework Astro se pozná sám).
2. Environment Variables (viz `.env.example`):
   - `SITE_URL`: skutečná doména (odvezemeto.cz je obsazená, záloha vynesemeto.cz)
   - `RESEND_API_KEY`, `POPTAVKA_TO` (e-mail majitele), `POPTAVKA_FROM` (adresa na ověřené doméně v Resend)
   - volitelně `PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`
3. Bez `RESEND_API_KEY` formulář v produkci poptávku **odmítne** s hláškou (aby se tiše neztratila).

## Před spuštěním doplnit
- `src/config/firma.ts`: telefon, e-mail, WhatsApp, IČO, sídlo, provozovatel
- GDPR stránka: lhůty, zpracovatelé (Vercel = hosting, Resend = e-mail), datum účinnosti
- reálné fotky před/po místo placeholderů `.ba__ph`
- po získání domény: `SITE_URL` a ověření domény v Resend

## Fáze 2 (zatím ne)
Ukládání poptávek do databáze a administrace (nová / naceněno / termín / hotovo), fotky ve Vercel Blob místo příloh, analytika bez cookies.
