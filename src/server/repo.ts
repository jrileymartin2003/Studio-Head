// Storage boundary. Jobs and route logic depend on this interface only, so they run against Postgres
// (supabaseRepo.ts) in production and against memoryRepo.ts in tests.
import type { BoxOfficeInput, ManualInputSource, ReviewInput } from '../lib/providers';
import type { SeasonPlan } from '../lib/scheduler';
import type {
  BoxOfficeRow, DraftPick, Fixture, FixtureUpdate, League, LineupSnapshotRow, Matchweek, MatchweekStatus, Movie,
  MovieWeekScore, Notification, ReleaseChangeRow, ReleaseStatus, ReviewSnapshot, RosterSlot, Season, SeasonMovie,
  SeasonStatus, StandingRow, Team, Transaction } from '../lib/types';

export class ConflictError extends Error {}

export interface ReleaseHolder {
  teamId: string;
  userId: string;
  seasonId: string;
}

export interface Repo extends ManualInputSource {
  // leagues and teams
  createLeague(input: { name: string; ownerId: string; maxTeams: number; scoringConfig: Record<string, unknown> }): Promise<League>;
  getLeague(id: string): Promise<League | null>;
  setLeagueMaxTeams(id: string, maxTeams: number): Promise<void>; // commissioner setting: how many studios may join (2 to 10)
  updateLeagueConfig(id: string, scoringConfig: Record<string, unknown>): Promise<void>; // commissioner settings (scoring constants + rules)
  addTeam(leagueId: string, userId: string, name: string): Promise<Team>; // throws ConflictError if the user already has a team
  getTeam(id: string): Promise<Team | null>;
  listTeams(leagueId: string): Promise<Team[]>;
  renameTeam(teamId: string, name: string): Promise<void>; // throws ConflictError if the name is taken in that league (case-insensitive)

  // accounts
  ensureProfile(userId: string, displayName: string): Promise<string>; // creates the profile row if the sign-up trigger has not yet; returns the stored display name
  setDisplayName(userId: string, name: string): Promise<void>;
  setUsername(userId: string, username: string | null): Promise<void>; // the @handle from the member's profile, shown on awards
  listMembers(userIds: readonly string[]): Promise<Array<{ userId: string; displayName: string | null; username: string | null }>>;
  listLeaguesForUser(userId: string): Promise<League[]>; // every league the user has a studio in, newest first

  // seasons and calendar
  createSeason(leagueId: string, plan: SeasonPlan, rounds: number): Promise<Season>;
  getActiveSeason(leagueId: string): Promise<Season | null>; // newest season in 'drafting' or 'active'
  getLatestSeason(leagueId: string): Promise<Season | null>; // newest season in any status, so a finished season stays viewable
  listActiveSeasons(): Promise<Season[]>; // status = 'active'
  setSeasonStatus(seasonId: string, status: SeasonStatus): Promise<void>;
  setSeasonRounds(seasonId: string, rounds: number): Promise<void>; // only while drafting: squad size changed
  listMatchweeks(seasonId: string): Promise<Matchweek[]>;
  setMatchweekStatus(matchweekId: string, status: MatchweekStatus): Promise<void>;

  // draft and rosters
  upsertSeasonMovies(rows: SeasonMovie[]): Promise<void>;
  listSeasonMovies(seasonId: string): Promise<SeasonMovie[]>;
  listPicks(seasonId: string): Promise<DraftPick[]>;
  insertPick(p: { seasonId: string; pickNo: number; teamId: string; movieId: string }): Promise<DraftPick>; // ConflictError on duplicate pick/movie
  listRosterSlots(seasonId: string, teamId?: string): Promise<RosterSlot[]>;
  replaceRosterSlots(teamId: string, seasonId: string, slots: RosterSlot[]): Promise<void>;

  // roster moves
  listTransactions(seasonId: string): Promise<Transaction[]>;
  insertTransaction(t: Omit<Transaction, 'id'>): Promise<Transaction>;
  updateTransaction(id: string, patch: Partial<Pick<Transaction, 'status'>>): Promise<void>;

  // movies and release tracking
  getMovies(ids: string[]): Promise<Movie[]>;
  upsertMovie(m: Omit<Movie, 'id'>): Promise<Movie>; // keyed by tmdbId. Existing rows only get metadata refreshed; releaseDate, releaseStatus and category are never overwritten
  listTrackedMovies(sinceDate: string): Promise<Movie[]>; // release_date >= sinceDate, or flagged (tbd/postponed/out_of_season)
  updateMovieRelease(id: string, patch: { releaseDate: string | null; releaseStatus: ReleaseStatus }): Promise<void>;
  insertReleaseChange(c: ReleaseChangeRow): Promise<void>;
  listActiveHolders(movieId: string): Promise<ReleaseHolder[]>; // teams with the movie in an ACTIVE slot in an active/drafting season
  insertNotifications(rows: Notification[]): Promise<void>;

  // box office, reviews and scores
  listBoxOffice(movieIds: string[]): Promise<BoxOfficeRow[]>;
  upsertBoxOffice(rows: BoxOfficeRow[]): Promise<void>;
  listReviewSnapshots(movieIds: string[]): Promise<ReviewSnapshot[]>;
  insertReviewSnapshots(rows: ReviewSnapshot[]): Promise<void>;
  listMovieWeekScores(weekendStart: string): Promise<MovieWeekScore[]>;
  upsertMovieWeekScores(rows: MovieWeekScore[]): Promise<void>;

  // matchweek results
  listLineupSnapshots(matchweekId: string): Promise<LineupSnapshotRow[]>;
  replaceLineupSnapshots(matchweekId: string, rows: LineupSnapshotRow[]): Promise<void>;
  listFixtures(matchweekId: string): Promise<Fixture[]>;
  listScoredFixtures(seasonId: string): Promise<Fixture[]>; // status provisional or final; byes and pool entries included (away null)
  updateFixtures(rows: FixtureUpdate[]): Promise<void>;
  saveStandings(seasonId: string, rows: StandingRow[], provisional: boolean): Promise<void>;
  getStandings(seasonId: string): Promise<{ rows: StandingRow[]; provisional: boolean } | null>;

  // manual data staging (admin CSV import)
  upsertBoxOfficeInputs(rows: BoxOfficeInput[]): Promise<void>;
  upsertReviewInputs(rows: ReviewInput[]): Promise<void>;

  // audit
  startJobRun(job: string, detail?: Record<string, unknown>): Promise<string>;
  finishJobRun(id: string, status: 'ok' | 'error', detail: Record<string, unknown>): Promise<void>;
}
