# Plán spuštění OdvezemeTo.cz (audit 5. 12. 2026)

Audit sestaveného webu (15 veřejných stránek), náhledu na Vercelu a CI. Design „Noc & světlo“ zůstává 1:1 (schváleno) –
z landing page checklistu se přebírá strategie, SEO/AEO a náležitosti ke spuštění, ne vizuální pravidla.

## A. Blokery – bez nich web nespouštět

| # | Co | Proč | Kdo / kde |
|---|---|---|---|
| A1 | **Doména** – potvrdit, že `odvezemeto.cz` je Vaše (v podkladech „obsazená“, ale používáte info@odvezemeto.cz) | canonical, sitemap, og:image, robots i odkazy v e-mailech míří na `SITE_URL` = `https://odvezemeto.cz` | majitel; pak Vercel → Domains + DNS |
| A2 | **Kontaktní údaje**: telefon, e-mail, WhatsApp, IČO, sídlo, správce osobních údajů | na každé stránce je v patičce vidět `[TELEFON]`, `[E-MAIL]`, „IČO a sídlo doplnit“; kontakt má 16 placeholderů | majitel → `web/src/data/site.ts` (propíše se všude i do JSON-LD) |
| A3 | **E-maily (Resend)**: `RESEND_API_KEY`, `MAIL_FROM` (např. `poptavky@odvezemeto.cz`), `OWNER_EMAIL` | v produkci jsou povinné – bez nich formulář vrací 503 a poptávky nechodí; majitel by se o poptávce nedozvěděl | Resend účet + ověření domény (DNS), pak Vercel env |
| A4 | **GDPR stránka**: správce, datum účinnosti, zpracovatelé (e-mailová schránka, účetní), právní ověření | povinné údaje; teď 27 placeholderů | majitel / právník → `ochrana-osobnich-udaju.astro` |
| A5 | **Produkční nasazení**: PR `feat/astro-production` → `main` | produkční větev je `main` | až po A1–A4, na pokyn |

## B. Hned po spuštění (lokální SEO, 1. týden)

1. **Google Business Profile** – nejdůležitější kanál pro „vyklízení Dvůr Králové“: kategorie, oblast působnosti (≈30 km), telefon, odkaz na web, první fotky.
2. **Google Search Console** – ověřit doménu (DNS TXT), odeslat `https://odvezemeto.cz/sitemap-index.xml`.
3. **Firmy.cz + Seznam Webmaster** – v ČR stále velká část lokálního hledání.
4. **Vercel Web Analytics** zapnout (Project → Analytics). Skript už na webu je, teď vrací 404.
5. **Heslo do administrace** vyměnit (dočasné bylo v chatu) – po zprovoznění Resendu stačí přihlášení odkazem.
6. Ověřit v produkci: zkušební poptávka s fotkou → e-mail majiteli + potvrzení zákazníkovi, cron retence v záložce Cron Jobs.

## C. Obsah a konverze (víc poptávek)

| Priorita | Co | Poznámka |
|---|---|---|
| vysoká | **Reálné fotky před/po** (stejný úhel) a fotka týmu | slider před/po je zatím placeholder – největší signál důvěry |
| vysoká | **Telefon** v hlavičce/mobilní liště a tlačítko WhatsApp | zobrazí se samy po vyplnění `site.ts` |
| střední | **Recenze / reference** po prvních zakázkách | nevymýšlet; po GBP recenzích je lze citovat |
| střední | Platební podmínky do FAQ | `src/content/faq.json` |
| nízká | Otevírací doba a GPS do LocalBusiness | po založení GBP |

## D. Technicky hotovo a ověřeno

- SEO: unikátní title (51–63 znaků) a description (140–160) na všech stránkách, canonical, og:image 1200×630, Twitter karta,
  JSON-LD (LocalBusiness, Service, FAQPage, HowTo, BreadcrumbList), sitemap bez 404/admin/poptávka, noindex u výsledků formuláře,
  skutečná 404, žádné rozbité interní odkazy, jeden h1 na stránku, alt u všech obrázků, `lang="cs"`.
- `robots.txt` s absolutní adresou sitemapy (generuje se z `SITE_URL`), PNG favicon + apple-touch-icon, bezpečnostní hlavičky
  (`nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`) ve `web/vercel.json`.
- Přístupnost WCAG 2.2 AA (axe), QA 1440/1024/390 bez přetečení, Lighthouse mobil v CI, reduced motion.
- Backend formuláře ověřen proti Neonu + Blobu na náhledu; administrace s dashboardem běží na náhledu (heslo).

## E. Čeká na rozhodnutí (texty se nemění)

- „Doklad o likvidaci“ – až po ISPOP a stanovisku KÚ KHK.
- „Odvoz kusu“ – až po vyjádření ŽÚ.
- Fakturace firmám/SVJ a „přehled co darováno/recyklováno“ – ověřit, nebo vypustit.
