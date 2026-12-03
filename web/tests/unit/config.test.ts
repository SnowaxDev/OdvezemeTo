import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/lib/server/config";

const REAL = {
  DATABASE_URL: "postgres://x", BLOB_READ_WRITE_TOKEN: "t", RESEND_API_KEY: "r", MAIL_FROM: "a@b.cz",
  OWNER_EMAIL: "o@b.cz", IP_HASH_SALT: "s", PHOTO_LINK_SECRET: "p",
};

describe("konfigurace a MOCK režim", () => {
  it("bez DB/Blob ve vývoji = automaticky mock", () => {
    expect(loadConfig({}).mode).toBe("mock");
    expect(loadConfig({ VERCEL_ENV: "development" }).mode).toBe("mock");
  });
  it("v produkci se mock nikdy nezapne", () => {
    expect(loadConfig({ VERCEL_ENV: "production" }).mode).toBe("misconfigured");
    expect(loadConfig({ VERCEL_ENV: "production", MOCK_SERVICES: "1", ...REAL }).mode).toBe("misconfigured");
    expect(loadConfig({ VERCEL_ENV: "preview" }).mode).toBe("misconfigured");
  });
  it("kompletní konfigurace = real; chybějící klíč = misconfigured", () => {
    expect(loadConfig({ VERCEL_ENV: "production", ...REAL }).mode).toBe("real");
    const { RESEND_API_KEY: _r, ...partial } = REAL;
    const c = loadConfig({ VERCEL_ENV: "production", ...partial });
    expect(c.mode).toBe("misconfigured");
    expect(c.problems.join(" ")).toContain("RESEND_API_KEY");
  });
  it("Turnstile jen když jsou oba klíče", () => {
    expect(loadConfig({ TURNSTILE_SECRET_KEY: "x" }).turnstile).toBeNull();
    expect(loadConfig({ TURNSTILE_SECRET_KEY: "x", PUBLIC_TURNSTILE_SITE_KEY: "y" }).turnstile).toEqual({ siteKey: "y", secretKey: "x" });
  });
});
