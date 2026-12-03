import { createMockServices, type MockServices } from "../../src/lib/server/services";
import { loadConfig } from "../../src/lib/server/config";
import { draftPrefix } from "../../src/lib/shared/quote-schema";

export const DRAFT = "6f1c1e2a-1111-4111-8111-111111111111";
export const IP = "203.0.113.7";

export function services(env: Record<string, string> = {}): MockServices {
  return createMockServices(loadConfig({ MOCK_SERVICES: "1", CRON_SECRET: "tajne", ...env }));
}

export async function storePhoto(s: MockServices, name = "abcdef12-0000-4000-8000-000000000001", draft = DRAFT) {
  const pathname = `${draftPrefix(draft)}${name}.jpg`;
  await s.storage.put(pathname, new Uint8Array(2048).fill(7), "image/jpeg");
  return pathname;
}

export function validBody(extra: Record<string, unknown> = {}) {
  return {
    typ: "byt",
    adresa: "Legionářská 12, Dvůr Králové nad Labem",
    patro: "3. patro, bez výtahu",
    jmeno: "Jana Nováková",
    kontakt: "jana@example.cz",
    poznamka: "Klíče u sousedky.",
    souhlas: true,
    draftId: DRAFT,
    photos: [],
    sourcePage: "/kontakt/",
    website: "",
    elapsedMs: 15000,
    ...extra,
  };
}

export function jsonRequest(body: unknown, url = "https://odvezemeto.test/api/poptavka") {
  return new Request(url, { method: "POST", headers: { "content-type": "application/json", "user-agent": "vitest" }, body: JSON.stringify(body) });
}
