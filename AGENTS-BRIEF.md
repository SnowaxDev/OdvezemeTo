# Brief pro stavbu stránek OdvezemeTo.cz

Stavíme finální design celého webu OdvezemeTo.cz (vyklízení bytů, domů, pozůstalostí, sklepů — Dvůr Králové nad Labem).
Statický web, česky, 100 % diakritika.

## POVINNÉ ČTENÍ (než napíšeš řádek)
1. `/root/.claude/skills/synced/e49253e6-5873-405d-99d0-9cfdfe64b3c2_151cd975-cd7b-4570-b203-50b0e1710838/odvezemeto/SKILL.md` — celý brand (tón, služby, pravidla sekce 8 a 13 jsou zákon)
2. `brand-spec.md` — tokeny, signature, otevřená TODO
3. `css/styles.css` — hotová knihovna komponent (POUŽÍVEJ JI)
4. `src/pages/index.html` — referenční stránka: takhle vypadá struktura, rytmus sekcí a tón

## Jak stránka vzniká
- Píšeš JEN `src/pages/<soubor>.html` s front-matter:
  ```
  ---
  title: … | OdvezemeTo.cz        (≤ 65 znaků, s lokalitou Dvůr Králové, kde dává smysl)
  desc: …                          (140–160 znaků, obsahuje „cena z fotek do 24 hodin")
  page: <klíč>                     (byt|dum|sklep|pozustalost|prodej|najemnik|svj|jak|realitky|onas|faq|kontakt|legal|404)
  url: <soubor>.html
  schema: {JSON-LD na jednom řádku}   (Service / FAQPage / BreadcrumbList dle stránky; nevymýšlej telefon, adresu, recenze)
  ---
  <obsah uvnitř <main>, bez header/footer>
  ```
- Hlavička, navigace, patička, mobilní lišta se doplní samy.
- Značky: `{{stairs:}}` / `{{stairs:stairs--ink}}` / `{{stairs:stairs--ink stairs--flip}}` / `{{stairs:stairs--wash}}` (schodový předěl; barva = barva NÁSLEDUJÍCÍ sekce, `--flip` když se vracíš z tmavé);
  `{{form:ID:TYP}}` sdílený formulář cena z fotek (ID unikátní na stránce, TYP = byt|dum|sklep|pozustalost|firma předvybere volbu);
  `{{cta}}` nebo `{{cta|Vlastní nadpis s <span class="hl">akcentem</span>|Vlastní odstavec}}` závěrečný tmavý CTA pás.
- Build jedné stránky: `cd /home/user/odvezemeto-web && python3 build.py <soubor>.html` (NIKDY bez argumentu — běží paralelně další agenti).
- Screenshot: `node tools/shot.js /home/user/odvezemeto-web/site/<soubor>.html /tmp/claude-0/-home-user/3362760e-6be1-54ef-a418-9d8ffad5578d/scratchpad/<x>.png 1440` (a 390 pro mobil). Vypisuje overflowX a JS chyby — musí být 0 a []. Fullpage je vysoký: rozřež přes PIL (`python3 -I`) na kusy ~1800 px a prohlédni Read toolem.

## Komponenty (všechny v styles.css)
Layout: `.section` (+ `--white` `--wash` `--ink` + `on-ink`, `--tight`), `.wrap`, `.wrap--narrow`, `.split` (+ `--rev` `--top`), `.grid-2/3/4`, `.stack`, `.head` (+`.center`), `.measure`.
Hero podstránky: `<section class="page-hero"><div class="wrap">` + `<ol class="crumbs">` + `.eyebrow` + `h1` (s `<span class="hl">`) + `.lead` + `.btn-row` + volitelně `.promises`. Může být `.split` s `.ba` vpravo.
Typo: `.eyebrow`, `.lead`, `.hl` (akcent ve fialové / air na tmavé).
Tlačítka: `.btn` (primární, JEDNO primární CTA na sekci), `.btn--ghost`, `.btn--air` (na ink), `.btn--light`, `.link-arrow`.
Karty: `.card` (posunutý stín ink), `.card--violet`, `.card--flat`, `a.card` s `.card__go`, `.card__tag`, `.mark` (ikonová dlaždice, jednoduché čárové SVG 30×30, stroke currentColor 2.4–2.6).
Proces: `<ol class="steps">` s `<li class="step">` (první `.step--key`) — max 4 kroky.
Seznamy: `.checks`, `.checks--no`. Tabulka: `.incl`. Fakta: `.facts` > `.fact` > `.fact__big`. Trail: `.trail` > `.trail__item` > `.trail__pct`.
Callout: `.callout` (ink), `.callout--soft` (světlý) + volitelně `svg.frame-deco` (zkopíruj z index.html).
Před/po: `.ba` (zkopíruj celý blok z index.html včetně range inputu a `.todo-tag`). Fotky zatím nejsou → poctivý placeholder.
FAQ: `.faq` > `details` > `summary` + `.faq__a`. Regiony: `.towns`. Formulář: `.form-card` kolem `{{form:…}}`, sekce s `id="cena-z-fotek"`.
Reveal animace: `.reveal` (+ `reveal-d1..d3`) — střídmě.

## Pravidla (porušení = předělat)
- Barvy JEN z palety. Žádný inline hex mimo paletu, žádná zelená/modrá/oranžová/žlutá. Na ink nikdy fialový text (jen bílá / `--air`).
- ŽÁDNÉ konkrétní ceny ani „od X Kč". Místo toho „Cenu z fotek pošleme do 24 hodin."
- Každá stránka: háček cena z fotek do 24 h (+ případně hotovo do 7 dní), jedno primární CTA „Pošlete fotky / Chci cenu z fotek", před/po kde to jde.
- NIKDY „doklad o likvidaci" → jen „doložíme, kam věci skončily" / vážní lístky.
- „Odvoz kusu" (samostatná přeprava jednoho kusu) NEPROPAGOVAT.
- Slova zakázaná o věcech zákazníka: harampádí, krámy, bordel, smetí. U pozůstalosti zakázáno: nebožtík, po zemřelém, likvidace pozůstalosti.
- Pozůstalost = citlivý režim: bez tlaku, bez emoji, bez hodnocení stavu, „Je nám líto Vaší ztráty." jednou, rodina nemusí být u vyklízení, nic nevyhodíme bez dohody, dědictví jen jemný dotaz.
- Vykání, „Vy/Vám/Vaše" s velkým V v oslovení. Žádné emoji na webu.
- Nevymýšlej: recenze, hodnocení, počty zakázek, loga klientů, jména týmu, roky praxe, telefon, e-mail, IČO. Chybějící údaj = `<span class="ph-val" data-todo="…">[TELEFON]</span>` nebo `.todo-tag`.
- Nebezpečný odpad neodvážíme — zprostředkujeme. Smyjemeto dělá vysokotlak venku, NE úklid interiéru. Cross-sell sesterských značek max jedna věta na konci, jen kde dává smysl (Před prodejem: zahrada SeknuTo + mytí ploch Smyjemeto), bez jejich barev.
- Žádné nové sekce/stránky nad zadání. Žádná výplň — každý blok musí mít důvod.
- Interní ceník a provize partnerům jsou interní (provize: „odměnu za doporučení domluvíme" — konkrétní částku nezveřejňovat, rozhodne majitel).
- NEUPRAVUJ sdílené soubory (`css/styles.css`, `src/partials/*`, `js/main.js`, `build.py`, cizí stránky). Když opravdu potřebuješ novou komponentu, zapiš minimální CSS do `css/extra-<tvoje písmeno>.css` a nahlas to v reportu — integruje se centrálně. Inline `style=""` jen pro drobné odsazení.
- Rytmus: střídej pozadí sekcí (paper / white / wash / ink), max jedna tmavá sekce + CTA pás na stránku, h1 ≤ ~6 slov.

## Report
Na konci vrať: seznam stránek, co obsahují (sekce v pořadí), případné extra CSS, a vše, co je nejisté nebo chybí od majitele.

---

# V3 — „Noc & světlo" + experimentální layout (PLATÍ PŘEDNOSTNĚ)

Paleta se změnila (tokeny v `:root` ve styles.css; staré názvy proměnných zůstaly). Hero a `.page-hero` jsou teď automaticky tmavé (noc #140D22), `.section--wash` je sytý lila blok (#CDB8FF) s tmavým textem, hlavička je tmavá. **Referenční stránka je nový `src/pages/index.html`** — přečti ji celou, ukazuje všechny nové komponenty v akci.

## Nové komponenty (styles.css sekce „V3", logika js/layout.js — funguje automaticky, stačí markup)
- `.giant` — obří obrysové slovo v pozadí tmavé sekce, parallax doprava. Vlož jako první dítě sekce s `position:relative;isolation:isolate;overflow:hidden` (page-hero to má): `<span class="giant giant--bottom" aria-hidden="true">slovo</span>` (`--top` / `--bottom`, `--light` na světlém pozadí). 1 slovo, max ~8 znaků, česky, k tématu stránky.
- `.ribbon` — běžící páska doprava (rychlost reaguje na scroll). Markup zkopíruj z index.html (role="marquee", aria-label se seznamem; položky střídej `ribbon__item` / `ribbon__item--o`, mezi nimi `ribbon__sep`). Varianty: default fialová šikmá, `ribbon--ink`, `ribbon--flat` (rovná). Max 1 na stránku. Obsah = věcné výčty (prostory, kroky, obce), žádné sliby navíc.
- `.bento` + `.tile` (`tile--ink`, `tile--air`, `tile--violet`, `tile__k`, `tile__go`, `tile__box` krabička odjede na hover, `tile__frame`). Pozice `t-a`…`t-g` jsou nadefinované pro 7 dlaždic (3 velké + 4 malé); pro jiný počet použij vlastní `style="grid-column:span N;grid-row:span M"` na 12sloupcové mřížce (≥1100px; pod tím se skládá).
- `.hsteps[data-hscroll]` — kroky, které se na desktopu přišpendlí a jedou horizontálně podle scrollu (lišta s krabičkou dole). Markup z index.html (`hsteps__sticky` > `.wrap.hsteps__head` + `ol.hsteps__track` > `li.hpanel` / `li.hpanel hpanel--ink` + `.hsteps__rail`). Na mobilu se samo složí pod sebe. Max 1 na stránku, 3–5 panelů.
- `.opening` > `.opening__inner.section.section--ink.on-ink` — tmavý blok, který se při scrollu „otevře" z rámečku na plnou šířku.
- `.bigfacts` > `.bigfact` (`bigfact__n` číslo, `bigfact__u` jednotka, `p`) — obří obrysová čísla, naplní se fialovou. Jen pravdivá čísla z brandu (24 h, 7 dní, 48 h express, 30 km…), nic nevymýšlej.
- `.ssplit` > `.ssplit__side` (sticky nadpis vlevo) + obsah vpravo — pro FAQ, seznamy, delší obsah.
- `.page-hero--light` — světlá varianta hero pro citlivé stránky.
- Barevná sémantika: fialová = akce/odkazy; eyebrow je teď šedý; chyby formuláře řeší `--error` + text + ikona (už v CSS).

## Úkol pro každou stránku
Přestavět layout na experimentální úroveň homepage — dynamický rytmus světlá/tmavá/lila, velké typo, asymetrie. Každá stránka by měla mít **aspoň 3 z**: giant v hero, ribbon, bento/tile mřížku místo obyčejné grid-3/grid-4 karet, hsteps tam kde jsou kroky, opening pro tmavou sekci, bigfacts tam kde jsou čísla, ssplit pro FAQ. **Ale ne copy-paste homepage** — kompozice musí sloužit obsahu stránky a stránky se mají lišit.
- Zachovej veškerý obsah/texty (můžeš zkrátit duplicity), formulář `{{form:…}}` s `id="cena-z-fotek"`, crumbs, schema, front-matter.
- Pořád platí všechna brand pravidla výše. Pozůstalost: citlivý režim — `.page-hero--light`, žádná páska, žádný giant, žádné hscroll/opening, minimum pohybu; jen jemná vylepšení rytmu a typografie.
- `{{stairs:…}}` za hero už není potřeba (hero je tmavé) — použij jen tam, kde opravdu dává smysl; barva = barva následující sekce. Pozor na dvě stejné tmavé sekce za sebou.
- Neměň sdílené soubory (css/js/partials/build.py). Chybí-li ti komponenta, napiš minimální CSS do `css/extra-<písmeno>.css` a nahlas.
- Ověření: `python3 build.py <soubor>`, pak `node tools/scroll-shots.js <soubor>.html <out-prefix> 1440` a `... 390` (snímky v reálném viewportu na několika pozicích scrollu, vypíše overflowX a JS chyby — musí být 0 a []). Prohlédni je Read toolem (slep si je do archů přes PIL). `python3 -I tools/lint.py` musí být 0 nálezů pro tvoje stránky.
