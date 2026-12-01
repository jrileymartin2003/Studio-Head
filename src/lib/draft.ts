// Snake draft helpers. Pure functions.
import { DEFAULT_SQUAD, rosterSize, type Category, type SquadConfig } from './types';

/** Team that owns 1-based pick number `pickNo`. Snake: odd rounds run in draft order, even rounds reverse. Linear: same order every round. */
export function teamForPick(pickNo: number, draftOrder: readonly string[], snake = true): string {
  const n = draftOrder.length;
  const round = Math.floor((pickNo - 1) / n);
  const pos = (pickNo - 1) % n;
  return draftOrder[snake && round % 2 === 1 ? n - 1 - pos : pos];
}

export function totalPicks(teams: number, rounds: number): number {
  return teams * rounds;
}

/** Genres that need a dedicated slot, one entry per genre slot (so two Comedy slots list Comedy twice). */
export function requiredGenres(squad: SquadConfig = DEFAULT_SQUAD): Category[] {
  return squad.slots.map((s) => s.group).filter((g): g is Category => g !== null);
}
export const REQUIRED_CATEGORIES: Category[] = [...new Set(requiredGenres())];

/** How many genre slots the given picks can fill (each film fills at most one slot of its own genre). */
export function filledGenreSlots(picks: readonly Category[], squad: SquadConfig = DEFAULT_SQUAD): number {
  const need = new Map<Category, number>();
  for (const g of requiredGenres(squad)) need.set(g, (need.get(g) ?? 0) + 1);
  const have = new Map<Category, number>();
  for (const p of picks) have.set(p, (have.get(p) ?? 0) + 1);
  let n = 0;
  for (const [g, k] of need) n += Math.min(k, have.get(g) ?? 0);
  return n;
}

/** Per-genre count of slots still unfilled, e.g. { Comedy: 1 }. */
export function genreNeeds(picks: readonly Category[], squad: SquadConfig = DEFAULT_SQUAD): Map<Category, number> {
  const need = new Map<Category, number>();
  for (const g of requiredGenres(squad)) need.set(g, (need.get(g) ?? 0) + 1);
  const left = new Map<Category, number>();
  const have = new Map<Category, number>();
  for (const p of picks) have.set(p, (have.get(p) ?? 0) + 1);
  for (const [g, k] of need) {
    const r = k - Math.min(k, have.get(g) ?? 0);
    if (r > 0) left.set(g, r);
  }
  return left;
}

export type PickCheck = { ok: true } | { ok: false; reason: string };

/**
 * Roster rule: a team must always still be able to fill every genre slot. After the new pick, the
 * number of genre slots it cannot yet fill must not exceed its remaining picks. With strict = false any pick is legal.
 */
export function validateRosterAfterPick(existing: readonly Category[], next: Category, rounds: number, squad: SquadConfig = DEFAULT_SQUAD, strict = true): PickCheck {
  if (existing.length >= rounds) return { ok: false, reason: 'roster is already full' };
  if (!strict) return { ok: true };
  const after = [...existing, next];
  const missing = requiredGenres(squad).length - filledGenreSlots(after, squad);
  const remaining = rounds - after.length;
  if (missing > remaining) {
    return { ok: false, reason: `this pick leaves ${missing} genre slots unfilled with only ${remaining} picks left` };
  }
  return { ok: true };
}

export { rosterSize };
