/**
 * Jednoduchý limit požadavků podle IP (v paměti jedné serverless instance).
 * Na Vercelu je to „best effort“ – proti zahlcení jednou instancí stačí,
 * hlavní ochrana proti spamu je honeypot a volitelně Turnstile.
 */
const OKNO_MS = 10 * 60 * 1000;
const MAX = 5;
const zasahy = new Map<string, number[]>();

export function povolit(ip: string, ted = Date.now()): boolean {
  const seznam = (zasahy.get(ip) ?? []).filter((t) => ted - t < OKNO_MS);
  if (seznam.length >= MAX) {
    zasahy.set(ip, seznam);
    return false;
  }
  seznam.push(ted);
  zasahy.set(ip, seznam);
  if (zasahy.size > 5000) for (const [k, v] of zasahy) if (!v.some((t) => ted - t < OKNO_MS)) zasahy.delete(k);
  return true;
}
