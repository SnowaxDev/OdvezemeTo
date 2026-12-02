# OdvezemeTo.cz — brand-spec (web v1.0)

Zdroj pravdy: skill `odvezemeto` (Brand Intelligence v1.0) + `rodina-znacek`.
Startovní kit `odvezemeto-claude-code-kit.zip` nebyl k dispozici — `references/design-system.md`
z kitu zatím nezapracován. Až bude, porovnat tokeny níže.

## Assety
| Asset | Soubor |
|---|---|
| Logo na tmavém (originál PNG) | `assets/odvezemeto-brand/logo-on-ink.png` |
| Logo na světlém (originál PNG) | `assets/odvezemeto-brand/logo-on-light.png` |
| Ikona (vektor přepsaný 1:1 z PNG) | `assets/odvezemeto-brand/icon.svg` |
| Wordmark na webu | HTML text Montserrat 800: „Odveze" ink / bílá + „meTo.cz" violet / air |
| Před/po fotky | **CHYBÍ** — nafotit první 3 zakázky (stejné místo, stejný úhel, stejné světlo) |

## Design Read
```yaml
artifact: vícestránkový web místní služby (marketing + poptávka „cena z fotek")
audience: dědicové a rodiny seniorů (často 45–70 let, mobil), prodávající, pronajímatelé; B2B realitky/SVJ
visual-language: klidný humanistický „utility" styl — otevřený rámeček + odsunutý blok, vzduch, prázdný prostor
mode: greenfield (bez existujícího webu k dispozici)
visual-variance: 5   # signature tvary, ale žádné experimenty — důvěra > efekt
motion-intensity: 3  # jen posun doprava („ven"), reduced-motion respektován
information-density: 4  # velké písmo 18px, jeden úkol na sekci, čitelné pro starší
asset-dependence: 7  # před/po fotky jsou hlavní důkaz → poctivé placeholdery do doby nafocení
brand-fidelity: 9
```

## Tokeny — paleta v2 „Noc & světlo" (zvoleno 12/2026, nahrazuje v1.0)
Kontrasty ověřeny (WCAG 2.2 AA). Rytmus stránky = střídání noc / chalk / lila bloků.

| Token | Hodnota | Použití | Kontrast |
|---|---|---|---|
| `--ink` (noc) | `#140D22` | text, hero, tmavé sekce, hlavička, patička | 17.8:1 na chalk |
| `--paper` (chalk) | `#FAF8F4` | světlé pozadí – teplá bílá „prázdné místnosti" | |
| `--white` | `#FFFFFF` | karty, formuláře | |
| `--violet` | `#7B3CF0` | **jen akce**: primární tlačítka, aktivní stavy, logo | bílá na ní 5.6:1 |
| `--violet-deep` | `#5A22C8` | odkazy, hover | 7.9:1 na chalk |
| `--air` (lila) | `#CDB8FF` | akcent na noci, lila bloky (`.section--wash`) s tmavým textem | 10.7:1 na noci |
| `--air-dim` | `#BEB2DE` | sekundární text na noci | 9.6:1 |
| `--muted` | `#5C536B` | sekundární text, eyebrow | 6.8:1 na chalk |
| `--field` | `#857C96` | hrany formulářových prvků (WCAG 1.4.11) | 3.95:1 na bílé |
| `--field-ink` | `#6F6489` | hrany UI na noci | 3.5:1 |
| `--error` | `#B3261E` | chyba – vždy s textem a ikonou | 6.5:1 na bílé |
| `--line` | `#E6E0EC` | jen dekorativní linky | |
| `--clutter` | `#8B857D` | **jen** strana PŘED / plný prostor | |
| `--wa` | `#25D366` | WhatsApp (text `#140D22`) | |

Zákazy beze změny: žádná zelená / modrá / tyrkys / oranžová / jiskrová žlutá (sesterské značky). Na noci nikdy fialový text – jen bílá / lila.

### Audit barev (critique-color, v1 → v2)
- **Kontrast textu:** v1 prošla, v2 prošla (vše ≥ 4.5:1).
- **UI hrany:** v1 selhala (inputy a volby 1.31:1, drop zóna 1.95:1), v2 opraveno: `--field` 3.95:1.
- **Rytmus sekcí:** v1 paper / white / wash měly mezi sebou 1.08–1.16:1, takže stránka splývala; v2 má noc / chalk / lila s 1.6–17.8:1.
- **Sémantika:** ve v1 dělala fialová akce, dekoraci, eyebrow i chybu; ve v2 je fialová jen akce, eyebrow šedý a chyba `--error` + text + ikona.
- **Forced colors:** dekorace (giant, krabičky) se skryjí, obrysová čísla se vykreslí systémovou barvou.

Brand film `reel-udelame-misto` je přerenderovaný v paletě v2 (12/2026).

Typo: Montserrat 800/900 nadpisy (h1 clamp 2.6–5.2rem, -0.025em), Montserrat 700 eyebrow/labels;
Manrope 400–700 text, základ 18px / 1.6.

Prostor: 8pt mřížka (`--s1` 8px … `--s8` 128px). Max šířka 1200px, text 68ch.

Signature:
- karty `border-radius: 16px 4px 16px 16px` (ostřejší pravý horní „výstupní roh")
- posunutý stín bez blur: `6px 6px 0` ink / violet-deep
- schodový předěl mezi sekcemi (`.stairs`)
- pohyb vždy doprava (hover `translateX(4px)`, šipky →)
- otevřený rámeček (ikona) jako dekorativní motiv kolem obsahu

## Otevřené TODO (blokuje spuštění — viz skill sekce 12)
- `[TELEFON]` — vlastní číslo nebo sdílené se SeknuTo? (v HTML označeno `data-todo="telefon"`)
- `[E-MAIL]` — doplnit
- doména — odvezemeto.cz obsazená (záloha vynesemeto.cz)
- formulář nemá backend (`action` placeholder) — napojit (Formspree / vlastní endpoint)
- „doklad o likvidaci" se NEPOUŽÍVÁ, dokud není ISPOP + stanovisko KÚ KHK → jen „doložíme, kam věci skončily"
- „Odvoz kusu" se nepropaguje jako samostatná přeprava (koncese ŽÚ)
- žádné ceny veřejně (případná výchozí cena jen po schválení majitelem)
- IČO, sídlo, zásady ochrany osobních údajů — doplnit
