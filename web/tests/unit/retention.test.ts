import { describe, expect, it } from "vitest";
import { computeRetentionUntil, runRetention, addMonths } from "../../src/lib/server/retention";
import { handleRetentionCron } from "../../src/lib/server/handlers/cron";
import { handlePoptavka } from "../../src/lib/server/handlers/poptavka";
import { IP, jsonRequest, services, storePhoto, validBody } from "./helpers";

describe("výpočet retence", () => {
  it("12 měsíců pro nova/naceneno/termin/zruseno, 24 pro hotovo", () => {
    const base = new Date("2026-03-31T10:00:00Z");
    expect(computeRetentionUntil("nova", base).toISOString()).toBe("2027-03-31T10:00:00.000Z");
    expect(computeRetentionUntil("zruseno", base).toISOString()).toBe("2027-03-31T10:00:00.000Z");
    expect(computeRetentionUntil("hotovo", base).toISOString()).toBe("2028-03-31T10:00:00.000Z");
    expect(addMonths(new Date("2026-01-31T00:00:00Z"), 1).toISOString()).toBe("2026-02-28T00:00:00.000Z");
  });
});

describe("retenční job", () => {
  it("anonymizuje prošlé poptávky, smaže jejich fotky a osiřelé bloby starší 48 h", async () => {
    const s = services();
    const photo = await storePhoto(s, "aaaaaaaa-0000-4000-8000-000000000001");
    const res = await handlePoptavka(jsonRequest(validBody({ photos: [{ pathname: photo, size: 2048 }] })), { services: s, ip: IP });
    const { id } = await res.json();
    const fresh = await handlePoptavka(jsonRequest(validBody({ draftId: "7f1c1e2a-1111-4111-8111-111111111111" })), { services: s, ip: IP });
    const freshId = (await fresh.json()).id;

    const orphanOld = await storePhoto(s, "dddddddd-0000-4000-8000-000000000001", "8f1c1e2a-1111-4111-8111-111111111111");
    const orphanNew = await storePhoto(s, "eeeeeeee-0000-4000-8000-000000000001", "9f1c1e2a-1111-4111-8111-111111111111");
    const now = new Date(Date.now() + 13 * 30 * 864e5); // za 13 měsíců
    s.storage.objects.get(orphanNew)!.uploadedAt = new Date(now.getTime() - 3600_000);
    await s.db.patchInquiry(freshId, { status: "hotovo", retentionUntil: computeRetentionUntil("hotovo", new Date()) }, "test");

    const r = await runRetention(s, now);
    expect(r).toEqual({ anonymized: 1, photosDeleted: 1, orphansDeleted: 1, errors: 0 });

    const inq = await s.db.getInquiry(id);
    expect(inq!.deletedAt).not.toBeNull();
    expect([inq!.name, inq!.contact, inq!.address, inq!.note, inq!.ipHash, inq!.userAgent]).toEqual([null, null, null, null, null, null]);
    expect(inq!.photos).toEqual([]);
    expect(s.storage.objects.has(photo)).toBe(false);
    expect(s.storage.objects.has(orphanOld)).toBe(false);
    expect(s.storage.objects.has(orphanNew)).toBe(true);
    expect((await s.db.listEvents(id)).at(-1)!.kind).toBe("deleted_by_retention");
    expect((await s.db.getInquiry(freshId))!.deletedAt).toBeNull(); // hotovo = 24 měsíců

    expect(await runRetention(s, now)).toEqual({ anonymized: 0, photosDeleted: 0, orphansDeleted: 0, errors: 0 });
  });

  it("cron route vyžaduje Bearer CRON_SECRET", async () => {
    const s = services();
    const no = await handleRetentionCron(new Request("https://x.test/api/cron/retence"), { services: s, ip: null });
    expect(no.status).toBe(401);
    const wrong = await handleRetentionCron(new Request("https://x.test/api/cron/retence", { headers: { authorization: "Bearer spatne" } }), { services: s, ip: null });
    expect(wrong.status).toBe(401);
    const ok = await handleRetentionCron(new Request("https://x.test/api/cron/retence", { headers: { authorization: "Bearer tajne" } }), { services: s, ip: null });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, anonymized: 0 });
  });
});
