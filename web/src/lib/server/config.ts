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
  /** undefined = e-maily vypnuté (jen mimo produkci) */
  resendApiKey?: string;
  mailFrom: string;
  ownerEmail: string;
  ipHashSalt: string;
  photoLinkSecret: string;
  cronSecret?: string;
  siteUrl?: string;
  turnstile: { siteKey: string; secretKey: string } | null;
  /** násobič rate limitů – jiný než 1 jen v MOCK režimu (MOCK_RATE_LIMIT_SCALE, kvůli e2e testům) */
  rateLimitScale: number;
  admin: AdminConfig;
}

export interface AdminConfig {
  /** povolené e-maily adminů (malými písmeny) */
  emails: string[];
  /** null = administrace je vypnutá (→ 503) */
  sessionSecret: string | null;
  /** volitelné záložní heslo (scrypt$N$r$p$salt$hash) */
  passwordHash: string | null;
}

export const ENV_KEYS = [
  "VERCEL_ENV", "MOCK_SERVICES", "SITE_URL", "DATABASE_URL", "BLOB_READ_WRITE_TOKEN", "RESEND_API_KEY",
  "MAIL_FROM", "OWNER_EMAIL", "IP_HASH_SALT", "PHOTO_LINK_SECRET", "CRON_SECRET",
  "TURNSTILE_SITE_KEY", "PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY",
  "ADMIN_EMAILS", "SESSION_SECRET", "ADMIN_PASSWORD_HASH", "MOCK_RATE_LIMIT_SCALE",
] as const;

/** Hodnota zkopírovaná do dashboardu: ořízne mezery a obalové uvozovky / zpětné apostrofy (`…`, "…", '…'). */
export const cleanEnvValue = (raw: string | undefined): string | undefined => {
  if (raw === undefined) return undefined;
  const v = raw.trim().replace(/^(["'`])([\s\S]*)\1$/, "$2").trim();
  return v || undefined;
};

export const parseAdminEmails = (raw: string | undefined): string[] =>
  (cleanEnvValue(raw) ?? "").split(/[,;\s]+/).map((e) => cleanEnvValue(e)?.toLowerCase() ?? "").filter((e) => e.includes("@"));

/**
 * Proměnné prostředí čteme jen z process.env (Vercel runtime) a jen známé klíče.
 * Záměrně tu vůbec nepoužíváme `import.meta.env`: Astro by pak do serverového bundlu vložilo hodnoty
 * proměnných z doby buildu (včetně tajných). Při vývoji (NODE_ENV ≠ production) doplníme hodnoty
 * ze souboru `.env` přes Vite loadEnv.
 */
export async function readEnv(): Promise<EnvSource> {
  const proc = (typeof process !== "undefined" ? process.env : {}) as EnvSource;
  let fromFile: EnvSource = {};
  if (typeof process !== "undefined" && process.env.NODE_ENV !== "production") {
    try {
      const vite = await import(/* @vite-ignore */ "vite");
      fromFile = vite.loadEnv("development", process.cwd(), "");
    } catch { /* bez .env */ }
  }
  const out: EnvSource = {};
  for (const k of ENV_KEYS) out[k] = proc[k] ?? fromFile[k];
  return out;
}

const nonEmpty = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export function loadConfig(env: EnvSource): AppConfig {
  const g = (k: string) => nonEmpty(env[k]);
  const vercelEnv = g("VERCEL_ENV");
  const isProduction = vercelEnv === "production";
  const isDevLike = !vercelEnv || vercelEnv === "development";
  const mockRequested = g("MOCK_SERVICES") === "1" || g("MOCK_SERVICES") === "true";
  const hasCore = Boolean(g("DATABASE_URL") && g("BLOB_READ_WRITE_TOKEN"));

  const siteKey = g("TURNSTILE_SITE_KEY") ?? g("PUBLIC_TURNSTILE_SITE_KEY");
  const secretKey = g("TURNSTILE_SECRET_KEY");
  const turnstile = siteKey && secretKey ? { siteKey, secretKey } : null;

  const adminEmails = parseAdminEmails(g("ADMIN_EMAILS"));
  const base = {
    rateLimitScale: 1,
    admin: { emails: adminEmails, sessionSecret: g("SESSION_SECRET") ?? null, passwordHash: cleanEnvValue(g("ADMIN_PASSWORD_HASH")) ?? null } as AdminConfig,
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
    // e-maily jsou povinné jen v produkci; v preview bez Resendu se poptávky jen ukládají (událost mail_*_failed)
    const required = ["DATABASE_URL", "BLOB_READ_WRITE_TOKEN", "IP_HASH_SALT", "PHOTO_LINK_SECRET"];
    if (isProduction || g("RESEND_API_KEY")) required.push("RESEND_API_KEY", "MAIL_FROM", "OWNER_EMAIL");
    for (const k of required) {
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
      rateLimitScale: Math.max(1, Number(g("MOCK_RATE_LIMIT_SCALE") ?? "1") || 1),
      admin: {
        emails: adminEmails.length ? adminEmails : ["admin@example.test"],
        sessionSecret: base.admin.sessionSecret ?? "mock-session-secret",
        passwordHash: base.admin.passwordHash,
      },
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
