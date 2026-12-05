/**
 * Přihlášení do administrace: magic link e-mailem (primárně) a volitelné záložní heslo.
 * Povolené adresy jsou jen v ADMIN_EMAILS. Navenek se vždy odpovídá stejně, aby nešlo zjistit, které adresy existují.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Services } from "../services";
import { checkRateLimit, hashIp, hmacHex } from "../security";
import { magicLinkMail } from "../mail/templates";
import { verifyPassword } from "./password";

export const LOGIN_TOKEN_MINUTES = 15;

export type AdminReady = { ok: true; secret: string; emails: string[]; passwordEnabled: boolean } | { ok: false };

/** Administrace běží, jen když jsou služby a SESSION_SECRET (v MOCK režimu je záložní tajemství). */
export function adminReady(services: Services | null): AdminReady {
  if (!services) return { ok: false };
  const a = services.config.admin;
  if (!a.sessionSecret || !a.emails.length) return { ok: false };
  return { ok: true, secret: a.sessionSecret, emails: a.emails, passwordEnabled: Boolean(a.passwordHash) };
}

export const normalizeEmail = (raw: unknown) => (typeof raw === "string" ? raw.trim().toLowerCase().slice(0, 254) : "");
export const hashLoginToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function loginRateLimit(services: Services, email: string, ip: string | null) {
  const salt = services.config.ipHashSalt;
  const now = services.now();
  const scale = services.config.rateLimitScale;
  const byIp = await checkRateLimit(services.db, "admin_login_ip", ip ? hashIp(ip, salt) : "neznama-ip", now, scale);
  const byEmail = await checkRateLimit(services.db, "admin_login_email", hmacHex(salt, `email:${email}`), now, scale);
  return byIp.allowed && byEmail.allowed;
}

export type MagicLinkResult = "sent" | "not_allowed" | "limited" | "mail_failed";

/** Pošle přihlašovací odkaz, pokud je adresa povolená. Výsledek je jen pro log a testy – UI ho nezobrazuje. */
export async function requestMagicLink(services: Services, rawEmail: unknown, ip: string | null, origin: string): Promise<MagicLinkResult> {
  const email = normalizeEmail(rawEmail);
  if (!(await loginRateLimit(services, email, ip))) return "limited";
  if (!email || !services.config.admin.emails.includes(email)) return "not_allowed";
  const token = randomBytes(32).toString("base64url");
  const now = services.now();
  await services.db.createLoginToken(hashLoginToken(token), email, new Date(now.getTime() + LOGIN_TOKEN_MINUTES * 60_000), now);
  const url = `${origin.replace(/\/$/, "")}/admin/overit/?t=${encodeURIComponent(token)}`;
  try {
    await services.mailer.send({ tag: "admin_login", to: email, ...magicLinkMail(url) });
    return "sent";
  } catch (err) {
    console.error("[admin] přihlašovací odkaz se nepodařilo odeslat", err);
    return "mail_failed";
  }
}

/** Spotřebuje token (jednorázově); vrací e-mail admina, nebo null. */
export async function consumeMagicLink(services: Services, token: unknown): Promise<string | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
  const email = await services.db.consumeLoginToken(hashLoginToken(token), services.now());
  if (!email || !services.config.admin.emails.includes(email.toLowerCase())) return null;
  return email.toLowerCase();
}

export type PasswordResult =
  | { ok: true; email: string }
  | { ok: false; reason: "disabled" | "limited" | "invalid"; /** jen pro serverový log, UI zobrazuje vždy totéž */ detail?: string };

/** E-mail do logu bez úplné adresy: „i***@odvezemeto.cz“. */
export const maskEmail = (email: string) => {
  const [u, d] = email.split("@");
  return d ? `${(u ?? "").slice(0, 1)}***@${d}` : "(neplatný e-mail)";
};

/** Kontrola formátu hashe (bez ověření hesla) – pro diagnostiku konfigurace. */
export const isPasswordHashWellFormed = (hash: string) => /^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]{20,}$/.test(hash);

export async function passwordLogin(services: Services, rawEmail: unknown, password: unknown, ip: string | null): Promise<PasswordResult> {
  const hash = services.config.admin.passwordHash;
  if (!hash) return { ok: false, reason: "disabled" };
  const email = normalizeEmail(rawEmail);
  if (!(await loginRateLimit(services, email, ip))) return { ok: false, reason: "limited", detail: "rate limit" };
  // heslo ověřujeme vždy (i pro nepovolený e-mail), aby se odpověď nelišila časem
  const pwOk = typeof password === "string" && password.length <= 512 && (await verifyPassword(password, hash));
  const emailOk = services.config.admin.emails.includes(email);
  if (!pwOk || !emailOk) {
    const why = [
      !emailOk && `e-mail ${maskEmail(email)} není v ADMIN_EMAILS (povolené: ${services.config.admin.emails.map(maskEmail).join(", ")})`,
      !pwOk && (isPasswordHashWellFormed(hash) ? "heslo nesedí s ADMIN_PASSWORD_HASH" : "ADMIN_PASSWORD_HASH má neplatný formát (má začínat scrypt$)"),
    ].filter(Boolean).join("; ");
    return { ok: false, reason: "invalid", detail: why };
  }
  return { ok: true, email };
}
