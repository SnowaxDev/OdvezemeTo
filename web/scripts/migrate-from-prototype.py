#!/usr/bin/env python3
"""Jednorázový převod stránek prototypu (../src/pages/*.html) na Astro stránky (src/pages/*.astro).
Spuštění: python3 -I scripts/migrate-from-prototype.py [soubor.html ...]
Po převodu jsou zdrojem pravdy .astro soubory; skript slouží jen pro dohledatelnost migrace."""
import re, json, sys, pathlib
W = pathlib.Path(__file__).resolve().parent.parent
PROTO = W.parent / "src" / "pages"
OUT = W / "src" / "pages"
SITE_KEYS = {"telefon", "email", "whatsapp", "ico", "sidlo", "spravce"}

def clean_url(u):
    m = re.match(r"([\w-]+)\.html(#.*)?$", u)
    if not m: return u
    slug, frag = m.group(1), m.group(2) or ""
    return ("/" if slug == "index" else f"/{slug}/") + frag

def fix_schema(o):
    if isinstance(o, str):
        m = re.match(r"https://odvezemeto\.cz/([\w-]+\.html)?(#.*)?$", o)
        if m: return "https://odvezemeto.cz" + (clean_url(m.group(1)) if m.group(1) else "/") + (m.group(2) or "")
        return o
    if isinstance(o, list): return [fix_schema(x) for x in o]
    if isinstance(o, dict): return {k: fix_schema(v) for k, v in o.items()}
    return o

def convert(path):
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n(.*)", raw, re.S)
    meta, cur = {}, None
    for line in m.group(1).splitlines():
        mm = re.match(r"(\w+):\s?(.*)", line)
        if mm and mm.group(1) in ("title", "desc", "page", "url", "schema"):
            cur = mm.group(1); meta[cur] = mm.group(2)
        elif cur: meta[cur] += "\n" + line
    body = m.group(2).strip()
    used = set()
    def form(x):
        used.add("QuoteForm"); typ = x.group(2)
        return f'<QuoteForm id="{x.group(1)}"' + (f' typ="{typ}"' if typ else "") + " />"
    body = re.sub(r"\{\{form:(\w+)(?::(\w+))?\}\}", form, body)
    def stairs(x):
        used.add("Stairs"); return f'<Stairs cls="{x.group(1).strip()}" />'
    body = re.sub(r"\{\{stairs:([^}]*)\}\}", stairs, body)
    def cta(x):
        used.add("CtaBand")
        if x.group(1) is None: return "<CtaBand />"
        return f'<CtaBand>\n  <Fragment slot="h">{x.group(1)}</Fragment>\n  <Fragment slot="p">{x.group(2)}</Fragment>\n</CtaBand>'
    body = re.sub(r"\{\{cta(?:\|(.*?)\|(.*?))?\}\}", cta, body, flags=re.S)
    body = re.sub(r'href="([\w-]+\.html(?:#[^"]*)?)"', lambda x: f'href="{clean_url(x.group(1))}"', body)
    body = re.sub(r'(src|poster)="assets/', r'\1="/assets/', body)
    def ph(x):
        k = x.group(2)
        if k not in SITE_KEYS: return x.group(0)
        used.add("Ph"); st = x.group(1) or x.group(3)
        return f'<Ph k="{k}"' + (f' style="{st}"' if st else "") + " />"
    body = re.sub(r'<span class="ph-val"(?: style="([^"]*)")? data-todo="(\w+)"(?: style="([^"]*)")?>[^<]*</span>', ph, body)
    TXT = {"[TELEFON]": "telefon", "[E-MAIL]": "email", "[WHATSAPP]": "whatsapp"}
    def ph2(x):
        used.add("Ph"); st = x.group(1)
        return f'<Ph k="{TXT[x.group(2)]}"' + (f' style="{st}"' if st else "") + " />"
    body = re.sub(r'<span class="ph-val"(?: style="([^"]*)")?>(\[TELEFON\]|\[E-MAIL\]|\[WHATSAPP\])</span>', ph2, body)
    if "{" in re.sub(r"<(QuoteForm|Stairs|CtaBand|Ph)[^>]*>", "", body):
        print(f"  ! {path.name}: složené závorky v obsahu – zkontrolovat ručně")
    schema = meta.get("schema", "").strip()
    imports = ['import Base from "../layouts/Base.astro";']
    for c, p in [("QuoteForm", "form/QuoteForm"), ("Stairs", "layout/Stairs"), ("CtaBand", "layout/CtaBand"), ("Ph", "ui/Ph")]:
        if c in used: imports.append(f'import {c} from "../components/{p}.astro";')
    fm = ["---", "// Převedeno z prototypu src/pages/" + path.name, *imports]
    if schema:
        fm.insert(2, 'import { withSite } from "../data/site";')
        fm.append("const schema = withSite(" + json.dumps(fix_schema(json.loads(schema)), ensure_ascii=False) + ");")
    fm.append("---")
    attrs = f'title={json.dumps(meta["title"], ensure_ascii=False)} desc={json.dumps(meta["desc"], ensure_ascii=False)} page="{meta.get("page","")}"'
    if schema: attrs += " schema={schema}"
    if meta.get("page") == "404": attrs += " noindex"
    out = "\n".join(fm) + f"\n<Base {attrs}>\n{body}\n</Base>\n"
    name = path.stem + ".astro"
    (OUT / name).write_text(out, encoding="utf-8")
    print("  ", path.name, "→", name)

if __name__ == "__main__":
    files = [PROTO / f for f in sys.argv[1:]] or sorted(PROTO.glob("*.html"))
    for f in files: convert(f)
