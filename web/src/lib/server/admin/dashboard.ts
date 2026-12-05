/** Data pro přehled administrace: slib „cena do 24 hodin“, souhrnná čísla, termíny, graf a tok zakázek. */
import type { InquiryStatus, InquirySummary } from "../ports";
import type { Services } from "../services";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Web slibuje písemnou cenu do 24 hodin od odeslání fotek. */
export const SLA_MS = DAY;
/** Od kolika zbývajících hodin poptávku zvýraznit. */
export const SLA_WARN_MS = 6 * HOUR;

export type SlaState = "ok" | "warn" | "late";
export interface Sla { leftMs: number; state: SlaState; /** 0–100, kolik limitu už uběhlo */ elapsedPct: number }

export function slaFor(createdAt: Date, now: Date): Sla {
  const leftMs = new Date(createdAt).getTime() + SLA_MS - now.getTime();
  const state: SlaState = leftMs < 0 ? "late" : leftMs < SLA_WARN_MS ? "warn" : "ok";
  const elapsedPct = Math.round(Math.min(100, Math.max(2, (1 - leftMs / SLA_MS) * 100)));
  return { leftMs, state, elapsedPct };
}

/** „3 h 05 min“, „12 min“ (bez znaménka). */
export function fmtDuration(ms: number): string {
  const a = Math.abs(ms);
  const h = Math.floor(a / HOUR);
  const m = Math.floor((a % HOUR) / 60_000);
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

/** Klíč dne v Europe/Prague (YYYY-MM-DD). */
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" }).format(d);

/** Počty poptávek po dnech za posledních `days` dní (poslední prvek = dnes). */
export function dailyCounts(dates: Date[], now: Date, days = 30): number[] {
  const keys = Array.from({ length: days }, (_, i) => dayKey(new Date(now.getTime() - (days - 1 - i) * DAY)));
  const idx = new Map(keys.map((k, i) => [k, i]));
  const out = new Array<number>(days).fill(0);
  for (const d of dates) {
    const i = idx.get(dayKey(new Date(d)));
    if (i !== undefined) out[i]! += 1;
  }
  return out;
}

export const BOARD_STATUSES: InquiryStatus[] = ["nova", "naceneno", "termin", "hotovo"];

export interface Dashboard {
  counts: Record<InquiryStatus, number>;
  queue: (InquirySummary & { sla: Sla })[];
  late: number;
  warn: number;
  upcoming: InquirySummary[];
  weekCount: number;
  doneLast30: number;
  daily: number[];
  board: Record<string, InquirySummary[]>;
}

export async function loadDashboard(services: Services): Promise<Dashboard> {
  const now = services.now();
  const db = services.db;
  const [counts, fresh, upcoming, created, doneLast30, ...boardLists] = await Promise.all([
    db.countByStatus(),
    db.listInquiries({ status: "nova", oldestFirst: true, limit: 12, offset: 0 }),
    db.upcomingScheduled(now, 50),
    db.createdSince(new Date(now.getTime() - 31 * DAY)),
    db.countStatusChanges("hotovo", new Date(now.getTime() - 30 * DAY)),
    ...BOARD_STATUSES.map((status) => db.listInquiries({ status, limit: 3, offset: 0 })),
  ]);
  const queue = fresh.items.map((q) => ({ ...q, sla: slaFor(q.createdAt, now) }));
  const weekEnd = now.getTime() + 7 * DAY;
  return {
    counts,
    queue,
    late: queue.filter((q) => q.sla.state === "late").length,
    warn: queue.filter((q) => q.sla.state === "warn").length,
    upcoming: upcoming.slice(0, 4),
    weekCount: upcoming.filter((q) => q.scheduledAt && new Date(q.scheduledAt).getTime() < weekEnd).length,
    doneLast30,
    daily: dailyCounts(created, now),
    board: Object.fromEntries(BOARD_STATUSES.map((s, i) => [s, boardLists[i]!.items])),
  };
}

/** Česká množná čísla: plural(2, ["poptávka", "poptávky", "poptávek"]). */
export function plural(n: number, [one, few, many]: [string, string, string]): string {
  return n === 1 ? one : n >= 2 && n <= 4 ? few : many;
}
