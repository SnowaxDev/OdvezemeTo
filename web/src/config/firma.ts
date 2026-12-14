/**
 * Firemní údaje OdvezemeTo.cz – JEDINÉ místo, kde se vyplňují.
 * Dokud je hodnota `null`, web ukáže viditelný placeholder (např. „[TELEFON]“)
 * a údaj se nedostane do strukturovaných dat. Nic nevymýšlet – jen skutečné údaje od majitele.
 */
export interface Firma {
  /** Provozovatel: jméno podnikatele nebo název firmy (GDPR, patička). */
  spravce: string | null;
  ico: string | null;
  sidlo: string | null;
  /** Telefon v mezinárodním tvaru, např. "+420 730 588 372". */
  telefon: string | null;
  email: string | null;
  /** WhatsApp číslo jen číslicemi s předvolbou, např. "420730588372". */
  whatsapp: string | null;
}

export const firma: Firma = {
  spravce: null,
  ico: null,
  sidlo: null,
  telefon: null,
  email: null,
  whatsapp: null,
};

export const placeholder: Record<keyof Firma, string> = {
  spravce: "[doplnit jméno nebo název firmy]",
  ico: "[doplnit]",
  sidlo: "[doplnit]",
  telefon: "[TELEFON]",
  email: "[E-MAIL]",
  whatsapp: "[WHATSAPP]",
};

/** Odkaz pro daný údaj (tel:, mailto:, wa.me) nebo null. */
export function firmaHref(k: keyof Firma): string | null {
  const v = firma[k];
  if (!v) return null;
  if (k === "telefon") return "tel:" + v.replace(/[^\d+]/g, "");
  if (k === "email") return "mailto:" + v;
  if (k === "whatsapp") return "https://wa.me/" + v.replace(/\D/g, "");
  return null;
}

/** Zobrazená hodnota (WhatsApp jako čitelné číslo). */
export function firmaText(k: keyof Firma): string | null {
  const v = firma[k];
  if (!v) return null;
  if (k === "whatsapp") {
    const d = v.replace(/\D/g, "");
    return d.startsWith("420") ? "+420 " + d.slice(3).replace(/(\d{3})(?=\d)/g, "$1 ") : "+" + d;
  }
  return v;
}
