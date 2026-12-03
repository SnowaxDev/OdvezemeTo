/**
 * Sestavení služeb podle konfigurace (real / mock). Mock instance žijí v globalThis,
 * aby přežily HMR v `astro dev` a obsah (fotky, maily) byl dostupný napříč routami.
 */
import { loadConfig, readEnv, type AppConfig } from "./config";
import type { Db, Mailer, Storage } from "./ports";
import { MemoryDb } from "./db/memory";
import { MemoryStorage } from "./storage/memory";
import { MemoryMailer } from "./mail/memory";

export interface Services {
  config: AppConfig;
  db: Db;
  storage: Storage;
  mailer: Mailer;
  /** čas – testy si ho mohou posunout */
  now: () => Date;
  fetch: typeof fetch;
}

export interface MockServices extends Services {
  db: MemoryDb;
  storage: MemoryStorage;
  mailer: MemoryMailer;
}

const G = globalThis as unknown as { __odvezemetoMock?: MockServices; __odvezemetoReal?: Services; __odvezemetoOverride?: Services | null };

export function createMockServices(config: AppConfig = loadConfig({ MOCK_SERVICES: "1" })): MockServices {
  return { config, db: new MemoryDb(), storage: new MemoryStorage(), mailer: new MemoryMailer(), now: () => new Date(), fetch: (...a) => fetch(...a) };
}

/** Pro testy: vnutí konkrétní sadu služeb (null = zpět na automatiku). */
export function setServicesOverride(s: Services | null) {
  G.__odvezemetoOverride = s;
}

/** Vrátí služby, nebo null, když konfigurace chybí (→ 503). */
export async function getServices(): Promise<Services | null> {
  if (G.__odvezemetoOverride) return G.__odvezemetoOverride;
  const config = loadConfig(await readEnv());
  if (config.mode === "misconfigured") {
    console.error("[konfigurace] API je vypnuté:", config.problems.join(" "));
    return null;
  }
  if (config.mode === "mock") {
    if (!G.__odvezemetoMock) {
      G.__odvezemetoMock = createMockServices(config);
      console.warn("[konfigurace] MOCK režim: paměťová DB, úložiště i e-maily (nic se reálně neodesílá).");
    }
    return G.__odvezemetoMock;
  }
  if (!G.__odvezemetoReal) {
    const [{ createDrizzleDb }, { createBlobStorage }, { createResendMailer }] = await Promise.all([
      import("./db/drizzle"), import("./storage/blob"), import("./mail/resend"),
    ]);
    G.__odvezemetoReal = {
      config,
      db: createDrizzleDb(config.databaseUrl!),
      storage: createBlobStorage(config.blobToken!),
      mailer: config.resendApiKey
        ? createResendMailer(config.resendApiKey, config.mailFrom)
        : { send: async () => { throw new Error("E-maily nejsou nastavené (chybí RESEND_API_KEY) – poptávka je jen v databázi."); } },
      now: () => new Date(),
      fetch: (...a) => fetch(...a),
    };
  }
  return G.__odvezemetoReal;
}

/** Jen pro vývoj a testy: přístup k mock službám (např. přečíst odeslané maily). */
export function getMockServices(): MockServices | null {
  return G.__odvezemetoMock ?? null;
}
