// Weekend scoring for pickup leagues, shared by the Monday job (which writes fixture scores) and the matchup screen (which explains them).
import { weekendIndex } from '../lib/calendar';
import { streakAt, weekBonuses, type BonusLine, type WeekFilm } from '../lib/pickups';
import type { WeekPoints } from '../lib/scoring';
import type { BoxOfficeRow, Category, Matchweek, Movie, PickupRules, RosterSlot, Transaction } from '../lib/types';

export interface PickupWeekCtx {
  rules: PickupRules;
  mw: Matchweek;
  lastIdx: number;
  tentpoles: ReadonlySet<string>;
  transactions: readonly Transaction[];
  movies: ReadonlyMap<string, Movie>;
  categoryOf: (id: string) => Category;
  projOf: (id: string) => number | null;
  boxOffice: readonly BoxOfficeRow[]; // every row the league knows for this weekend and for openings
}

export interface ScoredFilm { movieId: string; slot: string; points: WeekPoints; multiplier: number }
export interface PickupTeamWeek { films: ScoredFilm[]; bonuses: BonusLine[]; bo: number; review: number; total: number }

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The number one film of the weekend among every film the league tracks. */
export function numberOneOf(boxOffice: readonly BoxOfficeRow[], weekendStart: string): string | null {
  const rows = boxOffice.filter((b) => b.weekendStart === weekendStart);
  if (!rows.length) return null;
  return rows.reduce((a, b) => (b.wwWeekend > a.wwWeekend ? b : a)).movieId;
}

/** One studio's weekend: every owned film still in its scoring window, tentpoles multiplied, then the bonuses. */
export function scorePickupTeamWeek(teamId: string, roster: readonly RosterSlot[], points: ReadonlyMap<string, WeekPoints>, live: (id: string) => boolean, c: PickupWeekCtx): PickupTeamWeek {
  const mine = roster.filter((r) => r.teamId === teamId);
  const films: ScoredFilm[] = mine.filter((r) => live(r.movieId)).map((r) => {
    const multiplier = c.tentpoles.has(r.movieId) ? c.rules.tentpoleMultiplier : 1;
    return { movieId: r.movieId, slot: r.slot, points: points.get(r.movieId) ?? { bo: 0, review: 0, total: 0 }, multiplier };
  });
  const won = c.transactions.filter((t) => t.teamId === teamId && t.kind === 'pickup' && t.status === 'won');
  const weekFilms: WeekFilm[] = films.map((f) => {
    const m = c.movies.get(f.movieId);
    const k = m?.releaseDate ? weekendIndex(m.releaseDate, c.mw.weekendStart) : 0;
    const opening = c.boxOffice.find((b) => b.movieId === f.movieId && b.weekendIndex === 1)?.wwWeekend ?? null;
    const bid = won.find((t) => t.movieOutId === f.movieId);
    return { movieId: f.movieId, title: m?.title ?? 'A film', weekendIndex: k, tentpole: c.tentpoles.has(f.movieId), pickupBid: bid ? Number(bid.amount ?? 0) : null, openingWw: opening, projOpeningWw: c.projOf(f.movieId) };
  });
  const bonuses = weekBonuses({
    films: weekFilms,
    numberOneMovieId: numberOneOf(c.boxOffice, c.mw.weekendStart),
    streak: streakAt(won.map((t) => t.weekIdx).filter((x): x is number => x !== null && x !== undefined), c.mw.idx),
    lastWeek: c.mw.idx === c.lastIdx,
    categories: mine.map((r) => c.categoryOf(r.movieId)),
    rules: c.rules,
  });
  const bo = r2(films.reduce((a, f) => a + f.points.bo * f.multiplier, 0));
  const review = r2(films.reduce((a, f) => a + f.points.review * f.multiplier, 0));
  const total = r2(films.reduce((a, f) => a + f.points.total * f.multiplier, 0) + bonuses.reduce((a, b) => a + b.points, 0));
  return { films, bonuses, bo, review, total };
}
