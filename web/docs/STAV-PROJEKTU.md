# OdvezemeTo.cz – stav projektu a předávka (k 5. 12. 2026)

> Vstupní dokument pro novou session. Popisuje, co je hotové, jak to funguje, co je rozhodnuté,
> co zbývá a jak vše ověřit. Podrobnosti: `web/README.md`, `web/docs/backend.md`, `web/docs/chybi-od-majitele.md`,
> designové podklady v kořeni (`PROJECT-SUMMARY.md`, `HANDOFF.md`, `brand-spec.md`, `AGENTS-BRIEF.md`).

## 1. Shrnutí
- Produkční web **OdvezemeTo.cz** (vyklízení, Dvůr Králové) postavený v **Astro 7 + Vercel** ve složce `web/`.
- Prototyp v3 „Noc & světlo“ v kořeni repa (`src/`, `css/`, `js/`, `build.py`) je **zdroj pravdy pro design a obsah** a zůstává netknutý.
- Větev **`feat/astro-production`** (pushnutá, PR zatím nevytvořen – jen na pokyn uživatele). CI zelené (run 47217450666).
- Fáze: 1 plán ✅ · 2 frontend ✅ · 3 backend formuláře ✅ (ověřeno v mock režimu, **čeká na Neon** pro ostrý test) ·
  4 admin ✅ v kódu (uživatel chce dokončit až nakonec; čeká na `ADMIN_EMAILS`) · 5 kvalita/CI ✅ · 6 nasazení – preview běží.

## 2. Rozhodnutí (schválená uživatelem – neměnit bez dotazu)
| Téma | Rozhodnutí |
|---|---|
| Stack | Astro (statické stránky + ostrůvky JS), serverové routy na Vercelu (`prerender = false`) |
| Design | 1:1 podle prototypu v3, žádný redesign; CSS přenesené beze změn |
| Umístění | Astro projekt ve `web/`, prototyp v kořeni jako reference |
| DB | **Neon** Postgres + Drizzle ORM |
| Fotky | **Vercel Blob, private**, client upload přímo z prohlížeče (limit těla funkce ~4,5 MB), komprese v prohlížeči |
| E-maily | **Resend** (čeká na ověřenou odesílací doménu) |
| Antispam | honeypot + časová značka (< 3 s) + rate limit v Postgresu; **Turnstile připravený, vypnutý** (zapne env) |
| Admin auth | magic link pro allowlist `ADMIN_EMAILS` + volitelné záložní heslo (`ADMIN_PASSWORD_HASH`) |
| Retence GDPR | 12 měsíců (nevyřízené), 24 měsíců po dokončení (hotovo); denní cron |
| Analytika | Vercel Web Analytics (bez cookies) |
| Pořadí práce | **nejdřív frontend + backend, admin až nakonec** (pokyn uživatele) |

Obsahová pravidla z `PROJECT-SUMMARY.md` sekce 2 platí beze změny (žádné ceny na webu, nikdy „doklad o likvidaci“,
pozůstalost citlivě, vykání s velkým V, česká typografie, nevymýšlet fakta → viditelný placeholder). Repo je **veřejné**:
žádné tajné hodnoty v kódu.

## 3. Co je hotové a jak to funguje

### Frontend (`web/src`)
- 15 stránek převedených skriptem `web/scripts/migrate-from-prototype.py` → `src/pages/*.astro`, čisté URL (`/vyklizeni-bytu/`).
- `src/styles/`: `tokens.css` (paleta), `styles.css` (design systém 1:1 z prototypu), `form-states.css` (stavy formuláře),
  `fonts.css` (@fontsource **soubory podle řezu** – mají unicode-range; subsetové `latin-*.css` NEPOUŽÍVAT, rozbily metriky).
- `src/scripts/`: `main.js`, `motion.js`, `layout.js` (logika z prototypu beze změn: místnost s generačním čítačem, páska
  s pauzou v localStorage, hsteps ≥ 900×720, observer na rodiče u stírání, dropdown/hover fix, focus trap, reduced motion),
  `quote-form.js` (formulář).
- Komponenty: `Header`, `Footer`, `CtaBand`, `Stairs`, `Logo`, `QuoteForm`, `Ph` (placeholder firemních údajů), `FaqList`.
- Data: `src/data/site.ts` (telefon, e-mail, WhatsApp, IČO… = `null` → placeholder; po vyplnění se propíše všude i do JSON-LD),
  `nav.ts`, `faq.ts`; FAQ jako content collection `src/content/faq.json` (26 otázek, FAQPage JSON-LD z kolekce).
- SEO: sitemap (bez 404, admin, poptavka), `robots.txt`, skutečná 404 (HTTP 404, noindex), canonical z `SITE_URL`, og.png 1200×630
  (`scripts/make-og.mjs`), preload písem, plakát filmu jako WebP přes `astro:assets`, titulky filmu `reel-cs.vtt`.
- `/poptavka/{odeslano,chyba,fotky,limit,server}/` – výsledek odeslání formuláře bez JavaScriptu (noindex).
- Přístupnost: logo bez nesouhlasného aria-label, kusy v místnosti min. 24 px (WCAG 2.5.8).
- GDPR stránka aktualizovaná (lokální písma, retence, zpracovatelé Vercel/Neon/Resend + `todo-tag` k právnímu ověření).

### Backend formuláře (`web/src/lib`, `web/src/pages/api`)
- `POST /api/poptavka` (JSON i no-JS multipart), `/api/upload` (Blob token / mock PUT), `GET /api/foto/<path>?exp&sig`
  (HMAC podepsané odkazy na private fotky, 30 dní), `GET /api/cron/retence` (Bearer `CRON_SECRET`, cron `17 3 * * *` ve `web/vercel.json`),
  `GET /api/dev/mock-maily` (jen mock, nikdy na Vercelu).
- Porty `db` / `storage` / `mailer` s implementací real (Drizzle+Neon, Blob, Resend) a mock (paměť). Mock: `MOCK_SERVICES=1`
  nebo automaticky v dev bez DB; v produkci se nikdy nezapne (503).
- E-maily povinné jen v produkci; v preview bez Resendu se poptávka uloží a zapíše se událost `mail_*_failed`.
- Sdílené zod schéma `src/lib/shared/quote-schema.ts`; tabulky `inquiries`, `inquiry_photos`, `inquiry_events`, `rate_limits`,
  `admin_login_tokens`; migrace `web/db/migrations` se spouští při buildu (`npm run vercel-build` → `scripts/migrate.mjs`).
- Server čte env jen přes `process.env` (import.meta.env by zapekl tajné hodnoty do bundlu – ověřeno).

### Admin (`/admin/`, hotový v kódu, nový dashboard 5. 12. 2026)
- Dashboard podle schváleného návrhu `web/docs/design/Admin Dashboard v0.html`: tmavý panel, hlídání slibu „cena do 24 hodin“
  (jen zvýraznění), souhrn, termíny, graf 30 dní, tok zakázek, tabulka s filtrem a hledáním; nový detail (galerie s lightboxem,
  akční panel). Popis v `web/docs/backend.md` → „Administrace poptávek“.
- Přihlášení magic linkem (token 15 min, jednorázový, spotřeba až POSTem kvůli prefetchi) nebo záložním heslem; session cookie
  `odv_admin` (HMAC, 7 dní); `src/middleware.ts` chrání `/admin/*` a `/api/admin/*` + kontrola Origin.
- Přehled s filtrem stavů, detail s galerií, změna stavu/ceny/termínu (přepočet retence), odpověď zákazníkovi s cenou (jen e-mail).
- Jak přidat admina: `web/docs/backend.md` sekce „Administrace poptávek“.

### Kvalita a CI (`.github/workflows/ci.yml`)
- `npx astro check` 0 chyb · `npm run lint:brand` (tests/brand-lint.mjs nad buildem) 0 nálezů · `npm test` 99/99 ·
  `npx playwright test` 106/106 (QA 1440/1024/390, axe WCAG 2.2 AA, interakce z HANDOFF, formulář a admin proti mock API) ·
  job „Vizuální shoda s prototypem“ (`tests/visual-diff.mjs`, hlídá výšky stránek; výjimka GDPR) · Lighthouse (mobil).
- Statické QA běží přes `tests/serve-static.mjs` (adapter vercel nepodporuje `astro preview`); API testy přes `astro dev --ignore-lock`.
- Pozn. k prostředí agenta: Astro 7 v agentním prostředí pouští dev/preview na pozadí – v popředí s `--ignore-lock`.

## 4. Vercel (tým `snowaxdevs-projects`, team_6MxwssO2rXz2nU2YpNfJHbr9)
- Projekt **`odvezemeto`** (prj_byXFFYORfGMClObyDpHaoqbh8KMH), Root Directory `web`, framework Astro, funkce `fra1`,
  náhledy chráněné přihlášením k Vercelu (Vercel Authentication).
- Náhled větve: https://odvezemeto-git-feat-astro-production-snowaxdevs-projects.vercel.app (vyžaduje přihlášení).
- Blob store `odvezemeto-fotky` (store_WtRNeQYbX51NNmlV, private, fra1) → `BLOB_READ_WRITE_TOKEN` nastaven.
- Nastavené env (production + preview): `SITE_URL`, `BLOB_READ_WRITE_TOKEN`, `IP_HASH_SALT`, `PHOTO_LINK_SECRET`, `CRON_SECRET`,
  `SESSION_SECRET` (náhodné, typ sensitive).
- **Neon připojený** (5. 12. 2026, integrace Vercel Marketplace, store_zI9MCK1VBxZQveUp, AWS eu-central-1): `DATABASE_URL`,
  `DATABASE_URL_UNPOOLED` a další `PG*`/`POSTGRES_*` proměnné pro production + preview doplnila integrace sama.
- **Admin zapnutý** (5. 12. 2026): `ADMIN_EMAILS` + `ADMIN_PASSWORD_HASH` (production + preview, dočasné heslo do zprovoznění
  Resendu – pak vygenerovat nové a hash vyměnit). Přihlášení jen heslem, magic link bez Resendu nedorazí.
- **Chybí:** `RESEND_API_KEY`, `MAIL_FROM`, `OWNER_EMAIL`, volitelně `PUBLIC_TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET_KEY`.
- Produkční větev má být `main` (od posledního nasazení se větev nasazuje jako preview – vypadá to nastavené správně).
- Kontejner agenta nemá přímý přístup na `*.vercel.app` (proxy 403) → ověřovat přes Vercel MCP `web_fetch_vercel_url`
  a `get_runtime_logs`.
  `web_fetch_vercel_url` umí jen GET. Pro POST (zkušební poptávka) existuje cloudové prostředí **„odvezemeto“**,
  které povoluje `odvezemeto-git-feat-astro-production-snowaxdevs-projects.vercel.app` – novou session spouštět v něm.
- Ověřeno 5. 12. 2026 (dpl_979m82T3…): build log „[migrace] databáze je aktuální.“, `GET /api/upload` → `mode: "blob"`.
  Zkušební poptávka z formuláře (uživatel, náhled větve): uložena do Neonu (id 4642c9dc…), v runtime logu očekávané
  „e-mail majiteli se nepodařilo odeslat … chybí RESEND_API_KEY“; Blob store obsahuje 2 soubory (~147 kB).
  **Backend formuláře je na náhledu ověřený proti ostrému Neonu + Blobu**, chybí jen Resend.

## 5. Další kroky (v tomto pořadí)
> Aktuální plán spuštění a audit: **`web/docs/PLAN-SPUSTENI.md`** (blokery A1–A5, SEO po spuštění, obsah).

1. **Po připojení Neonu**: ověřit, že je v projektu `DATABASE_URL` (Vercel MCP `filter_project_envs`), nechat proběhnout nové nasazení
   (Redeploy v dashboardu, nebo push skutečné změny – nikdy prázdný commit), zkontrolovat v build logu „[migrace] databáze je aktuální.“,
   pak přes `web_fetch_vercel_url` ověřit `GET /api/upload` → `{mode:"blob"}` a odeslat zkušební poptávku (JSON POST bez fotek,
   s `elapsedMs` ≥ 3000) → 200 `{ok:true}`; v runtime logu očekávat `mail_*_failed` (bez Resendu). Ideálně i upload fotky.
2. Resend, až majitel rozhodne doménu (odvezemeto.cz obsazená, záloha vynesemeto.cz): `RESEND_API_KEY`, `MAIL_FROM`, `OWNER_EMAIL`.
3. Doplňování údajů od majitele (`web/docs/chybi-od-majitele.md`) – vše na jednom místě `web/src/data/site.ts`.
4. Admin (poslední): `ADMIN_EMAILS` (+ případně `ADMIN_PASSWORD_HASH`), ověřit přihlášení na náhledu.
5. Doména a produkce: `SITE_URL` na finální doménu, přidat doménu ve Vercelu, ověřit cron v záložce Cron Jobs, PR do `main` jen na pokyn.

## 6. Jak ověřit lokálně
```bash
cd web && npm ci
npx astro check && npm run build && npm run lint:brand && npm test && npx playwright test
python3 ../build.py && node tests/visual-diff.mjs /tmp/vd 1440,1024,390   # prototyp musí být sestavený
```
Commity: česky, zakončit řádky `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` a `Claude-Session: …`.
