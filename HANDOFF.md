# Předání do produkčního kódu

Statický prototyp v tomto repu je **zdroj pravdy pro design a obsah**. Produkční kód má zachovat vzhled, texty a chování, a doplnit backend a data.

## Musí produkce doimplementovat
- **Formulář „cena z fotek"**: zatím `action="#"` a po 700 ms předstírá úspěch. Potřebuje:
  - skutečný endpoint s multipart uploadem fotek (limity velikosti a počtu, komprese)
  - ochranu proti spamu a validaci na serveru
  - chybové stavy pro výpadek sítě
  - e-mail nebo notifikaci majiteli a potvrzení zákazníkovi
- **Firemní údaje**: `[TELEFON]`, `[E-MAIL]`, `[WHATSAPP]` (tlačítko v mobilní liště je zakomentované v `src/partials/footer.html`), IČO, sídlo, údaje v GDPR stránce, platební podmínky.
- **Doména**: canonical URL míří na `odvezemeto.cz`, která je obsazená; záloha je `vynesemeto.cz`.
- **Obrázky**:
  - reálné fotky před/po (stejný úhel) a fotka týmu; teď jsou to placeholdery `.todo-tag`
  - pipeline: AVIF/WebP, `srcset`, lazy loading, pevné rozměry
- **SEO**:
  - 404 s HTTP stavem 404 (v prototypu má jen `noindex`)
  - `sitemap.xml`, `robots.txt`
  - og:image 1200×630
  - doplnit `telephone`/`address` do LocalBusiness, až budou údaje
- **Video**: k verzi se zvukem přidat titulky nebo přepis.

## Chování, které se musí zachovat
- `prefers-reduced-motion`: všechno čitelné a použitelné, animace vypnuté.
- Páska (`.ribbon`): tlačítko pauzy (WCAG 2.2.2), stav se pamatuje v localStorage, pauza i na hover.
- Horizontální kroky (`.hsteps`) se přišpendlí jen při viewportu ≥ 900×720; jinak se zobrazí jako mřížka.
- `body { overflow-x: clip }`, **ne `hidden`**: `hidden` rozbije `position: sticky`.
- Stírání nadpisů: IntersectionObserver sleduje **rodiče**, ne samotný nadpis (clip-path nadpisu vynuluje jeho viditelnou plochu).
- Vyklízecí místnost v hero:
  - generační čítač proti zastaralým časovačům po „Zaplnit znovu"
  - konec až ve chvíli, kdy jsou odnesené všechny kusy
  - tažení neoznačuje text
- Dropdown Služby: první klik po otevření hoverem ho nezavře; Escape vrátí fokus na tlačítko.
- Mobilní menu: fokus zůstává v menu, Escape menu zavře, scroll stránky je zamčený.
- Formulář:
  - chyby jsou propojené s polem přes `aria-describedby`
  - fokus jde na první chybné pole
  - po odeslání jde fokus na hlášku o úspěchu
- Kotva `#cena-z-fotek` na kontaktu je na kartě formuláře, aby nezajela pod hlavičku.

## Výkon (prototyp)
Typická stránka má ~185 kB gzip včetně fontů; homepage navíc nese video ~670–990 kB, které se načítá až při zobrazení.
Snadné výhry:
- fonty hostovat lokálně, osekat na použité znaky a preloadovat 2 řezy nadpisů
- minifikovat CSS a JS
- komprese brotli

## Čeká na rozhodnutí majitele
- „Doklad o likvidaci" až po ISPOP a stanovisku KÚ KHK.
- „Odvoz kusu" až po vyjádření ŽÚ ke koncesi.
- Odměna partnerům (zatím „domluvíme individuálně").
- Fakturace na firmy/SVJ a „přehled co darováno/recyklováno".
- Schválení palety v2 a loga.
