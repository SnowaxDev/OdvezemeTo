/** Navigace webu – jeden zdroj pro hlavičku, mobilní menu i patičku. */
export type NavLink = { key: string; href: string; label: string; small?: string; footer?: string };

export const services: NavLink[] = [
  { key: "byt", href: "/vyklizeni-bytu/", label: "Vyklizení bytu", small: "Od garsonky po 4+1" },
  { key: "dum", href: "/vyklizeni-domu/", label: "Vyklizení domu", small: "Celý dům včetně půdy a dvora" },
  { key: "sklep", href: "/sklepy-garaze-pudy/", label: "Sklep, garáž, půda, kůlna", small: "Menší prostory, rychle", footer: "Sklep, garáž, půda" },
];
export const situations: NavLink[] = [
  { key: "pozustalost", href: "/pozustalost/", label: "Vyklizení po blízkém", small: "Citlivě, termín je na Vás" },
  { key: "prodej", href: "/pred-prodejem/", label: "Před prodejem", small: "Vyklizeno do 7 dní, foto před/po" },
  { key: "najemnik", href: "/po-najemnikovi/", label: "Po nájemníkovi", small: "Vyklizení a fotodokumentace" },
  { key: "svj", href: "/firmy-a-svj/", label: "Firmy a SVJ", small: "Sklepy, společné prostory" },
];
export const main: NavLink[] = [
  { key: "jak", href: "/jak-to-funguje/", label: "Jak to funguje" },
  { key: "realitky", href: "/pro-realitky/", label: "Pro realitky", footer: "Pro realitky a správce" },
  { key: "onas", href: "/o-nas/", label: "O nás" },
  { key: "faq", href: "/faq/", label: "Otázky", footer: "Časté otázky" },
  { key: "kontakt", href: "/kontakt/", label: "Kontakt" },
];
export const SUB = new Set([...services, ...situations].map((l) => l.key));
