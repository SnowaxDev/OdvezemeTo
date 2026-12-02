#!/usr/bin/env python3
"""Statický build: src/pages/*.html + src/partials -> site/
Syntaxe ve stránkách:
  front-matter mezi '---' (title, desc, page, url, schema)
  {{stairs:CLASSES}}        schodový předěl
  {{form:ID:TYP}}           sdílený formulář cena z fotek (TYP předvybere volbu)
  {{cta}} / {{cta|H|P}}     závěrečný CTA pás (volitelně vlastní nadpis a text, HTML povoleno)
"""
import re, shutil, pathlib, sys
R = pathlib.Path(__file__).resolve().parent
SRC, OUT = R / "src", R / "site"
P = {n: (SRC / "partials" / f"{n}.html").read_text(encoding="utf-8") for n in
     ["head", "header", "footer", "logo", "stairs", "form", "cta"]}
SUB = {"byt", "dum", "sklep", "pozustalost", "prodej", "najemnik", "svj"}

def logo(i): return P["logo"].replace("{{id}}", i).strip()

def form(m):
    fid, typ = m.group(1), (m.group(2) or "")
    s = P["form"].replace("{{id}}", fid)
    return re.sub(r"\{\{chk:(\w+)\}\}", lambda x: " checked" if x.group(1) == typ else "", s)

def cta(m):
    h, p = m.group(1), m.group(2)
    s = P["cta"]
    def fill(x):
        key, default = x.group(1), x.group(2)
        return (h if key == "h" and h else p if key == "p" and p else default)
    return re.sub(r"\{\{([hp])\|(.*?)\}\}", fill, s, flags=re.S)

def build(path):
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n(.*)", raw, re.S)
    if not m: sys.exit(f"chybí front-matter: {path.name}")
    meta = {}
    cur = None
    for line in m.group(1).splitlines():
        mm = re.match(r"(\w+):\s?(.*)", line)
        if mm and mm.group(1) in ("title", "desc", "page", "url", "schema"):
            cur = mm.group(1); meta[cur] = mm.group(2)
        elif cur: meta[cur] += "\n" + line
    body = m.group(2)
    body = re.sub(r"\{\{stairs:([^}]*)\}\}", lambda x: P["stairs"].replace("{{cls}}", x.group(1)).strip(), body)
    body = re.sub(r"\{\{form:(\w+)(?::(\w+))?\}\}", form, body)
    body = re.sub(r"\{\{cta(?:\|(.*?)\|(.*?))?\}\}", cta, body, flags=re.S)
    schema = meta.get("schema", "").strip()
    schema = f'<script type="application/ld+json">{schema}</script>' if schema else ""
    url = meta.get("url", path.name)
    head = (P["head"].replace("{{title}}", meta["title"]).replace("{{desc}}", meta["desc"])
            .replace("{{url}}", "" if url == "index.html" else url).replace("{{schema}}", schema))
    page = meta.get("page", "")
    if page == "404":  # chybová stránka: neindexovat, bez canonical
        head = re.sub(r'<link rel="canonical"[^>]*>', '<meta name="robots" content="noindex, follow">', head)
    header = P["header"].replace("{{page}}", page).replace("{{logo:h}}", logo("h"))
    if page:
        header = header.replace(f'data-nav="{page}"', f'data-nav="{page}" aria-current="page"')
    if page in SUB:
        header = header.replace('class="nav__trigger"', 'class="nav__trigger" style="color:var(--violet-deep)"')
    footer = P["footer"].replace("{{logo:f}}", logo("f"))
    html = head + header + body.strip() + "\n" + footer
    left = re.findall(r"\{\{[^}]*\}\}", html)
    if left: sys.exit(f"{path.name}: nevyřešené značky {left}")
    (OUT / path.name).write_text(html, encoding="utf-8")
    return path.name

if __name__ == "__main__":
    only = sys.argv[1:]
    if not only and OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir(exist_ok=True)
    for d in ("css", "js", "assets"):
        shutil.copytree(R / d, OUT / d, dirs_exist_ok=True)
    pages = [SRC / "pages" / n for n in only] if only else sorted((SRC / "pages").glob("*.html"))
    built = [build(p) for p in pages]
    print("built:", ", ".join(built))
