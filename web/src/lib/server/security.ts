/** Bezpečnost: hash IP, rate limit, podepsané odkazy na fotky, Turnstile, ověření cron tokenu. */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { RateLimiter } from "./ports";

export const hmacHex = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

/** IP nikdy neukládáme v čitelné podobě – jen HMAC SHA-256 se solí. */
export const hashIp = (ip: string, salt: string) => hmacHex(salt, `ip:${ip}`);

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/* ---------- rate limit (pevné hodinové okno) ---------- */

export const RATE_LIMITS = {
  poptavka: { limit: 5, windowMs: 60 * 60 * 1000 },
  upload: { limit: 30, windowMs: 60 * 60 * 1000 },
  /** žádosti o přihlášení do administrace (magic link i heslo) – zvlášť podle IP a podle e-mailu */
  admin_login_ip: { limit: 5, windowMs: 60 * 60 * 1000 },
  admin_login_email: { limit: 5, windowMs: 60 * 60 * 1000 },
} as const;

export async function checkRateLimit(
  db: RateLimiter, bucket: keyof typeof RATE_LIMITS, ipHash: string, now = new Date(), scale = 1,
): Promise<{ allowed: boolean; count: number; limit: number }> {
  const { windowMs } = RATE_LIMITS[bucket];
  const limit = RATE_LIMITS[bucket].limit * scale;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const count = await db.hit(`${bucket}:${ipHash}`, windowStart);
  return { allowed: count <= limit, count, limit };
}

/* ---------- podepsané odkazy na private fotky ---------- */

export const PHOTO_LINK_DAYS = 30;

const photoSig = (secret: string, pathname: string, exp: number) =>
  createHmac("sha256", secret).update(`foto:${pathname}:${exp}`).digest("base64url");

/** Vrátí relativní cestu `/api/foto/<pathname>?exp=…&sig=…`. */
export function signPhotoPath(pathname: string, secret: string, now = new Date(), days = PHOTO_LINK_DAYS): string {
  const exp = Math.floor(now.getTime() / 1000) + days * 24 * 3600;
  const encoded = pathname.split("/").map(encodeURIComponent).join("/");
  return `/api/foto/${encoded}?exp=${exp}&sig=${photoSig(secret, pathname, exp)}`;
}

export function verifyPhotoSignature(
  pathname: string, exp: string | null, sig: string | null, secret: string, now = new Date(),
): "ok" | "expired" | "invalid" {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp)) return "invalid";
  const expected = photoSig(secret, pathname, Number(exp));
  if (!safeEqual(expected, sig)) return "invalid";
  if (Number(exp) * 1000 < now.getTime()) return "expired";
  return "ok";
}

/* ---------- Cloudflare Turnstile (volitelné) ---------- */

export async function verifyTurnstile(
  secretKey: string, token: string | undefined, ip: string | null, fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret: secretKey, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

/* ---------- Bearer token (cron) ---------- */

export function checkBearer(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const h = request.headers.get("authorization") ?? "";
  return safeEqual(h, `Bearer ${secret}`);
}
