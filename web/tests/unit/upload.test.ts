import { describe, expect, it } from "vitest";
import { handleUploadDirect, handleUploadInfo, handleUploadToken } from "../../src/lib/server/handlers/upload";
import { DRAFT, IP, services } from "./helpers";

const put = (qs: string, body: BodyInit, type = "image/jpeg") =>
  new Request(`https://x.test/api/upload?${qs}`, { method: "PUT", headers: { "content-type": type }, body });

describe("/api/upload (mock = přímé nahrání)", () => {
  it("GET hlásí režim direct", async () => {
    const res = handleUploadInfo({ services: services(), ip: IP });
    expect(await res.json()).toMatchObject({ mode: "direct", maxPhotos: 15 });
  });

  it("PUT uloží fotku pod poptavky/<draftId>/", async () => {
    const s = services();
    const pathname = `poptavky/${DRAFT}/abcdef12-aaaa.jpg`;
    const res = await handleUploadDirect(put(new URLSearchParams({ draftId: DRAFT, pathname }).toString(), new Uint8Array(500)), { services: s, ip: IP });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, pathname, size: 500 });
    expect(s.storage.objects.has(pathname)).toBe(true);
  });

  it("odmítne cizí cestu, špatný typ a překročení limitu", async () => {
    const s = services();
    const bad = await handleUploadDirect(put(`draftId=${DRAFT}&pathname=poptavky/jiny/abcdef12.jpg`, "x"), { services: s, ip: IP });
    expect(bad.status).toBe(400);
    const type = await handleUploadDirect(put(`draftId=${DRAFT}&pathname=poptavky/${DRAFT}/abcdef12.jpg`, "x", "text/html"), { services: s, ip: IP });
    expect(type.status).toBe(415);
    for (let i = 0; i < 30; i++) {
      await handleUploadDirect(put(`draftId=${DRAFT}&pathname=poptavky/${DRAFT}/abcdef12-${String(i).padStart(4, "0")}.jpg`, new Uint8Array(10)), { services: s, ip: IP });
    }
    const limited = await handleUploadDirect(put(`draftId=${DRAFT}&pathname=poptavky/${DRAFT}/abcdef12-9999.jpg`, new Uint8Array(10)), { services: s, ip: IP });
    expect(limited.status).toBe(429);
  });

  it("POST (token pro Vercel Blob) v mock režimu nejde", async () => {
    const res = await handleUploadToken(new Request("https://x.test/api/upload", { method: "POST", body: "{}" }), { services: services(), ip: IP });
    expect(res.status).toBe(400);
  });
});

describe("/api/upload (reálný režim = token pro Vercel Blob)", () => {
  const realServices = () => {
    const s = services();
    return { ...s, config: { ...s.config, mode: "real" as const, blobToken: "vercel_blob_rw_teststore123_tajnyklic" } };
  };
  const tokenReq = (pathname: string, draftId = DRAFT) => new Request("https://x.test/api/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "blob.generate-client-token", payload: { pathname, clientPayload: JSON.stringify({ draftId }), multipart: false } }),
  });

  it("GET hlásí režim blob", async () => {
    expect(await handleUploadInfo({ services: realServices(), ip: IP }).json()).toMatchObject({ mode: "blob" });
  });

  it("vydá token omezený na cestu, typy a velikost", async () => {
    const { getPayloadFromClientToken } = await import("@vercel/blob/client");
    const pathname = `poptavky/${DRAFT}/abcdef12-0001.jpg`;
    const res = await handleUploadToken(tokenReq(pathname), { services: realServices(), ip: IP });
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = getPayloadFromClientToken(body.clientToken);
    expect(payload.pathname).toBe(pathname);
    expect(payload.maximumSizeInBytes).toBe(10 * 1024 * 1024);
    expect(payload.allowedContentTypes).toContain("image/jpeg");
    expect(payload.allowedContentTypes).not.toContain("text/html");
  });

  it("odmítne cestu mimo draft a po 30 tokenech vrátí 429", async () => {
    const s = realServices();
    expect((await handleUploadToken(tokenReq(`poptavky/jiny/abcdef12.jpg`), { services: s, ip: IP })).status).toBe(400);
    expect((await handleUploadToken(tokenReq(`poptavky/${DRAFT}/abcdef12.jpg`, "00000000-0000-4000-8000-000000000000"), { services: s, ip: IP })).status).toBe(400);
    for (let i = 0; i < 30; i++) await handleUploadToken(tokenReq(`poptavky/${DRAFT}/abcdef12-${i}.jpg`), { services: s, ip: IP });
    expect((await handleUploadToken(tokenReq(`poptavky/${DRAFT}/abcdef12-x.jpg`), { services: s, ip: IP })).status).toBe(429);
  });
});
