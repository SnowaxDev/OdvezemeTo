/**
 * Šablony e-mailů (HTML + textová verze).
 * Barvy jen z palety: #140D22 noc, #FAF8F4, #FFFFFF, #7B3CF0 (jen tlačítko), #5A22C8 odkazy, #5C536B sekundární text.
 * Obsahová pravidla: žádné ceny, žádné sliby navíc, u pozůstalosti jemný tón bez emoji.
 */
import { TYPE_LABELS, type InquiryType, type ContactKind } from "../../shared/quote-schema";

const C = { ink: "#140D22", paper: "#FAF8F4", white: "#FFFFFF", violet: "#7B3CF0", link: "#5A22C8", muted: "#5C536B" };
const FOOTER = "OdvezemeTo.cz – vyklízení, Dvůr Králové nad Labem a okolí";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Obce v regionu – pro předmět e-mailu „Nová poptávka: <typ> – <obec>“. */
const KNOWN_TOWNS = [
  "Dvůr Králové nad Labem", "Dvůr Králové", "Hradec Králové", "Nová Paka", "Trutnov", "Jaroměř",
  "Hostinné", "Miletín", "Hořice", "Vrchlabí", "Úpice", "Kuks", "Choustníkovo Hradiště",
];

/** Odhad obce z volného textu adresy. */
export function guessTown(address: string): string {
  const a = address.trim();
  const lower = a.toLocaleLowerCase("cs");
  for (const t of KNOWN_TOWNS) if (lower.includes(t.toLocaleLowerCase("cs"))) return t;
  const parts = a.split(",").map((p) => p.trim()).filter(Boolean);
  const noDigits = parts.find((p) => !/\d/.test(p));
  const pick = (noDigits ?? parts[0] ?? a).replace(/^\d{3}\s?\d{2}\s+/, "");
  return pick.length > 60 ? `${pick.slice(0, 57)}…` : pick;
}

export const typeLabel = (t: InquiryType | null | undefined) => (t ? TYPE_LABELS[t] : "Typ neuveden");

const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat("cs-CZ", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Prague" }).format(d);

const fmtSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`;

function layout(title: string, inner: string, preheader: string) {
  return `<!doctype html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};color:${C.ink};font-family:Manrope,'Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.55">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="background:${C.ink};color:${C.white};padding:18px 24px;border-radius:16px 4px 0 0;font-family:Montserrat,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:18px">OdvezemeTo.cz</td></tr>
<tr><td style="background:${C.white};padding:24px;border-radius:0 0 16px 16px">${inner}</td></tr>
<tr><td style="padding:16px 8px;color:${C.muted};font-size:13px;text-align:center">${esc(FOOTER)}</td></tr>
</table></td></tr></table></body></html>`;
}

/* ---------- e-mail majiteli ---------- */

export interface OwnerMailData {
  id: string;
  type: InquiryType | null;
  address: string;
  floor: string | null;
  name: string;
  contact: string;
  contactKind: ContactKind;
  note: string | null;
  sourcePage: string | null;
  createdAt: Date;
  photos: { url: string; size: number }[];
  photoLinkDays: number;
}

export function ownerMail(d: OwnerMailData) {
  const subject = `Nová poptávka: ${typeLabel(d.type)} – ${guessTown(d.address)}`;
  const contactHref = d.contactKind === "email" ? `mailto:${d.contact}` : `tel:${d.contact.replace(/\s/g, "")}`;
  const rows: [string, string, string?][] = [
    ["Typ", typeLabel(d.type)],
    ["Adresa", d.address],
    ["Patro a výtah", d.floor || "–"],
    ["Jméno", d.name],
    ["Kontakt", d.contact, contactHref],
    ["Poznámka", d.note || "–"],
    ["Přijato", fmtDate(d.createdAt)],
    ["Odesláno ze stránky", d.sourcePage || "–"],
  ];
  const rowsHtml = rows.map(([k, v, href]) => `<tr>
<td style="padding:8px 12px 8px 0;color:${C.muted};font-size:14px;vertical-align:top;white-space:nowrap">${esc(k)}</td>
<td style="padding:8px 0;vertical-align:top;white-space:pre-wrap">${href ? `<a href="${esc(href)}" style="color:${C.link}">${esc(v)}</a>` : esc(v)}</td></tr>`).join("");
  const photosHtml = d.photos.length
    ? `<ol style="padding-left:20px;margin:8px 0">${d.photos.map((p, i) => `<li style="margin:4px 0"><a href="${esc(p.url)}" style="color:${C.link}">Fotka ${i + 1}</a> <span style="color:${C.muted};font-size:13px">(${fmtSize(p.size)})</span></li>`).join("")}</ol>
<p style="color:${C.muted};font-size:13px;margin:4px 0 0">Odkazy na fotky platí ${d.photoLinkDays} dní.</p>`
    : `<p style="margin:8px 0">Zákazník neposlal žádné fotky.</p>`;
  const btnLabel = d.contactKind === "email" ? "Odpovědět zákazníkovi" : "Zavolat zákazníkovi";
  const inner = `<h1 style="font-family:Montserrat,'Segoe UI',Arial,sans-serif;font-size:22px;line-height:1.25;margin:0 0 16px">${esc(subject)}</h1>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${rowsHtml}</table>
<h2 style="font-family:Montserrat,'Segoe UI',Arial,sans-serif;font-size:17px;margin:24px 0 4px">Fotky (${d.photos.length})</h2>
${photosHtml}
<p style="margin:24px 0 8px"><a href="${esc(contactHref)}" style="display:inline-block;background:${C.violet};color:${C.white};text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px 3px 12px 12px">${btnLabel}</a></p>
<p style="color:${C.muted};font-size:13px;margin:16px 0 0">Zákazníkovi jsme slíbili písemnou cenu a návrh termínu do 24 hodin. ID poptávky: ${esc(d.id)}</p>`;

  const text = [
    subject, "",
    ...rows.map(([k, v]) => `${k}: ${v}`), "",
    `Fotky (${d.photos.length}):`,
    ...(d.photos.length ? d.photos.map((p, i) => `  ${i + 1}. ${p.url} (${fmtSize(p.size)})`) : ["  Zákazník neposlal žádné fotky."]),
    d.photos.length ? `Odkazy na fotky platí ${d.photoLinkDays} dní.` : "", "",
    "Zákazníkovi jsme slíbili písemnou cenu a návrh termínu do 24 hodin.",
    `ID poptávky: ${d.id}`, "", "--", FOOTER,
  ].join("\n");

  return { subject, html: layout(subject, inner, `${d.name}, ${d.contact}`), text };
}

/* ---------- potvrzení zákazníkovi (jen při e-mailovém kontaktu) ---------- */

export interface CustomerMailData { type: InquiryType | null; address: string; photoCount: number }

export function customerMail(d: CustomerMailData) {
  const sensitive = d.type === "pozustalost";
  const lead = d.photoCount > 0 ? "Fotky máme, děkujeme." : "Poptávku máme, děkujeme.";
  const subject = d.photoCount > 0 ? "Fotky máme – OdvezemeTo.cz" : "Poptávku máme – OdvezemeTo.cz";
  const paras = [
    ...(sensitive ? ["Je nám líto Vaší ztráty."] : []),
    `${lead} Do 24 hodin Vám pošleme písemnou cenu a návrh termínu.`,
    "Kdyby z fotek něco nebylo jasné, ozveme se dřív.",
  ];
  const summary: [string, string][] = [
    ["Co vyklízíme", typeLabel(d.type)],
    ["Adresa", d.address],
    ["Počet fotek", String(d.photoCount)],
  ];
  const inner = `<p style="margin:0 0 12px">Dobrý den,</p>
${paras.map((p) => `<p style="margin:0 0 12px">${esc(p)}</p>`).join("")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%;border-collapse:collapse;background:${C.paper};border-radius:16px 4px 16px 16px">
${summary.map(([k, v]) => `<tr><td style="padding:8px 12px;color:${C.muted};font-size:14px;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:8px 12px;vertical-align:top">${esc(v)}</td></tr>`).join("")}
</table>
<p style="margin:16px 0 0">S pozdravem<br>OdvezemeTo.cz</p>`;
  const text = [
    "Dobrý den,", "",
    ...paras.flatMap((p) => [p, ""]),
    ...summary.map(([k, v]) => `${k}: ${v}`), "",
    "S pozdravem", "OdvezemeTo.cz", "", "--", FOOTER,
  ].join("\n");
  return { subject, html: layout(subject, inner, paras[0]), text };
}

/* ---------- administrace ---------- */

export function magicLinkMail(url: string) {
  const subject = "Přihlášení do administrace OdvezemeTo.cz";
  const inner = `<h1 style="font-family:Montserrat,'Segoe UI',Arial,sans-serif;font-size:22px;line-height:1.25;margin:0 0 16px">${esc(subject)}</h1>
<p style="margin:0 0 16px">Pro přihlášení klikněte na tlačítko. Odkaz platí 15 minut a jde použít jen jednou.</p>
<p style="margin:0 0 16px"><a href="${esc(url)}" style="display:inline-block;background:${C.violet};color:${C.white};text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px 3px 12px 12px">Přihlásit se</a></p>
<p style="color:${C.muted};font-size:13px;margin:0">Pokud jste o přihlášení nežádali, e-mail ignorujte.<br><a href="${esc(url)}" style="color:${C.link};word-break:break-all">${esc(url)}</a></p>`;
  const text = [subject, "", "Pro přihlášení otevřete odkaz (platí 15 minut, jen jednou):", url, "",
    "Pokud jste o přihlášení nežádali, e-mail ignorujte.", "", "--", FOOTER].join("\n");
  return { subject, html: layout(subject, inner, "Odkaz pro přihlášení platí 15 minut."), text };
}

/** Odpověď zákazníkovi s cenou – text píše majitel v administraci. */
export function replyMail(body: string) {
  const subject = "Cena za vyklizení – OdvezemeTo.cz";
  const paras = body.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const text = `${body.trim()}\n\n--\n${FOOTER}`;
  return { subject, html: layout(subject, paras, body.trim().split("\n").find((l) => l.trim() && !/^Dobrý den/.test(l)) ?? subject), text };
}
