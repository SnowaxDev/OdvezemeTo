# Co chybí od majitele (placeholdery na webu)

Na webu jsou tyto údaje vidět jako zřetelné placeholdery (`.ph-val`, `.todo-tag`, `data-todo="…"`).
Brand lint (`npm run lint:brand`) je po buildu vypíše. Firemní údaje se doplňují na jednom místě:
`src/data/site.ts` – po vyplnění se automaticky propíšou do patičky, kontaktu, GDPR a JSON-LD (LocalBusiness).

| Údaj | Kde se doplní | Kde je vidět |
|---|---|---|
| Telefon (vlastní, nebo sdílený se SeknuTo?) | `site.telefon` | patička, kontakt, GDPR, stránky výsledku formuláře |
| E-mail | `site.email` | patička, kontakt, GDPR |
| WhatsApp (číslo ve tvaru 420…) | `site.whatsapp` | kontakt, mobilní lišta (tlačítko se zobrazí samo) |
| IČO, sídlo | `site.ico`, `site.sidlo` | patička, GDPR |
| Správce osobních údajů (jméno / firma) | `site.spravce` | GDPR |
| Datum účinnosti zásad | `src/pages/ochrana-osobnich-udaju.astro` | GDPR |
| Poskytovatel e-mailové schránky, účetní | `src/pages/ochrana-osobnich-udaju.astro` | GDPR (zpracovatelé) |
| Právní ověření GDPR (právní základ, předání do USA, smlouvy o zpracování, region dat) | GDPR stránka, `.todo-tag` | GDPR |
| Potvrzení lhůt retence 12 / 24 měsíců | `src/lib/server/retention.ts` + GDPR | GDPR, cron |
| Reálné fotky před/po (stejný úhel) a fotka týmu | komponenty `.ba` na stránkách | homepage, služby, o nás |
| Platební podmínky | zatím nikde – doplnit do FAQ (`src/content/faq.json`) | FAQ |
| Odměna partnerům | `src/pages/pro-realitky.astro` („domluvíme individuálně“) | Pro realitky |
| Doména (odvezemeto.cz obsazená, záloha vynesemeto.cz) | env `SITE_URL` na Vercelu | canonical, sitemap, og:image, odkazy v e-mailech |
| E-mail pro příjem poptávek | env `OWNER_EMAIL` | e-mail s poptávkou |
| Odesílací doména pro e-maily (ověřená v Resendu) | env `MAIL_FROM` | potvrzení zákazníkům |

## Čeká na rozhodnutí / legislativu (texty se NEMĚNÍ, dokud nepřijde rozhodnutí)
- „Doklad o likvidaci“ – až po ohlášení ISPOP a stanovisku KÚ KHK (zatím jen „doložíme, kam věci skončily“).
- „Odvoz kusu“ – až po vyjádření ŽÚ ke koncesi.
- Fakturace na firmy/SVJ a „přehled co darováno/recyklováno“ – ověřit, nebo vypustit.
- Schválení palety v2 a loga.
