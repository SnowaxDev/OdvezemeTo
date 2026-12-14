/**
 * Poptávka „Cena z fotek“: validace a sestavení e-mailů.
 * Čistá logika bez sítě – testuje se v tests/poptavka.test.mjs.
 */
import { z } from "zod";

export const TYPY = {
  byt: "Byt",
  dum: "Dům",
  sklep: "Sklep / garáž / půda",
  pozustalost: "Byt po blízkém",
  firma: "Firma / SVJ",
  jine: "Něco jiného",
} as const;

/** Limity fotek. Klient fotky před odesláním zmenší (~1600 px), Vercel bere max 4,5 MB na požadavek. */
export const LIMITY = {
  maxFotek: 12,
  maxVelikostFotky: 4 * 1024 * 1024,
  maxCelkem: 4.2 * 1024 * 1024,
  typy: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"],
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEFON = /^\+?[\d\s()-]{9,20}$/;

export function druhKontaktu(v: string): "email" | "telefon" | null {
  const s = v.trim();
  if (EMAIL.test(s)) return "email";
  if (TELEFON.test(s) && s.replace(/\D/g, "").length >= 9) return "telefon";
  return null;
}

const text = (max: number) => z.string().trim().max(max, "Text je příliš dlouhý.");

export const schema = z.object({
  typ: z.enum(Object.keys(TYPY) as [keyof typeof TYPY, ...(keyof typeof TYPY)[]]).optional().catch(undefined),
  adresa: text(200).min(2, "Napište prosím, kde to je – stačí obec."),
  patro: text(100).optional().default(""),
  jmeno: text(100).min(2, "Jak Vás máme oslovit?"),
  kontakt: text(120).refine((v) => druhKontaktu(v) !== null, "Bez kontaktu Vám cenu nepošleme. Napište telefon nebo e-mail."),
  poznamka: text(3000).optional().default(""),
  souhlas: z.literal("on", { message: "Bez souhlasu Vám cenu poslat nemůžeme." }),
  zdroj: text(40).optional().default(""),
});

export type Poptavka = z.infer<typeof schema>;

export interface Fotka { name: string; type: string; size: number; data: Uint8Array }

/** Pole formuláře → chybové hlášky podle názvu pole. */
export function validuj(data: Record<string, string>):
  | { ok: true; poptavka: Poptavka }
  | { ok: false; chyby: Record<string, string> } {
  const r = schema.safeParse(data);
  if (r.success) return { ok: true, poptavka: r.data };
  const chyby: Record<string, string> = {};
  for (const i of r.error.issues) {
    const k = String(i.path[0] ?? "form");
    if (!chyby[k]) chyby[k] = i.message;
  }
  return { ok: false, chyby };
}

/** Kontrola fotek. Vrací chybovou hlášku, nebo null. */
export function zkontrolujFotky(fotky: { type: string; size: number }[]): string | null {
  if (fotky.length > LIMITY.maxFotek) return `Pošlete prosím nejvýš ${LIMITY.maxFotek} fotek.`;
  let celkem = 0;
  for (const f of fotky) {
    if (!LIMITY.typy.includes(f.type)) return "Fotky prosím pošlete jako obrázky (JPG, PNG, HEIC).";
    if (f.size > LIMITY.maxVelikostFotky) return "Jedna z fotek je moc velká. Zkuste ji poslat menší.";
    celkem += f.size;
  }
  if (celkem > LIMITY.maxCelkem) return "Fotky jsou dohromady moc velké. Pošlete jich méně, zbytek domluvíme.";
  return null;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function predmetMajiteli(p: Poptavka): string {
  const typ = p.typ ? TYPY[p.typ] : "Poptávka";
  return `Nová poptávka: ${typ} – ${p.adresa}`.slice(0, 140);
}

/** E-mail majiteli: všechny údaje + fotky v příloze. */
export function emailMajiteli(p: Poptavka, pocetFotek: number, odkazyFotek: string[] = []) {
  const radky: [string, string][] = [
    ["Co vyklidit", p.typ ? TYPY[p.typ] : "neuvedeno"],
    ["Adresa / obec", p.adresa],
    ["Patro a výtah", p.patro || "–"],
    ["Jméno", p.jmeno],
    ["Kontakt", p.kontakt],
    ["Poznámka", p.poznamka || "–"],
    ["Fotky", pocetFotek ? `${pocetFotek} v příloze` : "bez fotek"],
    ["Formulář", p.zdroj || "–"],
  ];
  const druh = druhKontaktu(p.kontakt);
  const odpoved = druh === "email" ? `mailto:${p.kontakt}` : `tel:${p.kontakt.replace(/[^\d+]/g, "")}`;
  const html = `<div style="font-family:Arial,sans-serif;color:#140D22;max-width:640px">
<h2 style="margin:0 0 12px">${esc(predmetMajiteli(p))}</h2>
<p style="margin:0 0 16px;color:#5C536B">Slib: písemná cena do 24 hodin od přijetí.</p>
<table cellpadding="8" style="border-collapse:collapse;width:100%">${radky
    .map(([k, v]) => `<tr><th align="left" style="border-bottom:1px solid #E6E0EC;width:160px;vertical-align:top">${esc(k)}</th><td style="border-bottom:1px solid #E6E0EC;white-space:pre-wrap">${esc(v)}</td></tr>`)
    .join("")}</table>
${odkazyFotek.length ? `<p>Fotky online:<br>${odkazyFotek.map((u, i) => `<a href="${esc(u)}">fotka ${i + 1}</a>`).join("<br>")}</p>` : ""}
<p style="margin-top:20px"><a href="${esc(odpoved)}" style="background:#7B3CF0;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Odpovědět zákazníkovi</a></p>
</div>`;
  const textovy = radky.map(([k, v]) => `${k}: ${v}`).join("\n") +
    (odkazyFotek.length ? `\n\nFotky online:\n${odkazyFotek.join("\n")}` : "");
  return { html, text: textovy };
}

/** Potvrzení zákazníkovi (jen když nechal e-mail). U pozůstalosti citlivý tón, bez emoji. */
export function emailZakaznikovi(p: Poptavka) {
  const uvod = p.typ === "pozustalost"
    ? "Je nám líto Vaší ztráty. Děkujeme, že jste se na nás obrátili."
    : "Děkujeme, Vaši poptávku i fotky máme.";
  const odstavce = [
    `Dobrý den,`,
    uvod,
    `Do 24 hodin Vám pošleme písemnou cenu a návrh termínu. Kdyby z fotek něco nebylo jasné, ozveme se dřív.`,
    p.typ === "pozustalost" ? "Termín je na Vás. Nic nevyhodíme bez dohody." : "",
    `Shrnutí: ${p.typ ? TYPY[p.typ] + ", " : ""}${p.adresa}`,
    `S pozdravem\nOdvezemeTo.cz – Prostor bez starostí`,
  ].filter(Boolean);
  return {
    predmet: "Poptávku máme – cenu pošleme do 24 hodin | OdvezemeTo.cz",
    text: odstavce.join("\n\n"),
    html: `<div style="font-family:Arial,sans-serif;color:#140D22;max-width:560px;line-height:1.6">${odstavce
      .map((o) => `<p>${esc(o).replace(/\n/g, "<br>")}</p>`)
      .join("")}</div>`,
  };
}
