// Pickup league rules, pure functions only (see the league rules doc and src/server/pickups.ts).
// A short draft of tentpoles, then one blind-bid pickup a week. Every film a studio owns scores on its own opening weekends.
import { openingWeekendStart } from './calendar';
import { tierFor } from './season';
import { GENRE_GROUPS, type Category, type PickupRules } from './types';

export interface Bid { id: string; teamId: string; movieId: string; rank: number; amount: number; createdAt: string }
export interface BidOutcome { wins: Bid[]; losses: Bid[] }

/**
 * Resolve one week of blind bids. Each round, every studio that may still win offers its highest-ranked bid on a film that is
 * still available. On each contested film the highest bid wins; a tie goes to the studio lower in the table (higher `tableRank`),
 * then to the earlier bid. Losing bids drop out and the studio's next choice is tried in the following round.
 * `allowance`: wins each studio may take this week (1, or 2 after cutting a tentpole). Deterministic for the same input.
 */
export function resolveBids(bids: readonly Bid[], tableRank: ReadonlyMap<string, number>, allowance: ReadonlyMap<string, number>): BidOutcome {
  const left = new Map<string, number>();
  for (const b of bids) left.set(b.teamId, allowance.get(b.teamId) ?? 1);
  const taken = new Set<string>();
  const live = [...bids].sort((a, b) => a.rank - b.rank || a.createdAt.localeCompare(b.createdAt));
  const wins: Bid[] = [];
  const losses: Bid[] = [];
  const done = new Set<string>();
  for (let guard = 0; guard < 100; guard++) {
    // Each studio's best remaining bid on an available film.
    const offers = new Map<string, Bid>();
    for (const b of live) {
      if (done.has(b.id)) continue;
      if (taken.has(b.movieId) || (left.get(b.teamId) ?? 0) <= 0) { done.add(b.id); losses.push(b); continue; }
      if (!offers.has(b.teamId)) offers.set(b.teamId, b);
    }
    if (!offers.size) break;
    const byFilm = new Map<string, Bid[]>();
    for (const b of offers.values()) byFilm.set(b.movieId, [...(byFilm.get(b.movieId) ?? []), b]);
    for (const [movieId, group] of byFilm) {
      group.sort((a, b) => b.amount - a.amount || (tableRank.get(b.teamId) ?? 0) - (tableRank.get(a.teamId) ?? 0) || a.createdAt.localeCompare(b.createdAt));
      const [winner, ...rest] = group;
      wins.push(winner); done.add(winner.id); taken.add(movieId);
      left.set(winner.teamId, (left.get(winner.teamId) ?? 1) - 1);
      for (const l of rest) { losses.push(l); done.add(l.id); }
    }
  }
  for (const b of live) if (!done.has(b.id)) losses.push(b);
  return { wins, losses };
}

/** Consecutive weeks, ending at `week`, in which the studio won a pickup. */
export function streakAt(wonWeeks: Iterable<number>, week: number): number {
  const set = new Set(wonWeeks);
  let n = 0;
  while (set.has(week - n)) n++;
  return n;
}

/** Is the film on the wire for the pickup week whose matchweek starts on `weekendStart`? */
export function inWindow(releaseDate: string | null, weekendStart: string, windowWeekends: number): boolean {
  if (!releaseDate) return false;
  const open = openingWeekendStart(releaseDate);
  const diff = (Date.parse(open) - Date.parse(weekendStart)) / 86_400_000 / 7;
  return diff >= 0 && diff < windowWeekends;
}

/** Every genre group covered: the full-slate bonus. */
export function coversEveryGenre(categories: Iterable<Category>): boolean {
  const have = new Set(categories);
  return GENRE_GROUPS.every((g) => have.has(g));
}

export interface WeekFilm {
  movieId: string;
  title: string;
  weekendIndex: number; // 1 = opening weekend
  tentpole: boolean;
  pickupBid: number | null; // what the studio paid, for a pickup
  openingWw: number | null; // opening weekend gross, worldwide
  projOpeningWw: number | null;
}
export interface BonusLine { key: 'numberOne' | 'sleeper' | 'streak' | 'openingNight' | 'fullSlate'; label: string; points: number; movieId?: string }

/** The weekend's bonuses for one studio. */
export function weekBonuses(p: {
  films: readonly WeekFilm[]; numberOneMovieId: string | null; streak: number; lastWeek: boolean; categories: readonly Category[]; rules: PickupRules;
}): BonusLine[] {
  const b = p.rules.bonus;
  const out: BonusLine[] = [];
  const top = p.films.find((f) => f.movieId === p.numberOneMovieId);
  if (top && b.numberOne) out.push({ key: 'numberOne', label: `${top.title} was number one`, points: b.numberOne, movieId: top.movieId });
  for (const f of p.films) {
    if (!b.sleeper || f.weekendIndex !== 1 || f.tentpole || f.pickupBid === null || f.pickupBid > b.sleeperMaxBid) continue;
    if (!f.openingWw || !f.projOpeningWw) continue;
    const tier = tierFor(f.openingWw / f.projOpeningWw).key;
    if (tier === 'beat' || tier === 'smash' || tier === 'breakout') out.push({ key: 'sleeper', label: `Sleeper: ${f.title}`, points: b.sleeper, movieId: f.movieId });
  }
  if (b.openingNight && p.films.filter((f) => f.weekendIndex === 1).length >= 2) out.push({ key: 'openingNight', label: 'Two or more openings', points: b.openingNight });
  if (b.streak && p.streak >= b.streakAfter) out.push({ key: 'streak', label: `Pickup streak: ${p.streak} weeks`, points: b.streak });
  if (b.fullSlate && p.lastWeek && coversEveryGenre(p.categories)) out.push({ key: 'fullSlate', label: 'Full slate: every genre', points: b.fullSlate });
  return out;
}

/** Budget left: the season budget, less winning bids, plus refunds from cuts and from films that left the season. */
export function budgetLeft(rules: PickupRules, wonBids: readonly number[], refunds: readonly number[]): number {
  const v = rules.budget - wonBids.reduce((a, x) => a + x, 0) + refunds.reduce((a, x) => a + x, 0);
  return Math.round(v * 100) / 100;
}
