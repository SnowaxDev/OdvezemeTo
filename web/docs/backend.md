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

Tabulky: `inquiries` (stav `nova|naceneno|termin|hotovo|zruseno`), `inquiry_photos`, `inquiry_events` (audit: `created`, `mail_owner_sent/failed`, `mail_customer_sent/failed`, `status_changed`, `deleted_by_retention`), `rate_limits`.

## Retence (GDPR)

- `retention_until` = vytvoření + 12 měsíců (stavy nova, naceneno, termin, zruseno); při přechodu na `hotovo` přepočítat na okamžik dokončení + 24 měsíců (`computeRetentionUntil()` a `db.updateStatus()` – použije budoucí administrace).
- `GET /api/cron/retence` (Vercel Cron, denně 3:17 UTC) smaže fotky (blob + řádky) a vynuluje osobní údaje poptávek s prošlou retencí (`deleted_at`), zapíše `deleted_by_retention`.
- Smaže také osiřelé bloby pod `poptavky/` starší 48 h, ke kterým nevznikla poptávka, a staré záznamy rate limitu.
- Ruční spuštění: `curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/retence`.

## Obsahová pravidla v e-mailech

Žádné ceny ani sliby navíc, nikdy „doklad o likvidaci“. Potvrzení zákazníkovi: „Fotky máme, děkujeme. Do 24 hodin Vám pošleme písemnou cenu a návrh termínu.“ U typu `pozustalost` navíc jednou „Je nám líto Vaší ztráty.“ Patička: „OdvezemeTo.cz – vyklízení, Dvůr Králové nad Labem a okolí“ (firemní údaje zatím nejsou).

## Nasazení na Vercel
- Projekt `odvezemeto` (Root Directory `web`, funkce v `fra1`), náhledy chráněné přihlášením k Vercelu.
- Build spouští `npm run vercel-build` = `scripts/migrate.mjs` (Drizzle migrace, když je `DATABASE_URL`) + `astro build`.
- Úložiště fotek: Vercel Blob `odvezemeto-fotky` (private, fra1) – `BLOB_READ_WRITE_TOKEN` doplní Vercel.
- Databáze: Neon přes Vercel Marketplace (Storage → Neon, region Frankfurt) – `DATABASE_URL` doplní integrace.
- E-maily: bez `RESEND_API_KEY` se v preview poptávky jen ukládají (událost `mail_*_failed`); v produkci jsou
  `RESEND_API_KEY`, `MAIL_FROM` a `OWNER_EMAIL` povinné (jinak API vrací 503).
