// Shared plumbing for the daily games: date keys, a seeded random generator, streaks and share text. Pure.
export const dateKey = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Small string hash (FNV-1a) so the same date and game always give the same number. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface DayResult { won: boolean; score: number; par: number; hints: number }
export type GameLog = Record<string, DayResult>; // by date key, one game

const prev = (key: string): string => { const [y, m, d] = key.split('-').map(Number); return dateKey(new Date(y, m - 1, d - 1)); };

/** Consecutive days won, counting back from today (or from yesterday if today is not played yet). */
export function streak(log: GameLog, today: string): { current: number; best: number } {
  let cur = 0;
  let k = log[today]?.won ? today : prev(today);
  while (log[k]?.won) { cur++; k = prev(k); }
  const days = Object.keys(log).filter((d) => log[d].won).sort();
  let best = 0, run = 0, last = '';
  for (const d of days) { run = last && prev(d) === last ? run + 1 : 1; best = Math.max(best, run); last = d; }
  return { current: cur, best: Math.max(best, cur) };
}
