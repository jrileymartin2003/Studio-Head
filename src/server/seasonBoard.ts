// Season race: one points total per manager, computed on demand from stored box office, reviews and projections.
// Nothing is written, so it can be recomputed at any time and always matches the raw data.
import { applyAwardBonuses } from '../lib/awards';
import { resolveConfig } from '../lib/scoring';
import { explainScore, resolveWeights, scoreFilm, teamSeasonTotal, type FilmSeasonScore } from '../lib/season';
import { resolveRules, type Movie } from '../lib/types';
import { HttpError } from './errors';
import type { Repo } from './repo';

export interface RaceFilm {
  movieId: string;
  title: string;
  posterPath: string | null;
  category: string;
  releaseDate: string | null;
  status: 'unreleased' | 'running' | 'retired';
  weekends: number; // weekends scored so far, max 4
  bar: number | null; // projected opening, worldwide
  opening: number | null; // actual opening weekend, worldwide
  windowGross: number;
  critics: number | null;
  audience: number | null;
  score: FilmSeasonScore | null;
  explain: string;
  bench: boolean;
  ownerId: string;
  ownerName: string;
  round: number | null; // draft round, 1 = first
  hold: number | null; // last scored weekend / opening, for Best Legs
  weekendTotals: number[]; // worldwide weekend grosses in order
}
export interface RaceTeam { bonus: number; teamId: string; teamName: string; rank: number; total: number; films: RaceFilm[]; best: string | null }
export interface RaceMove {
  teamId: string; teamName: string; kind: 'swap' | 'late_drop' | 'claim';
  inTitle: string | null; inTotal: number | null; // the film that came in, and the points it has earned
  outTitle: string; outTotal: number | null; outTier: string | null; outTierPoints: number; // the film that left
}
export interface RaceView {
  moves: RaceMove[]; season: { id: string; status: string } | null; mode: string; weekendsScored: number; teams: RaceTeam[] }

const WINDOW = 4;

/** `upToWeekends` rewinds the race to the first N scored weekends (used for the poll's week-over-week movement). */
export async function getRaceView(repo: Repo, leagueId: string, upToWeekends?: number): Promise<RaceView> {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const config = resolveConfig(league.scoringConfig);
  const weights = resolveWeights(config.emphasis, config.weights);
  const season = await repo.getLatestSeason(leagueId);
  if (!season) return { season: null, mode: config.emphasis, weekendsScored: 0, teams: [], moves: [] };

  const teams = await repo.listTeams(leagueId);
  const slots = await repo.listRosterSlots(season.id);
  const pool = await repo.listSeasonMovies(season.id);
  const ids = [...new Set([...slots.map((s) => s.movieId), ...pool.map((p) => p.movieId)])];
  const movies = new Map((await repo.getMovies(ids)).map((m) => [m.id, m] as [string, Movie]));
  const allBo = (await repo.listBoxOffice(ids)).filter((r) => r.weekendIndex >= 1 && r.weekendIndex <= WINDOW);
  const starts = [...new Set(allBo.map((r) => r.weekendStart))].sort();
  const keep = new Set(upToWeekends == null ? starts : starts.slice(0, Math.max(0, upToWeekends)));
  const bo = allBo.filter((r) => keep.has(r.weekendStart));
  const picks = await repo.listPicks(season.id);
  const roundOf = new Map(picks.map((p) => [p.movieId, Math.ceil(p.pickNo / Math.max(1, teams.length))]));
  const snaps = await repo.listReviewSnapshots(ids);
  const proj = new Map(pool.map((p) => [p.movieId, p.projOpeningWw]));

  // Weekend #1: the film with the biggest weekend among everything in the pool, per weekend.
  const wins = new Map<string, number>();
  const byWeekend = new Map<string, typeof bo>();
  for (const r of bo) byWeekend.set(r.weekendStart, [...(byWeekend.get(r.weekendStart) ?? []), r]);
  for (const rows of byWeekend.values()) {
    const top = rows.reduce((a, b) => (b.wwWeekend > a.wwWeekend ? b : a));
    if (top.wwWeekend > 0) wins.set(top.movieId, (wins.get(top.movieId) ?? 0) + 1);
  }

  const filmFor = (movieId: string, bench: boolean, ownerId: string, ownerName: string): RaceFilm => {
    const m = movies.get(movieId);
    const rows = bo.filter((r) => r.movieId === movieId).sort((a, b) => a.weekendIndex - b.weekendIndex);
    const open = rows.find((r) => r.weekendIndex === 1) ?? null;
    const last = rows[rows.length - 1];
    const windowGross = last ? Math.max(...rows.map((r) => r.wwCumulative)) : 0;
    const snap = snaps.filter((s) => s.movieId === movieId).sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1))[0];
    const bar = proj.get(movieId) ?? null;
    const base = {
      movieId, title: m?.title ?? 'Unknown film', posterPath: m?.posterPath ?? null, category: m?.category ?? 'Other', releaseDate: m?.releaseDate ?? null,
      weekends: rows.length, bar, opening: open?.wwWeekend ?? null, windowGross, critics: snap?.criticsPct ?? null, audience: snap?.audiencePct ?? null, bench,
      ownerId, ownerName, round: roundOf.get(movieId) ?? null,
      hold: open && last && last.weekendIndex > 1 && open.wwWeekend > 0 ? last.wwWeekend / open.wwWeekend : null, weekendTotals: rows.map((r) => r.wwWeekend),
    };
    if (!open) return { ...base, status: 'unreleased', score: null, explain: m?.releaseDate ? 'Not released yet' : 'No release date' };
    // Tier compares the actual opening weekend with its projection; base points follow the whole window.
    const score = scoreFilm({
      windowGross, bar, tierRatio: bar && bar > 0 ? open.wwWeekend / bar : null, weekendWins: wins.get(movieId) ?? 0,
      criticsPct: snap?.criticsPct ?? null, audiencePct: snap?.audiencePct ?? null, mode: config.emphasis, weights,
    });
    return { ...base, status: rows.length >= WINDOW ? 'retired' : 'running', score, explain: '' };
  };

  const out: RaceTeam[] = teams.map((t) => {
    const mine = slots.filter((s) => s.teamId === t.id).sort((a, b) => (a.slot === 'bench' ? 1 : 0) - (b.slot === 'bench' ? 1 : 0) || (a.benchOrder ?? 0) - (b.benchOrder ?? 0));
    const films = mine.map((s) => filmFor(s.movieId, s.slot === 'bench', t.id, t.name)).map((f) => ({ ...f, explain: f.score ? explainScore(f.score) : f.explain }));
    const scored = films.filter((f) => f.score);
    const best = scored.sort((a, b) => b.score!.total - a.score!.total)[0]?.title ?? null;
    return { bonus: 0, teamId: t.id, teamName: t.name, rank: 0, total: teamSeasonTotal(films.flatMap((f) => (f.score ? [f.score] : []))), films, best };
  });
  out.sort((a, b) => b.total - a.total || a.teamName.localeCompare(b.teamName));
  out.forEach((t, i) => { t.rank = i > 0 && out[i - 1].total === t.total ? out[i - 1].rank : i + 1; });
  const tx = await repo.listTransactions(season.id);
  const moves: RaceMove[] = tx
    .filter((t) => t.kind === 'swap' || t.kind === 'late_drop' || (t.kind === 'claim' && t.status === 'won'))
    .map((t) => {
      const inF = t.movieInId ? filmFor(t.movieInId, false, '', '') : null;
      const outF = filmFor(t.movieOutId, false, '', '');
      // A won claim brings the listed film in and sends the offered film out; for swaps and drops the dropped film is movieOutId.
      return {
        teamId: t.teamId, teamName: teams.find((x) => x.id === t.teamId)?.name ?? '', kind: t.kind as RaceMove['kind'],
        inTitle: inF?.title ?? null, inTotal: inF?.score?.total ?? null, outTitle: outF.title, outTotal: outF.score?.total ?? null,
        outTier: outF.score?.tier?.label ?? null, outTierPoints: outF.score?.tierPoints ?? 0,
      };
    });
  const view: RaceView = { moves, season: { id: season.id, status: season.status }, mode: config.emphasis, weekendsScored: byWeekend.size, teams: out };
  if (season.status !== 'complete' || upToWeekends != null) return view;
  const rules = resolveRules(league);
  return applyAwardBonuses(view, { razzie: rules.razzie, biggestLoser: rules.biggestLoser, bonuses: weights.awards });
}
