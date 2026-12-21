// Creates a season: calendar, lock times, draft order, fixtures, and the frozen movie pool with projections.
import { nextFriday } from '../../lib/calendar';
import { buildSeasonPlan, cyclesFor } from '../../lib/scheduler';
import { draftSize, resolveRules, type Category, type Season } from '../../lib/types';
import { HttpError } from '../errors';
import type { Repo } from '../repo';

export interface StartSeasonInput {
  leagueId: string;
  /** Any date; the first Friday on or after it becomes matchweek 1. Callers apply SEASON_OPENS (see lobby and dev). */
  startDate: string;
  cycles?: number; // omit to size the season to the league: about 18 release weekends
  seed?: number;
  /** Movies available to draft, with the projected opening weekend (worldwide USD) frozen for this season. */
  pool: Array<{ movieId: string; category: Category; projOpeningWw: number | null }>;
}

export async function startSeason(repo: Repo, input: StartSeasonInput): Promise<Season> {
  const league = await repo.getLeague(input.leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const rules = resolveRules(league);
  const ROSTER_SIZE = draftSize(rules);
  const teams = await repo.listTeams(league.id);
  if (teams.length < 2 || teams.length > 10) throw new HttpError(422, 'a league needs 2 to 10 teams to start a season');
  if (input.pool.length < teams.length * ROSTER_SIZE) throw new HttpError(422, `the movie pool needs at least ${teams.length * ROSTER_SIZE} movies`);
  const plan = buildSeasonPlan({
    teamIds: teams.map((t) => t.id),
    startWeekend: nextFriday(input.startDate),
    cycles: input.cycles ?? cyclesFor(teams.length),
    seed: input.seed ?? Math.floor(Math.random() * 2_000_000_000),
    weeks: rules.format === 'pickup' ? rules.pickup.seasonWeekends : undefined,
    pool: rules.format === 'pickup',
  });
  const season = await repo.createSeason(league.id, plan, ROSTER_SIZE);
  await repo.upsertSeasonMovies(input.pool.map((p) => ({ seasonId: season.id, movieId: p.movieId, projOpeningWw: p.projOpeningWw, category: p.category })));
  return season;
}
