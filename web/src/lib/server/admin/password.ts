/** Záložní heslo administrace: scrypt (node:crypto), formát `scrypt$N$r$p$salt$hash` (salt a hash v base64). */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const scrypt = (pw: string, salt: Buffer, len: number, opts: ScryptOptions) =>
  new Promise<Buffer>((res, rej) => scryptCb(pw, salt, len, opts, (err, key) => (err ? rej(err) : res(key))));

const KEYLEN = 64;

export async function hashPassword(password: string, { N = 16384, r = 8, p = 1 } = {}): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFC"), salt, KEYLEN, { N, r, p, maxmem: 128 * N * r * 2 });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

/** Ověří heslo proti hashi; neplatný formát = false. Porovnání v konstantním čase. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (!N || !r || !p || N > 2 ** 20 || r > 32 || p > 16) return false;
  const salt = Buffer.from(parts[4]!, "base64");
  const expected = Buffer.from(parts[5]!, "base64");
  if (!salt.length || expected.length < 16) return false;
  try {
    const key = await scrypt(password.normalize("NFC"), salt, expected.length, { N, r, p, maxmem: 128 * N * r * 2 });
    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}
