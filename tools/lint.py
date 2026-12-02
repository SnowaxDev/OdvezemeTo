#!/usr/bin/env python3
"""Brand lint OdvezemeTo: python3 -I tools/lint.py  (kontroluje site/*.html + css)"""
import re, pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent
SITE = R / "site"
PALETTE = {"7a3be0", "5b26b8", "1f1530", "c4adff", "f7f5fb", "645a75", "e4deee", "8b857d", "25d366", "ffffff", "fff", "000", "000000",
           # odvozené tóny deklarované v :root
           "f1ebfc", "dccdf8", "2a1f40", "423658", "bdb1dc", "eceae6",
           "7b3cf0", "5a22c8", "140d22", "cdb8ff", "faf8f4", "5c536b", "e6e0ec", "857c96", "6f6489", "b3261e", "efe9fb", "221737", "3b2f55", "beb2de", "ece8e1"}
BANNED = [r"harampád", r"\bkrám", r"bordel", r"\bsmetí", r"nebožt", r"po zemřel", r"likvidace pozůstalost", r"doklad o likvidaci"]
PRICE = re.compile(r"\d[\d\s]*\s?(Kč|,-)|\bod\s+\d+\s?Kč", re.I)
EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿]")
problems = []
pages = sorted(SITE.glob("*.html"))
names = {p.name for p in pages}
for p in pages:
    html = p.read_text(encoding="utf-8")
    text = re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", html, flags=re.S)
    low = text.lower()
    for b in BANNED:
        for m in re.finditer(b, low):
            ctx = low[max(0, m.start()-60):m.end()+40].replace("\n", " ")
            # povolený kontext: vysvětlení, že doklad o likvidaci NEslibujeme
            problems.append(f"{p.name}: zakázané slovo '{b}' … {ctx.strip()}")
    for m in PRICE.finditer(text):
        problems.append(f"{p.name}: cena? '{m.group(0).strip()}'")
    for m in EMOJI.finditer(text):
        if m.group(0) not in "→↔–✓":
            problems.append(f"{p.name}: emoji/symbol {m.group(0)!r}")
    for m in re.finditer(r"#([0-9a-fA-F]{3,8})\b", re.sub(r'href="[^"]*"|id="[^"]*"|url\(#[^)]*\)', "", html)):
        h = m.group(1).lower()
        if h not in PALETTE and not re.fullmatch(r"[0-9a-f]{3}|[0-9a-f]{6}", h) is None:
            pass
        if re.fullmatch(r"[0-9a-f]{3}|[0-9a-f]{6}", h) and h not in PALETTE:
            problems.append(f"{p.name}: barva mimo paletu #{h}")
    for m in re.finditer(r'href="([^"#:]+\.html)(#[^"]*)?"', html):
        if m.group(1) not in names:
            problems.append(f"{p.name}: rozbitý odkaz {m.group(1)}")
        elif m.group(2):
            tgt = (SITE / m.group(1)).read_text(encoding="utf-8")
            if f'id="{m.group(2)[1:]}"' not in tgt:
                problems.append(f"{p.name}: kotva {m.group(1)}{m.group(2)} neexistuje")
    if p.name != "404.html" and p.name != "ochrana-osobnich-udaju.html" and "24 hodin" not in text and "24 h" not in text:
        problems.append(f"{p.name}: chybí háček 'cena z fotek do 24 hodin'")
    if html.count("<h1") != 1:
        problems.append(f"{p.name}: počet h1 = {html.count('<h1')}")
    ids = re.findall(r'\sid="([^"]+)"', html)
    dup = {i for i in ids if ids.count(i) > 1}
    if dup: problems.append(f"{p.name}: duplicitní id {sorted(dup)}")
    t = re.search(r"<title>(.*?)</title>", html).group(1)
    if len(t) > 70: problems.append(f"{p.name}: title {len(t)} znaků")
    for v in re.findall(r"\b(vám|vás|váš|vaše|vaši|vašeho|vašich|vašim)\b", text):
        problems.append(f"{p.name}: malé oslovení '{v}'")
for css in (R / "css").glob("*.css"):
    s = css.read_text(encoding="utf-8")
    for m in re.finditer(r"#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b", re.sub(r"url\([^)]*\)", "", s)):
        if m.group(1).lower() not in PALETTE:
            problems.append(f"{css.name}: barva mimo paletu #{m.group(1)}")
problems = list(dict.fromkeys(problems))
print("\n".join(problems) if problems else "OK — žádné problémy")
print(f"\n{len(pages)} stránek, {len(problems)} nálezů")
