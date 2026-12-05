# Backend formuláře „Cena z fotek do 24 hodin“

Stránky jsou statické (`output: "static"`), API routy běží jako Vercel funkce (`export const prerender = false`).

## Architektura

```
prohlížeč (src/scripts/quote-form.js)
  ├─ GET  /api/upload            → { mode: "blob" | "direct" }
  ├─ fotky: zmenšení v prohlížeči (max. 2000 px, JPEG 0.8) a hned nahrání
  │    blob:   POST /api/upload (klientský token) → PUT přímo do Vercel Blob (private)
  │    direct: PUT  /api/upload?draftId=…&pathname=…   (jen MOCK režim)
  └─ POST /api/poptavka (JSON: pole + draftId + photos[] + antispam)
        ├─ zod validace (src/lib/shared/quote-schema.ts – stejné schéma jako klient)
        ├─ antispam: honeypot, čas vyplnění, Turnstile (volitelně), rate limit
        ├─ ověření fotek: cesta poptavky/<draftId>/…, existence v úložišti (head)
        ├─ uložení do Postgresu (inquiries, inquiry_photos, inquiry_events)
        └─ e-maily (Resend): majiteli vždy, zákazníkovi jen při e-mailovém kontaktu
GET /api/foto/<pathname>?exp&sig   podepsaný odkaz z e-mailu majiteli (30 dní) → stream private blobu
GET /api/cron/retence              denně 3:17 UTC (web/vercel.json), Authorization: Bearer CRON_SECRET
```

Kód (`src/lib/server`):

| Soubor | Co dělá |
|---|---|
| `ports.ts` | rozhraní `Db` (poptávky + rate limit), `Storage` (head/get/put/delete/list), `Mailer` (send) |
| `db/drizzle.ts`, `db/memory.ts` | Neon + Drizzle / paměťová DB |
| `storage/blob.ts`, `storage/memory.ts` | Vercel Blob (private) / paměť |
| `mail/resend.ts`, `mail/memory.ts`, `mail/templates.ts` | Resend / paměť, šablony HTML + text |
| `config.ts`, `services.ts` | načtení env, volba režimu real / mock / misconfigured |
| `handlers/*.ts` | logika rout nezávislá na Astru (testuje se přímo) |
| `inquiry.ts` | uložení poptávky + e-maily (selhání e-mailu poptávku neztratí, zapíše se do auditu) |
| `security.ts` | hash IP, rate limit, podpisy odkazů, Turnstile, Bearer |
| `retention.ts` | výpočet `retention_until` a retenční job |

## API

### `POST /api/poptavka` (JSON)

```json
{
  "typ": "byt|dum|sklep|pozustalost|firma|jine (nepovinné)",
  "adresa": "≤ 200", "patro": "≤ 120", "jmeno": "≤ 120", "kontakt": "telefon nebo e-mail",
  "poznamka": "≤ 3000", "souhlas": true,
  "draftId": "UUID vygenerované klientem",
  "photos": [{ "pathname": "poptavky/<draftId>/<uuid>.jpg", "size": 123456, "width": 2000, "height": 1500 }],
  "sourcePage": "/kontakt/", "website": "", "elapsedMs": 15000, "turnstileToken": "…"
}
```

| Stav | Tělo |
|---|---|
| 200 | `{ "ok": true, "id": "<uuid>" }` (i při tichém odmítnutí bota) |
| 400 | `{ "ok": false, "errors": { "<pole>": "česká hláška" } }` – pole: `typ, fotky, adresa, patro, jmeno, kontakt, poznamka, souhlas, turnstile, draftId` |
| 413 | tělo větší než 64 kB |
| 429 | `{ "ok": false, "error": "Teď toho přišlo moc najednou. Zkuste to prosím za chvíli." }` |
| 500 / 503 | `{ "ok": false, "error": "…" }` (503 = chybí konfigurace) |

### `POST /api/poptavka` (multipart, no-JS fallback)

Max. 3 fotky, celkem ≤ 4 MB (limit těla Vercel funkce je ~4,5 MB; větší požadavek Vercel odmítne sám ještě před funkcí). Odpověď je vždy `303`:

| Situace | Location |
|---|---|
| odesláno (i tiché odmítnutí bota) | `/poptavka/odeslano/` |
| chybné / chybějící pole | `/poptavka/chyba/` |
| moc fotek / moc velké / špatný formát | `/poptavka/fotky/` |
| rate limit | `/poptavka/limit/` |
| chyba serveru / chybí konfigurace | `/poptavka/server/` |

### `/api/upload`

- `GET` → `{ mode, maxPhotos, maxBytes, types }`
- `POST` (jen reálný režim) – tělo `{ type: "blob.generate-client-token", payload: { pathname, clientPayload: "{\"draftId\":\"…\"}", multipart: false } }` → `{ type, clientToken }`. Token je omezený na danou cestu, typy `image/jpeg|png|webp|heic|heif`, 10 MB a 10 minut. 400 = cesta nepatří k draftu, 429 = víc než 30 tokenů za hodinu z jedné IP.
- `PUT ?draftId=…&pathname=…` (jen MOCK) – tělo = obrázek, `content-type` = typ → `{ ok, pathname, size }`; 400/413/415/429.

### `GET /api/dev/mock-maily`

Jen v MOCK režimu: odeslané e-maily a uložené poptávky (pro lokální vývoj a e2e testy). V reálném režimu 404.

## Antispam

- **Honeypot** `website` (skrytý mimo obrazovku, `tabindex="-1"`, popisek „Nevyplňujte“) → vyplněný = tichý úspěch.
- **Čas vyplnění** `elapsedMs` (měří klient od načtení formuláře) < 3 s nebo chybí → tichý úspěch. No-JS fallback časovou značku nemá (stránky jsou statické), chrání ho honeypot a rate limit.
- **Rate limit** v tabulce `rate_limits` podle HMAC SHA-256 hashe IP (`IP_HASH_SALT`): 5 poptávek a 30 upload tokenů za hodinu.
- **Cloudflare Turnstile** (volitelně): nastavte `PUBLIC_TURNSTILE_SITE_KEY` (čte se při buildu a vloží widget do formuláře), `TURNSTILE_SITE_KEY` (stejná hodnota) a `TURNSTILE_SECRET_KEY`. Server ověřuje token jen když jsou nastavené oba klíče. Bez JS Turnstile nefunguje, takže no-JS odeslání pak skončí `?chyba=1`.

## Proměnné prostředí

Viz `web/.env.example`. Reálný režim potřebuje: `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `RESEND_API_KEY`, `MAIL_FROM`, `OWNER_EMAIL`, `IP_HASH_SALT`, `PHOTO_LINK_SECRET`; pro cron `CRON_SECRET`. Doporučeno `SITE_URL` (absolutní odkazy na fotky v e-mailu).

Režimy (`src/lib/server/config.ts`):

- **mock** – `MOCK_SERVICES=1`, nebo automaticky když chybí `DATABASE_URL`/`BLOB_READ_WRITE_TOKEN` a `VERCEL_ENV` není nastavené / je `development`.
- **misconfigured** – v produkci a preview chybí konfigurace (nebo je v produkci zapnutý mock) → API vrací 503 a chybu loguje.
- **real** – vše nastaveno.

Server čte jen `process.env` (a při vývoji `.env` přes Vite `loadEnv`); `import.meta.env` záměrně nepoužívá, aby se hodnoty z doby buildu nedostaly do bundlu.

## Lokální vývoj (MOCK)

```bash
cd web
npm install
MOCK_SERVICES=1 npm run dev        # nebo bez .env – mock se zapne sám
# formulář: http://localhost:4321/kontakt/
# odeslané maily: http://localhost:4321/api/dev/mock-maily
npm test                           # vitest (tests/unit)
```

V MOCK režimu se fotky ukládají do paměti procesu dev serveru (po restartu zmizí), e-maily se jen zalogují (`[mock-mail] …`).

## Databáze a migrace

Schéma: `src/lib/server/db/schema.ts`, migrace: `web/db/migrations` (konfigurace `web/drizzle.config.ts`).

```bash
npm run db:generate                 # po změně schématu vygeneruje novou migraci (bez DB)
DATABASE_URL=… npm run db:migrate   # aplikuje migrace na Neon
```

Tabulky: `admin_login_tokens` (hashe přihlašovacích odkazů), `inquiries` (stav `nova|naceneno|termin|hotovo|zruseno`), `inquiry_photos`, `inquiry_events` (audit: `created`, `mail_owner_sent/failed`, `mail_customer_sent/failed`, `status_changed`, `updated`, `reply_sent/failed`, `deleted_by_retention`), `rate_limits`.

## Retence (GDPR)

- `retention_until` = vytvoření + 12 měsíců (stavy nova, naceneno, termin, zruseno); při přechodu na `hotovo` přepočítat na okamžik dokončení + 24 měsíců (`computeRetentionUntil()` a `db.updateStatus()` – použije budoucí administrace).
- `GET /api/cron/retence` (Vercel Cron, denně 3:17 UTC) smaže fotky (blob + řádky) a vynuluje osobní údaje poptávek s prošlou retencí (`deleted_at`), zapíše `deleted_by_retention`.
- Smaže také osiřelé bloby pod `poptavky/` starší 48 h, ke kterým nevznikla poptávka, staré záznamy rate limitu a prošlé přihlašovací odkazy do administrace.
- Ruční spuštění: `curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/retence`.

## Administrace poptávek (`/admin/`)

Stránky jsou SSR (`prerender = false`), do `dist/client` se nedostanou (brand lint je nekontroluje). Kód: `src/middleware.ts`, `src/lib/server/admin/`, `src/pages/admin/`, `src/pages/api/admin/`, `src/layouts/Admin.astro`, `src/styles/admin.css`.

### Přihlášení

- **Magic link** (primárně): `/admin/prihlaseni/` → e-mail z `ADMIN_EMAILS` dostane odkaz `/admin/overit/?t=…`. Stránka vždy odpoví „Pokud je adresa povolená, poslali jsme odkaz.“ (neprozradí, které adresy existují).
  - Token: 32 náhodných bajtů, v DB (`admin_login_tokens`) jen SHA-256 hash, platnost 15 minut, jednorázový.
  - `GET /admin/overit/` token **nespotřebuje** (e-mailové klienty odkazy prefetchují), jen ukáže tlačítko „Přihlásit se“; spotřebuje ho až POST.
  - Odkaz míří na host, na kterém si admin o odkaz požádal (preview i produkce fungují samostatně).
  - V MOCK režimu se mail jen uloží – odkaz je v `/api/dev/mock-maily`. Bez `ADMIN_EMAILS` je v mocku admin `admin@example.test`.
- **Záložní heslo** (volitelně): když je nastavené `ADMIN_PASSWORD_HASH`, na přihlašovací stránce je i e-mail + heslo (e-mail musí být v `ADMIN_EMAILS`). scrypt z `node:crypto`, porovnání v konstantním čase.
- **Rate limit** (magic link i heslo dohromady): 5 pokusů za hodinu z jedné IP a 5 za hodinu na jeden e-mail.

### Session a ochrana

- Cookie `odv_admin` = podepsaný obsah `{email, iat, exp}` (HMAC SHA-256, `SESSION_SECRET`), platnost 7 dní, `HttpOnly; SameSite=Lax; Path=/; Secure` (mimo localhost). Při každém požadavku se znovu ověří, že e-mail je stále v `ADMIN_EMAILS`.
- `src/middleware.ts` chrání `/admin/*` (kromě `/admin/prihlaseni/` a `/admin/overit/`) a `/api/admin/*`: nepřihlášený na HTML → 303 na přihlášení, na API → 401 JSON.
- Mutace jen POSTem a jen ze stejného originu: hlavička `Origin` (jinak `Referer`) musí odpovídat hostu, jinak 403. Astro `security.checkOrigin` (výchozí zapnuto) kontroluje jen formulářové content-typy a požadavek bez `Origin` pustí – naše kontrola je přísnější.
- Odpovědi mají `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY`; stránky i `<meta name="robots" content="noindex, nofollow">`.
- Bez `SESSION_SECRET` (nebo bez `ADMIN_EMAILS`, nebo bez DB) je administrace vypnutá → 503. V MOCK režimu je záložní tajemství.
- Odhlášení: `POST /api/admin/odhlasit` (smaže cookie, přesměruje na `/admin/prihlaseni/?odhlaseno=1`).

### Funkce

- **Přehled** `/admin/` (dashboard, tmavý postranní panel, design „Noc & světlo“; návrh `docs/design/Admin Dashboard v0.html`):
  - **Slib „cena do 24 hodin“** – fronta nových poptávek, nejdéle čekající nahoře, odpočet do 24 h a lišta uběhlého limitu
    (pod 6 h zvýrazněno, po limitu červeně + text). Nad souhrnem pruh upozornění, když nějaké poptávce limit končí / vypršel.
    Jen zvýraznění – nic se neposílá. Logika `src/lib/server/admin/dashboard.ts` (`slaFor`, `SLA_MS`, `SLA_WARN_MS`).
  - Souhrn: čeká na cenu, naceněno, termíny do 7 dní (nejbližší), hotovo za 30 dní (přechody do „hotovo“ podle auditu).
  - Nejbližší termíny (stav Termín, `scheduled_at` od teď), graf počtu poptávek po dnech za 30 dní (SVG, Europe/Prague),
    tok zakázek (Nová → Naceněno → Termín → Hotovo, 3 nejnovější + počet).
  - Tabulka všech poptávek: filtr podle stavu (`?stav=`), hledání ve jménu, adrese a kontaktu (`?q=`, GET formulář, funguje
    bez JS, zvýraznění shody), stránkování po 30 (`?strana=`), štítek „mail selhal“. Klávesa `/` = hledat, klik na řádek = detail.
    Anonymizované poptávky (po retenci) se nezobrazují.
- **Detail** `/admin/poptavka/<id>/`: hlavička se stavem, odpočtem 24 h (u nových) a rychlými akcemi (Zavolat / SMS / Odpovědět).
  Vlevo fotky (první velká, lightbox se šipkami, bez JS nová záložka; podepsané odkazy `/api/foto/…` platné 1 den), údaje
  a historie (`inquiry_events`, nejnovější nahoře). Vpravo (na desktopu přilepený) akční panel:
  - Stav (přepínač, funguje bez JS), interní poznámka k ceně (`price_note`) a termín (`scheduled_at`, čas Europe/Prague). Při změně stavu se přepočítá `retention_until` (hotovo = 24 měsíců od dokončení, jinak 12 měsíců od vytvoření) a zapíše se `status_changed` s e-mailem admina; změna ceny/termínu = událost `updated`.
  - **Odpověď zákazníkovi s cenou** (jen e-mailový kontakt): předvyplněná šablona, majitel doplní cenu a termín (text s „…“ se neodešle), odešle se přes Resend s Reply-To = `OWNER_EMAIL`, události `reply_sent` (s textem) / `reply_failed`. Po odeslání stránka nabídne přepnout stav na Naceněno. U telefonního kontaktu jsou místo formuláře tlačítka Zavolat / SMS.
  - Na mobilu pořadí: fotky, údaje, stav, odpověď, historie. Formuláře fungují bez JavaScriptu (POST na stejnou stránku, po úspěchu přesměrování 303).

### Jak přidat admina

1. Ve Vercelu (Project → Settings → Environment Variables) doplňte e-mail do `ADMIN_EMAILS` (čárkami oddělený seznam), např. `majitel@domena.cz,kolega@domena.cz`.
2. Pokud ještě není, nastavte `SESSION_SECRET` (`openssl rand -hex 32`).
3. Redeploy (proměnné se načtou při startu funkce). Admin se přihlásí na `/admin/prihlaseni/` odkazem z e-mailu (potřebuje funkční Resend: `RESEND_API_KEY`, `MAIL_FROM`).
4. Bez Resendu (např. preview): `printf '%s' 'dlouhé heslo' | npm run -s admin:hash-password` a výsledek uložte do `ADMIN_PASSWORD_HASH`. Heslo je jedno společné; přihlásit se jím může jen e-mail z `ADMIN_EMAILS`.
5. Odebrání admina: smažte e-mail z `ADMIN_EMAILS` a redeploy – jeho session i nevyužité odkazy přestanou platit okamžitě. Odhlásit všechny: změňte `SESSION_SECRET`.

## Obsahová pravidla v e-mailech

Žádné ceny ani sliby navíc, nikdy „doklad o likvidaci“. Potvrzení zákazníkovi: „Fotky máme, děkujeme. Do 24 hodin Vám pošleme písemnou cenu a návrh termínu.“ U typu `pozustalost` navíc jednou „Je nám líto Vaší ztráty.“ Patička: „OdvezemeTo.cz – vyklízení, Dvůr Králové nad Labem a okolí“ (firemní údaje zatím nejsou).

## Nasazení na Vercel
- Projekt `odvezemeto` (Root Directory `web`, funkce v `fra1`), náhledy chráněné přihlášením k Vercelu.
- Build spouští `npm run vercel-build` = `scripts/migrate.mjs` (Drizzle migrace, když je `DATABASE_URL`) + `astro build`.
- Úložiště fotek: Vercel Blob `odvezemeto-fotky` (private, fra1) – `BLOB_READ_WRITE_TOKEN` doplní Vercel.
- Databáze: Neon přes Vercel Marketplace (Storage → Neon, region Frankfurt) – `DATABASE_URL` doplní integrace.
- E-maily: bez `RESEND_API_KEY` se v preview poptávky jen ukládají (událost `mail_*_failed`); v produkci jsou
  `RESEND_API_KEY`, `MAIL_FROM` a `OWNER_EMAIL` povinné (jinak API vrací 503).
