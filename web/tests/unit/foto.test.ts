import { describe, expect, it } from "vitest";
import { signPhotoPath, verifyPhotoSignature } from "../../src/lib/server/security";
import { handleFoto } from "../../src/lib/server/handlers/foto";
import { services, storePhoto } from "./helpers";

const SECRET = "tajemstvi";
const P = "poptavky/6f1c1e2a-1111-4111-8111-111111111111/abcdef12.jpg";

function parts(link: string) {
  const u = new URL(link, "https://x.test");
  return { exp: u.searchParams.get("exp"), sig: u.searchParams.get("sig"), path: decodeURIComponent(u.pathname.replace("/api/foto/", "")) };
}

describe("podepsané odkazy na fotky", () => {
  it("platný podpis", () => {
    const { exp, sig, path } = parts(signPhotoPath(P, SECRET));
    expect(path).toBe(P);
    expect(verifyPhotoSignature(P, exp, sig, SECRET)).toBe("ok");
  });

  it("expirovaný podpis (30 dní)", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const { exp, sig } = parts(signPhotoPath(P, SECRET, now));
    expect(verifyPhotoSignature(P, exp, sig, SECRET, new Date("2026-01-30T00:00:00Z"))).toBe("ok");
    expect(verifyPhotoSignature(P, exp, sig, SECRET, new Date("2026-02-01T00:00:00Z"))).toBe("expired");
  });

  it("zfalšovaný podpis, jiná cesta, posunutá expirace nebo jiný klíč", () => {
    const { exp, sig } = parts(signPhotoPath(P, SECRET));
    expect(verifyPhotoSignature(P, exp, `${sig}x`, SECRET)).toBe("invalid");
    expect(verifyPhotoSignature(P.replace("abcdef12", "abcdef13"), exp, sig, SECRET)).toBe("invalid");
    expect(verifyPhotoSignature(P, String(Number(exp) + 1), sig, SECRET)).toBe("invalid");
    expect(verifyPhotoSignature(P, exp, sig, "jiny")).toBe("invalid");
    expect(verifyPhotoSignature(P, null, null, SECRET)).toBe("invalid");
  });

  it("route streamuje fotku jen s platným podpisem", async () => {
    const s = services();
    const pathname = await storePhoto(s);
    const link = signPhotoPath(pathname, s.config.photoLinkSecret);
    const ok = await handleFoto(new Request(`https://x.test${link}`), pathname, { services: s, ip: null });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("image/jpeg");
    expect(ok.headers.get("cache-control")).toContain("private");
    expect((await ok.arrayBuffer()).byteLength).toBe(2048);

    const bad = await handleFoto(new Request(`https://x.test${link.replace(/sig=./, "sig=Z")}`), pathname, { services: s, ip: null });
    expect(bad.status).toBe(403);

    s.now = () => new Date(Date.now() + 31 * 864e5);
    const expired = await handleFoto(new Request(`https://x.test${link}`), pathname, { services: s, ip: null });
    expect(expired.status).toBe(410);
  });
});
