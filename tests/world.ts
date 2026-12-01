// Shared test fixture: a 4-team league mid-season, with 32 movies drafted and rosters set.
import { weekendIndex } from '../src/lib/calendar';
import { assignDefaultLineup } from '../src/lib/lineup';
import type { BoxOfficeProvider, ProviderMovie, ReviewProvider } from '../src/lib/providers';
import { CATEGORIES, type Category, type Movie, type RosterSlot, type Season, type Team } from '../src/lib/types';
import { MemoryRepo } from '../src/server/memoryRepo';
import { startSeason } from '../src/server/jobs/startSeason';

export const RELEASES = ['2026-12-18', '2026-12-25', '2027-01-01'];

export interface World {
  repo: MemoryRepo;
  season: Season;
  teams: Team[];
  movies: Movie[];
}

export async function makeWorld(emphasis: 'balanced' | 'box_heavy' | 'critics_choice' = 'balanced'): Promise<World> {
  const repo = new MemoryRepo();
  const league = await repo.createLeague({ name: 'Test League', ownerId: 'u1', maxTeams: 8, scoringConfig: { emphasis } });
  const teams: Team[] = [];
  for (let i = 1; i <= 4; i++) teams.push(await repo.addTeam(league.id, `u${i}`, `Team ${i}`));

  const movies: Movie[] = [];
  for (let i = 0; i < 36; i++) {
    movies.push(
      await repo.upsertMovie({
        tmdbId: 100 + i, title: `Movie ${i}`, releaseDate: RELEASES[i % 3], releaseStatus: 'scheduled', posterPath: null, genres: [],
        studio: null, category: CATEGORIES[i % 6] as Category, budget: 50_000_000, overview: null, cast: [], trailerKey: null,
      }),
    );
  }
  const season = await startSeason(repo, {
    leagueId: league.id, startDate: '2026-12-18', cycles: 1, seed: 7,
    pool: movies.map((m) => ({ movieId: m.id, category: m.category, projOpeningWw: 30_000_000 })),
  });
  await repo.setSeasonStatus(season.id, 'active');
  season.status = 'active';

  // team t drafted movies 8t .. 8t+7 (two of each category, mixed release dates)
  for (const [t, team] of teams.entries()) {
    const mine = movies.slice(t * 8, t * 8 + 8);
    const lineup = assignDefaultLineup(mine.map((m) => ({ movieId: m.id, category: m.category })));
    const slots: RosterSlot[] = [
      ...lineup.active.map((a) => ({ teamId: team.id, seasonId: season.id, movieId: a.movieId!, slot: a.slot, benchOrder: null })),
      ...lineup.bench.map((b) => ({ teamId: team.id, seasonId: season.id, movieId: b.movieId, slot: 'bench' as const, benchOrder: b.order })),
    ];
    await repo.replaceRosterSlots(team.id, season.id, slots);
  }
  return { repo, season, teams, movies };
}

/** Deterministic fake feeds. `final` toggles estimates (10% low, not final) vs actuals. */
export class FakeFeeds implements BoxOfficeProvider, ReviewProvider {
  final = false;
  calls = 0;
  opening(tmdbId: number) {
    return ((tmdbId * 7) % 13 + 2) * 10_000_000;
  }
  async getWeekend({ weekendStart, movies }: { weekendStart: string; movies: ProviderMovie[] }) {
    this.calls++;
    return movies.map((m) => {
      const k = weekendIndex(m.releaseDate, weekendStart);
      const open = this.opening(m.tmdbId);
      const wk = (j: number) => open * 0.6 ** (j - 1);
      let cum = 0;
      for (let j = 1; j <= k; j++) cum += wk(j);
      const f = this.final ? 1 : 0.9;
      return { movieId: m.id, weekendStart, wwWeekend: Math.round(wk(k) * f), wwCumulative: Math.round(cum * f), domCumulative: null, source: 'fake', isFinal: this.final };
    });
  }
  async getReviews({ movies }: { movies: ProviderMovie[] }) {
    return movies.map((m) => ({ movieId: m.id, criticsPct: 60 + (m.tmdbId % 30), audiencePct: 70 + (m.tmdbId % 20), audienceSource: 'rt' as const }));
  }
}
