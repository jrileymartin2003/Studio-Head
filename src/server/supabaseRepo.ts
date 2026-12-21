// Supabase/Postgres implementation of Repo. Uses the service-role client (bypasses RLS), so only import this
// from server code. Table and column names match supabase/migrations/0001_schema.sql.
//
// Known simplification: multi-statement writes (createSeason, replaceRosterSlots, replaceLineupSnapshots,
// saveStandings) are not wrapped in a database transaction. Move them into Postgres functions called via
// supabase.rpc() if you need all-or-nothing behavior.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BoxOfficeInput, ReviewInput } from '../lib/providers';
import type { SeasonPlan } from '../lib/scheduler';
import type {
  BoxOfficeRow, DraftPick, Fixture, FixtureUpdate, League, LineupSnapshotRow, Matchweek, MatchweekStatus, Movie,
  MovieWeekScore, Notification, ReleaseChangeRow, ReleaseStatus, ReviewSnapshot, RosterSlot, Season, SeasonMovie,
  SeasonStatus, StandingRow, Team, Transaction,
} from '../lib/types';
import { ConflictError, type ReleaseHolder, type Repo } from './repo';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const camelKey = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const snakeKey = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
/** Shallow key conversion: JSON column contents (scoring_config, cast) are left untouched. */
function camel<T>(row: Row): T {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [camelKey(k), v])) as T;
}
function snake(obj: Record<string, unknown>): Row {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [snakeKey(k), v]));
}

function check<T>(res: { data: T | null; error: { code?: string; message: string } | null }): T {
  if (res.error) {
    if (res.error.code === '23505') throw new ConflictError(res.error.message);
    throw new Error(res.error.message);
  }
  return res.data as T;
}

const fixtureFromRow = (r: Row): Fixture => {
  const { homeTeam, awayTeam, ...rest } = camel<Row>(r);
  return { ...rest, home: homeTeam, away: awayTeam ?? null } as Fixture;
};

export function createSupabaseRepo(client?: SupabaseClient): Repo {
  const db: SupabaseClient =
    client ?? createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

  const repo: Repo = {
    // ---- leagues and teams
    async createLeague(i) {
      return camel<League>(check(await db.from('leagues').insert(snake({ name: i.name, ownerId: i.ownerId, maxTeams: i.maxTeams, scoringConfig: i.scoringConfig })).select().single()));
    },
    async setLeagueMaxTeams(id, maxTeams) {
      check(await db.from('leagues').update({ max_teams: maxTeams }).eq('id', id));
    },
    async updateLeagueConfig(id, scoringConfig) {
      check(await db.from('leagues').update({ scoring_config: scoringConfig }).eq('id', id));
    },
    async setSeasonRounds(seasonId, rounds) {
      check(await db.from('seasons').update({ rounds }).eq('id', seasonId));
    },
    async getLeague(id) {
      const d = check(await db.from('leagues').select().eq('id', id).maybeSingle());
      return d ? camel<League>(d) : null;
    },
    async addTeam(leagueId, userId, name) {
      const existing = check(await db.from('league_teams').select('join_order').eq('league_id', leagueId).order('join_order', { ascending: false }).limit(1)) as Row[];
      const joinOrder = (existing[0]?.join_order ?? 0) + 1;
      return camel<Team>(check(await db.from('league_teams').insert({ league_id: leagueId, user_id: userId, name, join_order: joinOrder }).select().single()));
    },
    async getTeam(id) {
      const d = check(await db.from('league_teams').select().eq('id', id).maybeSingle());
      return d ? camel<Team>(d) : null;
    },
    async listTeams(leagueId) {
      return (check(await db.from('league_teams').select().eq('league_id', leagueId).order('join_order')) as Row[]).map((r) => camel<Team>(r));
    },
    async renameTeam(teamId, name) {
      check(await db.from('league_teams').update({ name }).eq('id', teamId)); // the unique index on (league_id, lower(name)) raises a ConflictError
    },

    // ---- accounts
    async ensureProfile(userId, displayName) {
      const found = check(await db.from('profiles').select('display_name').eq('id', userId).maybeSingle()) as Row | null;
      if (found) return found.display_name as string;
      check(await db.from('profiles').upsert({ id: userId, display_name: displayName }, { onConflict: 'id', ignoreDuplicates: true }));
      return displayName;
    },
    async setDisplayName(userId, name) {
      check(await db.from('profiles').update({ display_name: name }).eq('id', userId));
    },
    async setUsername(userId, username) {
      check(await db.from('profiles').update({ username }).eq('id', userId));
    },
    async listMembers(userIds) {
      if (!userIds.length) return [];
      const rows = check(await db.from('profiles').select('id, display_name, username').in('id', [...userIds])) as Row[];
      return userIds.map((userId) => {
        const r = rows.find((x) => x.id === userId);
        return { userId, displayName: (r?.display_name as string | undefined) ?? null, username: (r?.username as string | undefined) ?? null };
      });
    },
    async listLeaguesForUser(userId) {
      const ids = (check(await db.from('league_teams').select('league_id').eq('user_id', userId)) as Row[]).map((r) => r.league_id as string);
      if (!ids.length) return [];
      return (check(await db.from('leagues').select().in('id', ids).order('created_at', { ascending: false })) as Row[]).map((r) => camel<League>(r));
    },

    // ---- seasons
    async createSeason(leagueId, plan: SeasonPlan, rounds) {
      const s = check(
        await db.from('seasons').insert({
          league_id: leagueId, start_weekend: plan.startWeekend, matchweeks: plan.matchweeks.length, cycles: plan.cycles,
          seed: plan.seed, status: 'drafting', draft_order: plan.draftOrder, rounds,
        }).select().single(),
      ) as Row;
      const mws = check(
        await db.from('matchweeks').insert(plan.matchweeks.map((m) => ({ season_id: s.id, idx: m.idx, weekend_start: m.weekendStart, lineup_locks_at: m.lineupLocksAt, status: 'open' }))).select('id, idx'),
      ) as Row[];
      const idOf = new Map(mws.map((m) => [m.idx as number, m.id as string]));
      check(await db.from('fixtures').insert(plan.fixtures.map((f) => ({ matchweek_id: idOf.get(f.matchweek), home_team: f.home, away_team: f.away, status: 'scheduled' }))));
      return camel<Season>(s);
    },
    async getActiveSeason(leagueId) {
      const rows = check(await db.from('seasons').select().eq('league_id', leagueId).in('status', ['drafting', 'active']).order('created_at', { ascending: false }).limit(1)) as Row[];
      return rows[0] ? camel<Season>(rows[0]) : null;
    },
    async getLatestSeason(leagueId) {
      const rows = check(await db.from('seasons').select().eq('league_id', leagueId).order('created_at', { ascending: false }).limit(1)) as Row[];
      return rows[0] ? camel<Season>(rows[0]) : null;
    },
    async listActiveSeasons() {
      return (check(await db.from('seasons').select().eq('status', 'active')) as Row[]).map((r) => camel<Season>(r));
    },
    async setSeasonStatus(seasonId: string, status: SeasonStatus) {
      check(await db.from('seasons').update({ status }).eq('id', seasonId));
    },
    async listMatchweeks(seasonId) {
      return (check(await db.from('matchweeks').select().eq('season_id', seasonId).order('idx')) as Row[]).map((r) => camel<Matchweek>(r));
    },
    async setMatchweekStatus(id: string, status: MatchweekStatus) {
      check(await db.from('matchweeks').update({ status }).eq('id', id));
    },

    // ---- draft and rosters
    async upsertSeasonMovies(rows: SeasonMovie[]) {
      if (rows.length) check(await db.from('season_movies').upsert(rows.map((r) => snake({ ...r })), { onConflict: 'season_id,movie_id' }));
    },
    async listSeasonMovies(seasonId) {
      return (check(await db.from('season_movies').select().eq('season_id', seasonId)) as Row[]).map((r) => camel<SeasonMovie>(r));
    },
    async listPicks(seasonId) {
      return (check(await db.from('draft_picks').select().eq('season_id', seasonId).order('pick_no')) as Row[]).map((r) => camel<DraftPick>(r));
    },
    async insertPick(p) {
      return camel<DraftPick>(check(await db.from('draft_picks').insert({ season_id: p.seasonId, pick_no: p.pickNo, team_id: p.teamId, movie_id: p.movieId }).select().single()));
    },
    async listRosterSlots(seasonId, teamId) {
      let q = db.from('roster_slots').select().eq('season_id', seasonId);
      if (teamId) q = q.eq('team_id', teamId);
      return (check(await q) as Row[]).map((r) => camel<RosterSlot>(r));
    },
    async replaceRosterSlots(teamId, seasonId, slots) {
      check(await db.from('roster_slots').delete().eq('team_id', teamId).eq('season_id', seasonId));
      if (slots.length) check(await db.from('roster_slots').insert(slots.map((s) => snake({ ...s }))));
    },

    // ---- movies
    async getMovies(ids) {
      if (!ids.length) return [];
      return (check(await db.from('movies').select().in('id', ids)) as Row[]).map((r) => camel<Movie>(r));
    },
    async upsertMovie(m) {
      const existing = check(await db.from('movies').select().eq('tmdb_id', m.tmdbId).maybeSingle()) as Row | null;
      if (existing) {
        // refresh metadata only; release date/status/category are owned by the release watcher and commissioners
        const patch = snake({ title: m.title, posterPath: m.posterPath, genres: m.genres, studio: m.studio, budget: m.budget, overview: m.overview, cast: m.cast, trailerKey: m.trailerKey });
        return camel<Movie>(check(await db.from('movies').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', existing.id).select().single()));
      }
      return camel<Movie>(check(await db.from('movies').insert(snake({ ...m })).select().single()));
    },
    async listTrackedMovies(sinceDate) {
      const rows = check(await db.from('movies').select().or(`release_date.gte.${sinceDate},release_status.in.(tbd,postponed,out_of_season)`)) as Row[];
      return rows.map((r) => camel<Movie>(r));
    },
    async updateMovieRelease(id: string, patch: { releaseDate: string | null; releaseStatus: ReleaseStatus }) {
      check(await db.from('movies').update({ release_date: patch.releaseDate, release_status: patch.releaseStatus, updated_at: new Date().toISOString() }).eq('id', id));
    },
    async insertReleaseChange(c: ReleaseChangeRow) {
      check(await db.from('movie_release_changes').insert(snake({ ...c })));
    },
    async listActiveHolders(movieId): Promise<ReleaseHolder[]> {
      const rows = check(
        await db.from('roster_slots').select('team_id, season_id, league_teams!inner(user_id), seasons!inner(status)').eq('movie_id', movieId).neq('slot', 'bench').neq('seasons.status', 'complete'),
      ) as Row[];
      return rows.map((r) => ({ teamId: r.team_id, seasonId: r.season_id, userId: (Array.isArray(r.league_teams) ? r.league_teams[0] : r.league_teams).user_id }));
    },
    async insertNotifications(rows: Notification[]) {
      if (rows.length) check(await db.from('notifications').insert(rows.map((r) => snake({ ...r }))));
    },

    // ---- roster moves
    async listTransactions(seasonId) {
      return (check(await db.from('roster_transactions').select().eq('season_id', seasonId).order('created_at')) as Row[]).map((r) => camel<Transaction>(r));
    },
    async insertTransaction(t) {
      return camel<Transaction>(check(await db.from('roster_transactions').insert(snake({ ...t })).select().single()));
    },
    async updateTransaction(id, patch) {
      check(await db.from('roster_transactions').update(snake({ ...patch })).eq('id', id));
    },

    // ---- box office, reviews, scores
    async listBoxOffice(movieIds) {
      if (!movieIds.length) return [];
      return (check(await db.from('box_office_weekends').select().in('movie_id', movieIds)) as Row[]).map((r) => camel<BoxOfficeRow>(r));
    },
    async upsertBoxOffice(rows) {
      if (rows.length) check(await db.from('box_office_weekends').upsert(rows.map((r) => ({ ...snake({ ...r }), updated_at: new Date().toISOString() })), { onConflict: 'movie_id,weekend_start' }));
    },
    async listReviewSnapshots(movieIds) {
      if (!movieIds.length) return [];
      return (check(await db.from('review_snapshots').select().in('movie_id', movieIds)) as Row[]).map((r) => camel<ReviewSnapshot>(r));
    },
    async insertReviewSnapshots(rows) {
      if (rows.length) check(await db.from('review_snapshots').insert(rows.map((r) => snake({ ...r }))));
    },
    async listMovieWeekScores(weekendStart) {
      return (check(await db.from('movie_week_scores').select().eq('weekend_start', weekendStart)) as Row[]).map((r) => camel<MovieWeekScore>(r));
    },
    async upsertMovieWeekScores(rows) {
      if (rows.length) check(await db.from('movie_week_scores').upsert(rows.map((r) => snake({ ...r })), { onConflict: 'movie_id,weekend_start' }));
    },

    // ---- matchweek results
    async listLineupSnapshots(matchweekId) {
      return (check(await db.from('lineup_snapshots').select().eq('matchweek_id', matchweekId)) as Row[]).map((r) => camel<LineupSnapshotRow>(r));
    },
    async replaceLineupSnapshots(matchweekId, rows) {
      check(await db.from('lineup_snapshots').delete().eq('matchweek_id', matchweekId));
      if (rows.length) check(await db.from('lineup_snapshots').insert(rows.map((r) => snake({ ...r }))));
    },
    async listFixtures(matchweekId) {
      return (check(await db.from('fixtures').select().eq('matchweek_id', matchweekId)) as Row[]).map(fixtureFromRow);
    },
    async listScoredFixtures(seasonId) {
      const rows = check(
        await db.from('fixtures').select('*, matchweeks!inner(season_id)').eq('matchweeks.season_id', seasonId).in('status', ['provisional', 'final']),
      ) as Row[];
      return rows.map((r) => {
        const { matchweeks: _m, ...rest } = r;
        void _m;
        return fixtureFromRow(rest);
      });
    },
    async updateFixtures(rows: FixtureUpdate[]) {
      await Promise.all(
        rows.map(async (r) =>
          check(
            await db.from('fixtures').update({
              home_score: r.homeScore, away_score: r.awayScore, home_bo: r.homeBo, home_review: r.homeReview,
              away_bo: r.awayBo, away_review: r.awayReview, result: r.result, status: r.status,
            }).eq('id', r.id),
          ),
        ),
      );
    },
    async saveStandings(seasonId, rows: StandingRow[], provisional) {
      check(await db.from('standings_snapshots').delete().eq('season_id', seasonId));
      if (rows.length) {
        check(await db.from('standings_snapshots').insert(rows.map((r) => ({ ...snake({ ...r }), season_id: seasonId, provisional, updated_at: new Date().toISOString() }))));
      }
    },
    async getStandings(seasonId) {
      const rows = check(await db.from('standings_snapshots').select().eq('season_id', seasonId).order('rank')) as Row[];
      if (!rows.length) return null;
      return { rows: rows.map((r) => camel<StandingRow>(r)), provisional: !!rows[0].provisional };
    },

    // ---- manual data staging
    async upsertBoxOfficeInputs(rows: BoxOfficeInput[]) {
      if (rows.length) check(await db.from('box_office_inputs').upsert(rows.map((r) => snake({ ...r })), { onConflict: 'tmdb_id,weekend_start' }));
    },
    async upsertReviewInputs(rows: ReviewInput[]) {
      if (rows.length) check(await db.from('review_inputs').upsert(rows.map((r) => snake({ ...r })), { onConflict: 'tmdb_id' }));
    },
    async listBoxOfficeInputs(weekendStart) {
      return (check(await db.from('box_office_inputs').select().eq('weekend_start', weekendStart)) as Row[]).map((r) => camel<BoxOfficeInput>(r));
    },
    async listReviewInputs() {
      return (check(await db.from('review_inputs').select()) as Row[]).map((r) => camel<ReviewInput>(r));
    },

    // ---- audit
    async startJobRun(job, detail = {}) {
      const r = check(await db.from('job_runs').insert({ job, status: 'running', detail }).select('id').single()) as Row;
      return r.id as string;
    },
    async finishJobRun(id, status, detail) {
      check(await db.from('job_runs').update({ status, detail, finished_at: new Date().toISOString() }).eq('id', id));
    },
  };
  return repo;
}
