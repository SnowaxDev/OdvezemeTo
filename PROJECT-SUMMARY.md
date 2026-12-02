# OdvezemeTo.cz: souhrn projektu (design fáze → produkční kód)

> Shrnutí designové fáze (prosinec 2026). Slouží jako jediný vstupní dokument pro novou session, kde se web staví na míru (frontend i backend).
> Podrobnosti najdeš v: `brand-spec.md` (tokeny a kontrasty), `HANDOFF.md` (co musí produkce udělat), `AGENTS-BRIEF.md` (komponenty a pravidla), `README.md` (struktura repa).

---

## 1. Byznys v kostce
- **OdvezemeTo.cz**: místní služba vyklízení nemovitostí a odvozu ze Dvora Králové nad Labem.
  - Vyklízí byty, domy, pozůstalosti, sklepy, půdy, garáže a kůlny; třídí, daruje, recykluje a zametá.
  - Region: Dvůr Králové + zhruba 30 km (Trutnov, Jaroměř, Hostinné, Miletín, Hořice, Nová Paka; Hradec Králové po dohodě).
- **Rodina značek „[sloveso]meTo.cz"**: SeknuTo (zahrada, zelená), Smyjemeto (vysokotlak, modrá), Svarujemeto (svařování, oranžová) a OdvezemeTo jako 4. značka (fialová). Barvy sesterských značek se v OdvezemeTo nikdy nepoužijí; jediná výjimka je WhatsApp `#25D366`.
- **Brand idea:** „Uděláme místo."
  - Slogan: „Prostor bez starostí – OdvezemeTo!"
  - Jedna věta: „Vyklidíme, roztřídíme, odvezeme a uklidíme. Cenu víte do 24 hodin, hotovo do týdne."
- **Tři sliby:**
  1. Cena z fotek do 24 h
  2. Hotovo do 7 dní (express do 48 h, příplatek uvidíte předem v nabídce)
  3. Doložíme, kam věci skončily (vážní lístky)
- **Hlavní konverze:** formulář **„Cena z fotek do 24 hodin"**: typ prostoru, fotky, adresa, patro, jméno, kontakt, poznámka, souhlas.
- **Cílovky:**
  - B2C: dědicové a rodiny seniorů, prodávající, pronajímatelé, majitelé plných sklepů.
  - B2B (zdroj zakázek): realitky, správci SVJ, obce; pohřební služby a domovy seniorů jako doporučitelé.

## 2. Nepřekročitelná obsahová pravidla
- Žádné konkrétní ceny ani „od X Kč". Místo nich: „Cenu z fotek pošleme do 24 hodin".
- Nikdy neslibovat **„doklad o likvidaci"** (až po ISPOP + stanovisku KÚ KHK). Jen „doložíme, kam věci skončily" / vážní lístky.
- **„Odvoz kusu"** nepropagovat jako samostatnou přepravu (čeká se na vyjádření ŽÚ ke koncesi).
- Nebezpečný odpad (azbest, barvy, chemikálie, oleje, léčiva) neodvážíme, zprostředkujeme oprávněnou firmu.
- Zakázaná slova o věcech zákazníka: harampádí, krámy, bordel, smetí. U pozůstalosti zakázáno: nebožtík, po zemřelém, likvidace pozůstalosti.
- **Pozůstalost = citlivý režim:**
  - „Je nám líto Vaší ztráty." jednou, bez tlaku, bez emoji, bez hodnocení stavu
  - nic nevyhodíme bez dohody; rodina nemusí být přítomna
  - dědictví řešit jen jemným dotazem, ne právní radou
- Tón a forma:
  - vykání s velkým V (Vy/Vám/Vaše), 100 % diakritika
  - nezlomitelné mezery po k s v z o u a i, „české uvozovky", spojovník jako en dash s mezerami
- Jedno primární CTA na sekci. Cross-sell sesterských značek max jedna věta, jen kde dává smysl.
- Nevymýšlet fakta: recenze, počty zakázek, jména, roky, telefon. Chybějící údaj = viditelný placeholder.

## 3. Design systém v3 „Noc & světlo" (schváleno)
**Proč tahle paleta:** audit barev ukázal, že paleta v1 (levandulová) měla sekce s kontrastem jen 1.08–1.16:1. Stránka splývala a fialová znamenala všechno najednou. Uživatel si z variant A/B/C vybral **A „Noc & světlo"** a **experimentální** layout.

| Token | Hex | Role |
|---|---|---|
| noc `--ink` | `#140D22` | text, hero, tmavé sekce, hlavička, patička |
| chalk `--paper` | `#FAF8F4` | světlé pozadí (teplá bílá „prázdné místnosti") |
| `--white` | `#FFFFFF` | karty, formuláře |
| `--violet` | `#7B3CF0` | **jen akce**: CTA, aktivní stavy, logo |
| `--violet-deep` | `#5A22C8` | odkazy, hover |
| lila `--air` | `#CDB8FF` | akcent na noci, lila bloky s tmavým textem |
| `--air-dim` | `#BEB2DE` | sekundární text na noci |
| `--muted` | `#5C536B` | sekundární text, eyebrow |
| `--field` / `--field-ink` | `#857C96` / `#6F6489` | hrany formulářů (WCAG 1.4.11) |
| `--error` | `#B3261E` | chyba, vždy s textem a ikonou |
| `--clutter` | `#8B857D` | jen „před" / plný prostor |

- Všechny páry splňují WCAG AA. Na noci nikdy fialový text.
- **Typo:** Montserrat 700/800/900 (nadpisy, h1 až ~9.5rem), Manrope 400–700 (text, základ 18px).
- **Signature prvky:**
  - karty `16px 4px 16px 16px` (ostrý pravý horní „výstupní roh")
  - posunutý stín bez rozmazání
  - schodový předěl
  - **vše se pohybuje doprava (ven)**
  - otevřený rámeček z loga
- **Logo:** ikona (otevřený rámeček + krabice s rychlostními čárami) a wordmark „Odveze" (ink/bílá) + „meTo.cz" (fialová/lila). Soubory jsou v `assets/odvezemeto-brand/` (`icon.svg`, PNG na světlou i tmavou).
- **Rytmus stránky:** tmavé hero, pak střídání chalk / bílá / lila blok / noc; vždy max jedna tmavá sekce + CTA pás.

## 4. Komponenty a interakce (zachovat v produkci)
| Komponenta | Co dělá |
|---|---|
| **Vyklízecí místnost** (homepage hero) | Interaktivní rámeček s 11 kusy nábytku: tažení doprava nebo klik je odnese, gravitace, tlačítko „Vyklidit", konec = místnost se stane logem („Uděláme místo."). Generační čítač chrání proti zastaralým časovačům. |
| **Kinetický h1** | Písmena „místo." se rozestoupí („dělají místo"). |
| **Scroll progress** | Krabička jede po liště pod hlavičkou. |
| **`.giant`** | Obří obrysové slovo v pozadí s parallaxem doprava; tlumené, aby nebojovalo s textem. |
| **`.ribbon`** | Běžící páska doprava, zrychluje se scrollem, **tlačítko pauzy** (WCAG 2.2.2), stav v localStorage. |
| **`.bento` / `.tile`** | Asymetrická mřížka služeb; krabička na hover odjede z dlaždice. |
| **`.hsteps`** | Proces se přišpendlí a jede horizontálně (≥ 900×720 px), jinak mřížka. |
| **`.opening`** | Tmavý blok se při scrollu otevře z rámečku na plnou šířku. |
| **`.bigfacts`** | Obří obrysová čísla (24 / 7 / 48) se naplní fialovou. |
| **`.ssplit`** | Sticky nadpis vlevo, obsah vpravo (FAQ, GDPR obsah). |
| **Stírání nadpisů** | Zleva doprava; observer sleduje **rodiče** (clip-path nadpisu by mu vynuloval viditelnou plochu). |
| **Před/po slider** | Placeholder do doby reálných fotek. |
| **Film přehrávač** | Přehraje se jednou ztlumeně při zobrazení, pak „Přehrát znovu" a „Se zvukem". |
| **Přechody stránek** | View Transitions: stará stránka odjede doprava, hlavička zůstane. |

- `prefers-reduced-motion`: vše se zobrazí ve finálním stavu.
- Forced colors: dekorace se skryjí.
- **Kritická technická lekce:** `body { overflow-x: clip }`, **nikdy `hidden`**, protože `hidden` rozbije `position: sticky`.

## 5. Stránky (15)
| Soubor | Účel | Pozn. |
|---|---|---|
| `index` | homepage | místnost, páska, bento, hsteps, opening, bigfacts, film, FAQ, formulář |
| `vyklizeni-bytu` / `vyklizeni-domu` / `sklepy-garaze-pudy` | služby | formulář s předvybraným typem |
| `pozustalost` | citlivá situace | **světlé hero**, minimum pohybu |
| `pred-prodejem` / `po-najemnikovi` / `firmy-a-svj` | situace a B2B | hsteps, opening, bento |
| `jak-to-funguje` | celý proces, jak fotit, co je v nabídce | |
| `pro-realitky` | partnerský program | odměna „domluvíme individuálně" |
| `o-nas` | editorial, hodnoty, rodina značek | |
| `faq` | 26 otázek v 5 okruzích, sticky navigace | FAQPage schema |
| `kontakt` | formulář nahoře, kanály, region | |
| `ochrana-osobnich-udaju` | GDPR šablona | k doplnění |
| `404` | „Tady je prázdno." | noindex |

Každá stránka má title, description, canonical, JSON-LD (LocalBusiness / Service / FAQPage / BreadcrumbList), jeden h1 a crumbs.

## 6. Brand film „Uděláme místo"
- 15 s, 16:9 (web) + 9:16 (Reels/TikTok/Shorts), 60 fps, −14 LUFS.
- Syntetizovaná lofi-house hudba 112 BPM: D moll (plný sklep) → D dur (prázdná místnost). Bez voiceoveru.
- **Děj:**
  1. „Plný sklep?"
  2. „Byt po rodičích?"
  3. „Pošlete fotky." (reálný screenshot formuláře)
  4. „Cena do 24 hodin."
  5. „Hotovo do 7 dní."
  6. „Uděláme místo." (lila)
  7. Logo, slogan a CTA na noci
- Přerenderováno v paletě v2. Na webu je jako lazy video s verzí se zvukem.
- Zdroj: `reel-udelame-misto/` (canvas `film.js`, `audio/score.py`, docs: shotlist, style guide, critique). Finály: `out/reel-udelame-misto/`.

## 7. Kvalita (stav při předání)
- Brand linter: 0 nálezů. Automatická kontrola: 15 stránek × 1440/390 px = 30/30 ok (overflow, JS chyby, nadpisy, h1).
- Funkční testy: odkazy a kotvy, navigace a klávesnice, formulář (chyby i úspěch), místnost (stres test 300 akcí), film, páska, sticky, reduced motion.
- Opravené zásadní chyby během fáze:
  - sticky rozbité přes `overflow-x: hidden`
  - nadpisy se neodkrývaly kvůli clip-path a observeru
  - koncový stav místnosti přes nábytek po resetu
  - dropdown se zavíral prvním klikem
  - nadpisy na tmavých dlaždicích mizely na hover
  - páska překrytá tlačítkem
- Výkon: ~185 kB gzip na stránku (fonty z Google); homepage navíc video 670–990 kB, načítá se líně.

## 8. Co chybí (blokuje spuštění)
- **Od majitele:**
  - telefon (vlastní, nebo sdílený se SeknuTo?), e-mail, WhatsApp, IČO, sídlo
  - platební podmínky
  - reálné fotky před/po a fotka týmu
  - finální GDPR
  - odměna partnerům
  - schválení palety v2 a loga
- **Doména:** `odvezemeto.cz` je obsazená; záloha `vynesemeto.cz`.
- **Legislativa:** živnost č. 44, ohlášení dopravce odpadu (ISPOP), stanovisko KÚ KHK, dotaz na ŽÚ ke koncesi, pojištění odpovědnosti.
- **Ověřit, nebo vypustit:** „přehled co darováno/recyklováno" (firmy, FAQ), „jedna kontaktní osoba" (rámcová smlouva), fakturace na firmu nebo SVJ.

## 9. Doporučený směr pro produkční kód (k potvrzení v nové session)
- **Frontend:** Astro (statické stránky a ostrůvky JS; přirozeně navazuje na současné HTML/CSS/JS). Design systém převést 1:1: tokeny do CSS proměnných, komponenty jako `.astro` komponenty, obsah stránek do content collections.
- **Backend formuláře:**
  - serverová route (Astro endpoint na Vercelu), multipart upload fotek
  - úložiště fotek: Vercel Blob nebo R2, s kompresí a limity
  - e-mail majiteli a potvrzení zákazníkovi (Resend nebo SMTP)
  - antispam: honeypot, rate limit, Turnstile
  - validace (zod) a uložení poptávky (DB, např. Postgres/Neon nebo Supabase)
- **Admin (fáze 2):** přehled poptávek, stav (nová / naceněno / termín / hotovo), odpověď s cenou.
- **SEO a provoz:**
  - sitemap, robots, skutečná 404, og:image 1200×630
  - fonty hostované lokálně
  - analytika bez cookies (Plausible nebo Vercel Analytics)
- **Hosting:** Vercel (účet je připojený).
- **Zachovat:** všechna pravidla ze sekcí 2 a 4, testy (lint pravidel značky a QA skript převést do CI), přístupnost a reduced motion.
