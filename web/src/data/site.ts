/**
 * Firemní údaje OdvezemeTo.cz.
 * Chybějící údaj = null → na webu se vykreslí viditelný placeholder (komponenta <Ph>)
 * a do JSON-LD se nedostane. Nic nevymýšlet – doplní majitel.
 */
export const site = {
  name: "OdvezemeTo.cz",
  slogan: "Prostor bez starostí – OdvezemeTo!",
  telefon: null as string | null,
  email: null as string | null,
  whatsapp: null as string | null, // mezinárodní formát bez +, např. 420…
  ico: null as string | null,
  sidlo: null as string | null,
  spravce: null as string | null,
  locality: "Dvůr Králové nad Labem",
  areaServed: ["Dvůr Králové nad Labem", "Trutnov", "Jaroměř", "Hostinné", "Miletín", "Hořice", "Nová Paka", "Hradec Králové"],
};

export const placeholders: Record<string, string> = {
  telefon: "[TELEFON]",
  email: "[E-MAIL]",
  whatsapp: "[WHATSAPP]",
  ico: "[doplnit]",
  sidlo: "[doplnit]",
  spravce: "[doplnit jméno nebo název firmy]",
};

/** Kanonická základna URL – doména se rozhodne později (odvezemeto.cz je obsazená). */
export const SITE_URL = (import.meta.env.SITE_URL || process.env.SITE_URL || "https://odvezemeto.cz").replace(/\/$/, "");

/** JSON-LD: nahradí výchozí doménu v URL za SITE_URL a doplní známé firemní údaje. */
export function withSite<T>(schema: T): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(/^https:\/\/odvezemeto\.cz/, SITE_URL);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) o[k] = walk(x);
      if (o["@type"] === "LocalBusiness") {
        if (site.telefon) o.telephone = site.telefon;
        if (site.email) o.email = site.email;
      }
      return o;
    }
    return v;
  };
  return walk(schema) as T;
}
