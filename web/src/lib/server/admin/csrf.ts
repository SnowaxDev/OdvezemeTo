/**
 * CSRF ochrana mutací administrace: požadavek musí přijít ze stejného originu.
 * Astro `security.checkOrigin` (výchozí zapnuto) kontroluje jen formulářové content-typy a požadavek
 * BEZ hlavičky Origin pustí; tady jsme přísnější: Origin, jinak Referer, musí odpovídat hostu – bez nich zamítnout.
 */
export function isSameOriginRequest(request: Request, url: URL = new URL(request.url)): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site" || site === "same-site") return false;
  const origin = request.headers.get("origin");
  if (origin && origin !== "null") return origin === url.origin;
  const referer = request.headers.get("referer");
  if (referer) {
    try { return new URL(referer).origin === url.origin; } catch { return false; }
  }
  return false;
}
