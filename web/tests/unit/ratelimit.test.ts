import { describe, expect, it } from "vitest";
import { MemoryDb } from "../../src/lib/server/db/memory";
import { checkRateLimit, hashIp } from "../../src/lib/server/security";

describe("rate limit (mock DB)", () => {
  it("5 poptávek za hodinu, šestá je odmítnuta; nové okno začíná znovu", async () => {
    const db = new MemoryDb();
    const now = new Date("2026-12-03T10:15:00Z");
    for (let i = 1; i <= 5; i++) expect((await checkRateLimit(db, "poptavka", "h1", now)).allowed).toBe(true);
    expect((await checkRateLimit(db, "poptavka", "h1", now)).allowed).toBe(false);
    expect((await checkRateLimit(db, "poptavka", "h2", now)).allowed).toBe(true);
    expect((await checkRateLimit(db, "poptavka", "h1", new Date("2026-12-03T11:00:01Z"))).allowed).toBe(true);
  });

  it("30 upload tokenů za hodinu", async () => {
    const db = new MemoryDb();
    const now = new Date();
    for (let i = 0; i < 30; i++) await checkRateLimit(db, "upload", "h", now);
    expect((await checkRateLimit(db, "upload", "h", now)).allowed).toBe(false);
  });

  it("prune smaže stará okna", async () => {
    const db = new MemoryDb();
    await db.hit("k", new Date("2026-01-01T00:00:00Z"));
    await db.hit("k", new Date("2026-12-03T00:00:00Z"));
    await db.prune(new Date("2026-06-01T00:00:00Z"));
    expect(db.rates.size).toBe(1);
  });

  it("hash IP je stabilní, závislý na soli a neobsahuje IP", () => {
    const a = hashIp("203.0.113.7", "sul");
    expect(a).toBe(hashIp("203.0.113.7", "sul"));
    expect(a).not.toBe(hashIp("203.0.113.7", "jina"));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});
