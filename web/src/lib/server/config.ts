/**
 * Konfigurace serveru z proměnných prostředí.
 *
 * Režimy:
 * - "real": Neon + Vercel Blob + Resend
 * - "mock": paměťová DB, úložiště i e-maily (MOCK_SERVICES=1, nebo automaticky
 *   ve vývoji, když chybí DATABASE_URL / BLOB_READ_WRITE_TOKEN)
 * - "misconfigured": chybí konfigurace v produkci/preview → API vrací 503
 *
 * V produkci (VERCEL_ENV=production) se mock nikdy nezapne.
 */

export type EnvSource = Record<string, string | undefined>;

export interface AppConfig {
  mode: "real" | "mock" | "misconfigured";
  /** proč je konfigurace neplatná (jen do logu, nikdy klientovi) */
  problems: string[];
  databaseUrl?: string;
  blobToken?: string;
  resendApiKey?: string;
  mailFrom: string;
  ownerEmail: string;
  ipHashSalt: string;
  photoLinkSecret: string;
  cronSecret?: string;
  siteUrl?: string;
  turnstile: { siteKey: string; secretKey: string } | null;
}

/** Sloučí import.meta.env (Astro/Vite, včetně .env) a process.env (Vercel runtime). */
export function readEnv(): EnvSource {
  const meta = ((import.meta as unknown as { env?: EnvSource }).env ?? {}) as EnvSource;
  const proc = (typeof process !== "undefined" ? process.env : {}) as EnvSource;
  return { ...meta, ...proc };
}

const nonEmpty = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export function loadConfig(env: EnvSource = readEnv()): AppConfig {
  const g = (k: string) => nonEmpty(env[k]);
  const vercelEnv = g("VERCEL_ENV");
  const isProduction = vercelEnv === "production";
  const isDevLike = !vercelEnv || vercelEnv === "development";
  const mockRequested = g("MOCK_SERVICES") === "1" || g("MOCK_SERVICES") === "true";
  const hasCore = Boolean(g("DATABASE_URL") && g("BLOB_READ_WRITE_TOKEN"));

  const siteKey = g("TURNSTILE_SITE_KEY") ?? g("PUBLIC_TURNSTILE_SITE_KEY");
  const secretKey = g("TURNSTILE_SECRET_KEY");
  const turnstile = siteKey && secretKey ? { siteKey, secretKey } : null;

  const base = {
    cronSecret: g("CRON_SECRET"),
    siteUrl: g("SITE_URL")?.replace(/\/$/, ""),
    turnstile,
  };

  let mode: AppConfig["mode"];
  const problems: string[] = [];
  if (mockRequested && isProduction) {
    mode = "misconfigured";
    problems.push("MOCK_SERVICES je zapnuté v produkci – mock se v produkci nepoužívá.");
  } else if (mockRequested || (!hasCore && isDevLike)) {
    mode = "mock";
  } else {
    mode = "real";
    for (const k of ["DATABASE_URL", "BLOB_READ_WRITE_TOKEN", "RESEND_API_KEY", "MAIL_FROM", "OWNER_EMAIL", "IP_HASH_SALT", "PHOTO_LINK_SECRET"]) {
      if (!g(k)) problems.push(`Chybí proměnná ${k}.`);
    }
    if (problems.length) mode = "misconfigured";
  }

  if (mode === "mock") {
    return {
      mode, problems,
      ...base,
      mailFrom: g("MAIL_FROM") ?? "OdvezemeTo.cz <poptavky@example.test>",
      ownerEmail: g("OWNER_EMAIL") ?? "majitel@example.test",
      ipHashSalt: g("IP_HASH_SALT") ?? "mock-ip-salt",
      photoLinkSecret: g("PHOTO_LINK_SECRET") ?? "mock-photo-secret",
      cronSecret: base.cronSecret ?? "mock-cron-secret",
    };
  }
  return {
    mode, problems,
    ...base,
    databaseUrl: g("DATABASE_URL"),
    blobToken: g("BLOB_READ_WRITE_TOKEN"),
    resendApiKey: g("RESEND_API_KEY"),
    mailFrom: g("MAIL_FROM") ?? "",
    ownerEmail: g("OWNER_EMAIL") ?? "",
    ipHashSalt: g("IP_HASH_SALT") ?? "",
    photoLinkSecret: g("PHOTO_LINK_SECRET") ?? "",
  };
}
