# OdvezemeTo.cz – produkční web (Astro + Vercel)

Statické stránky (Astro) + serverové routy formuláře „Cena z fotek do 24 hodin“ na Vercelu.
Design a obsah 1:1 podle prototypu v3 „Noc & světlo“ v kořeni repa (`../src`, `../css`, `../js`).

## Rychlý start
```bash
npm ci
npm run dev            # http://localhost:4321 – bez .env běží formulář v MOCK režimu (nic se neodesílá)
npm run build          # → dist/ (statické stránky v dist/client)
```

## Kontroly (totéž běží v CI: `.github/workflows/ci.yml`)
```bash
npx astro check        # typy
npm run build && npm run lint:brand   # pravidla značky nad buildem (ceny, zakázaná slova, paleta, odkazy, h1…)
npm test               # unit testy API (validace, antispam, rate limit, podepsané odkazy, retence)
npx playwright test    # QA 1440/1024/390, přístupnost (axe), interakce, formulář (mock API)
node tests/visual-diff.mjs /tmp/vd 1440,390   # srovnání s prototypem (nejdřív `python3 build.py` v kořeni)
```
Lokálně je Chromium předinstalované; v CI se instaluje přes `npx playwright install --with-deps chromium`.

## Struktura
| Cesta | Co to je |
|---|---|
| `src/pages/*.astro` | 15 stránek + `poptavka/[stav]` (výsledek odeslání bez JS) |
| `src/pages/api/` | `poptavka`, `upload`, `foto/[...path]`, `cron/retence`, `dev/mock-maily` |
| `src/layouts/Base.astro` | head (SEO, og, JSON-LD), hlavička, patička, skripty |
| `src/components/` | layout (Header, Footer, CtaBand, Stairs, Logo), form (QuoteForm), ui (Ph, FaqList) |
| `src/styles/` | `tokens.css` (paleta), `styles.css` (design systém z prototypu), `form-states.css`, `fonts.css` |
| `src/scripts/` | `main.js`, `motion.js`, `layout.js` (interakce z prototypu), `quote-form.js` (formulář) |
| `src/data/` | `site.ts` (firemní údaje → placeholdery), `nav.ts`, `faq.ts` |
| `src/content/faq.json` | časté otázky (content collection) |
| `src/lib/` | backend: schéma (zod), DB (Drizzle/Neon), úložiště (Blob), maily (Resend), bezpečnost |
| `db/migrations/` | SQL migrace |
| `tests/` | `brand-lint.mjs`, `unit/`, `e2e/`, `serve-static.mjs`, `visual-diff.mjs` |
| `docs/` | `backend.md` (architektura, env, retence), `chybi-od-majitele.md` |

Env proměnné: `.env.example` (repo je veřejné – žádné hodnoty v kódu).
