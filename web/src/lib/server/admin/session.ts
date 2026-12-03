/**
 * Session administrace: podepsaná cookie (HMAC SHA-256, SESSION_SECRET).
 * Obsah {email, iat, exp}; platnost 7 dní. Bez databáze – odvolání = odebrat e-mail z ADMIN_EMAILS
 * (při ověření se kontroluje), nebo změnit SESSION_SECRET (odhlásí všechny).
 */
import { createHmac } from "node:crypto";
import { safeEqual } from "../security";

export const SESSION_COOKIE = "odv_admin";
export const SESSION_DAYS = 7;

export interface AdminSession { email: string; iat: number; exp: number }

const sign = (secret: string, data: string) => createHmac("sha256", secret).update(`session:${data}`).digest("base64url");

export function createSessionValue(email: string, secret: string, now = new Date(), days = SESSION_DAYS): string {
  const iat = Math.floor(now.getTime() / 1000);
  const payload: AdminSession = { email: email.toLowerCase(), iat, exp: iat + days * 24 * 3600 };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(secret, data)}`;
}

export function verifySessionValue(value: string | undefined | null, secret: string, allowed: string[], now = new Date()): AdminSession | null {
  if (!value || value.length > 1024) return null;
  const dot = value.indexOf(".");
  if (dot < 1) return null;
  const data = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  if (!safeEqual(sign(secret, data), sig)) return null;
  let s: AdminSession;
  try { s = JSON.parse(Buffer.from(data, "base64url").toString("utf8")); } catch { return null; }
  if (!s || typeof s.email !== "string" || typeof s.exp !== "number") return null;
  if (s.exp * 1000 <= now.getTime()) return null;
  if (!allowed.includes(s.email.toLowerCase())) return null;
  return s;
}

/** Secure jen mimo localhost (lokální vývoj běží na http). */
export function isLocalhost(url: URL) {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
}

export function sessionCookieHeader(value: string, url: URL, maxAgeSeconds = SESSION_DAYS * 24 * 3600): string {
  return [`${SESSION_COOKIE}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAgeSeconds}`, ...(isLocalhost(url) ? [] : ["Secure"])].join("; ");
}

export const clearSessionCookieHeader = (url: URL) => sessionCookieHeader("", url, 0);

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
