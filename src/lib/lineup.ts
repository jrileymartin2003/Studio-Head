// Lineup rules: slot eligibility, the "live" test, and auto-substitution. Pure functions.
import { weekendIndex } from './calendar';
import { DEFAULT_SQUAD, slotGroup, type ActiveSlot, type Category, type Movie, type ReleaseStatus, type SquadConfig } from './types';

export function slotAccepts(slot: ActiveSlot, category: Category, squad: SquadConfig = DEFAULT_SQUAD): boolean {
  const need = slotGroup(slot, squad);
  return need === null || need === category;
}

const LIVE_STATUSES: ReadonlySet<ReleaseStatus> = new Set<ReleaseStatus>(['scheduled', 'released']);

/**
 * A movie is live on a weekend when it can score: status scheduled/released (so not postponed, tbd,
 * cancelled or out_of_season), it has a date, and the weekend is within its scoring window (W1..Wn).
 */
export function isLiveMovie(
  movie: Pick<Movie, 'releaseStatus' | 'releaseDate'>,
  weekendStart: string,
  windowWeekends = 4,
): boolean {
  if (!LIVE_STATUSES.has(movie.releaseStatus) || !movie.releaseDate) return false;
  const k = weekendIndex(movie.releaseDate, weekendStart);
  return k >= 1 && k <= windowWeekends;
}

export interface LineupInput {
  active: Array<{ slot: ActiveSlot; movieId: string | null }>;
  bench: Array<{ order: number; movieId: string }>;
}

export interface ResolvedSlot {
  slot: ActiveSlot;
  originalMovieId: string | null;
  movieId: string | null; // who scores; null = vacated, scores 0
  subbedIn: boolean;
  fromBenchOrder: number | null;
}

/**
 * Vacated active slots (movie not live, or slot empty) are filled in slot order with the first LIVE
 * bench movie, in bench order, that the slot accepts. Each bench movie is used at most once.
 */
export function autoSub(
  lineup: LineupInput,
  categoryOf: (movieId: string) => Category,
  isLive: (movieId: string) => boolean,
  squad: SquadConfig = DEFAULT_SQUAD,
): ResolvedSlot[] {
  const bySlot = new Map(lineup.active.map((a) => [a.slot, a.movieId] as const));
  const bench = [...lineup.bench].sort((a, b) => a.order - b.order);
  const used = new Set<number>();
  return squad.slots.map(({ key: slot }) => {
    const original = bySlot.get(slot) ?? null;
    if (original && isLive(original)) {
      return { slot, originalMovieId: original, movieId: original, subbedIn: false, fromBenchOrder: null };
    }
    const sub = bench.find((b) => !used.has(b.order) && isLive(b.movieId) && slotAccepts(slot, categoryOf(b.movieId), squad));
    if (sub) {
      used.add(sub.order);
      return { slot, originalMovieId: original, movieId: sub.movieId, subbedIn: true, fromBenchOrder: sub.order };
    }
    return { slot, originalMovieId: original, movieId: null, subbedIn: false, fromBenchOrder: null };
  });
}

/**
 * Default lineup for a finished draft: each genre slot takes the first matching pick (in pick order),
 * Flex slots then take what is left in pick order, and the rest go to the bench.
 */
export function assignDefaultLineup(picks: Array<{ movieId: string; category: Category }>, squad: SquadConfig = DEFAULT_SQUAD): LineupInput {
  const remaining = [...picks];
  const byKey = new Map<string, string | null>();
  for (const s of squad.slots) {
    if (s.group === null) continue;
    const i = remaining.findIndex((p) => p.category === s.group);
    byKey.set(s.key, i >= 0 ? remaining.splice(i, 1)[0].movieId : null);
  }
  for (const s of squad.slots) {
    if (s.group !== null) continue;
    byKey.set(s.key, remaining.shift()?.movieId ?? null);
  }
  const active = squad.slots.map((s) => ({ slot: s.key, movieId: byKey.get(s.key) ?? null }));
  const bench = remaining.slice(0, squad.bench).map((p, i) => ({ order: i + 1, movieId: p.movieId }));
  return { active, bench };
}
