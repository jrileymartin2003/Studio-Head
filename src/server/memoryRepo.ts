// In-memory Repo used by tests (and handy for local demos). Mirrors the constraints the SQL schema enforces.
import type { BoxOfficeInput, ReviewInput } from '../lib/providers';
import type { SeasonPlan } from '../lib/scheduler';
import type {
  BoxOfficeRow, DraftPick, Fixture, FixtureUpdate, League, LineupSnapshotRow, Matchweek, MatchweekStatus, Movie,
  MovieWeekScore, Notification, ReleaseChangeRow, ReleaseStatus, ReviewSnapshot, RosterSlot, Season, SeasonMovie,
  SeasonStatus, StandingRow, Team, Transaction,
} from '../lib/types';
import { ConflictError, type ReleaseHolder, type Repo } from './repo';

export class MemoryRepo implements Repo {
  private seq = 0;
  private id(prefix: string) {
    return `${prefix}-${++this.seq}`;
  }
  leagues: League[] = [];
  teams: Team[] = [];
  seasons: Season[] = [];
  matchweeks: Matchweek[] = [];
  seasonMovies: SeasonMovie[] = [];
  picks: DraftPick[] = [];
  rosterSlots: RosterSlot[] = [];
  transactions: Transaction[] = [];
  movies: Movie[] = [];
  releaseChanges: ReleaseChangeRow[] = [];
  notifications: Notification[] = [];
  boxOffice: BoxOfficeRow[] = [];
  reviews: ReviewSnapshot[] = [];
  weekScores: MovieWeekScore[] = [];
  lineupSnapshots: LineupSnapshotRow[] = [];
  fixtures: Fixture[] = [];
  standings = new Map<string, { rows: StandingRow[]; provisional: boolean }>();
  boInputs: BoxOfficeInput[] = [];
  reviewInputs: ReviewInput[] = [];
  jobRuns: Array<{ id: string; job: string; status: string; detail: Record<string, unknown> }> = [];

  async createLeague(i: { name: string; ownerId: string; maxTeams: number; scoringConfig: Record<string, unknown> }) {
    const l: League = { id: this.id('league'), name: i.name, ownerId: i.ownerId, maxTeams: i.maxTeams, status: 'open', scoringConfig: i.scoringConfig, createdAt: new Date().toISOString() };
    this.leagues.push(l);
    return l;
  }
  async setLeagueMaxTeams(id: string, maxTeams: number) {
    const l = this.leagues.find((x) => x.id === id);
    if (l) l.maxTeams = maxTeams;
  }
  async updateLeagueConfig(id: string, scoringConfig: Record<string, unknown>) {
    const l = this.leagues.find((x) => x.id === id);
    if (l) l.scoringConfig = scoringConfig;
  }
  async setSeasonRounds(seasonId: string, rounds: number) {
    const s = this.seasons.find((x) => x.id === seasonId);
    if (s) s.rounds = rounds;
  }
  async getLeague(id: string) {
    return this.leagues.find((l) => l.id === id) ?? null;
  }
  async addTeam(leagueId: string, userId: string, name: string) {
    if (this.teams.some((t) => t.leagueId === leagueId && t.userId === userId)) throw new ConflictError('already in league');
    const joinOrder = this.teams.filter((t) => t.leagueId === leagueId).length + 1;
    const t: Team = { id: this.id('team'), leagueId, userId, name, joinOrder };
    this.teams.push(t);
    return t;
  }
  async getTeam(id: string) {
    return this.teams.find((t) => t.id === id) ?? null;
  }
  async listTeams(leagueId: string) {
    return this.teams.filter((t) => t.leagueId === leagueId).sort((a, b) => a.joinOrder - b.joinOrder);
  }
  async renameTeam(teamId: string, name: string) {
    const t = this.teams.find((x) => x.id === teamId);
    if (!t) return;
    if (this.teams.some((x) => x.leagueId === t.leagueId && x.id !== t.id && x.name.toLowerCase() === name.toLowerCase())) throw new ConflictError('studio name taken');
    t.name = name;
  }

  profiles = new Map<string, string>();
  async ensureProfile(userId: string, displayName: string) {
    if (!this.profiles.has(userId)) this.profiles.set(userId, displayName);
    return this.profiles.get(userId)!;
  }
  async setDisplayName(userId: string, name: string) {
    this.profiles.set(userId, name);
  }
  usernames = new Map<string, string | null>();
  async setUsername(userId: string, username: string | null) {
    this.usernames.set(userId, username);
  }
  async listMembers(userIds: readonly string[]) {
    return userIds.map((userId) => ({ userId, displayName: this.profiles.get(userId) ?? null, username: this.usernames.get(userId) ?? null }));
  }
  async listLeaguesForUser(userId: string) {
    const mine = new Set(this.teams.filter((t) => t.userId === userId).map((t) => t.leagueId));
    return this.leagues.filter((l) => mine.has(l.id)).reverse();
  }

  async createSeason(leagueId: string, plan: SeasonPlan, rounds: number) {
    const s: Season = {
      id: this.id('season'), leagueId, startWeekend: plan.startWeekend, matchweeks: plan.matchweeks.length, cycles: plan.cycles,
      seed: plan.seed, status: 'drafting', draftOrder: plan.draftOrder, rounds,
    };
    this.seasons.push(s);
    const mwIds: string[] = [];
    for (const m of plan.matchweeks) {
      const mw: Matchweek = { id: this.id('mw'), seasonId: s.id, idx: m.idx, weekendStart: m.weekendStart, lineupLocksAt: m.lineupLocksAt, status: 'open' };
      this.matchweeks.push(mw);
      mwIds[m.idx] = mw.id;
    }
    for (const f of plan.fixtures) {
      this.fixtures.push({
        id: this.id('fx'), matchweekId: mwIds[f.matchweek], home: f.home, away: f.away,
        homeScore: null, awayScore: null, homeBo: null, homeReview: null, awayBo: null, awayReview: null, result: null, status: 'scheduled',
      });
    }
    return s;
  }
  async getActiveSeason(leagueId: string) {
    return [...this.seasons].reverse().find((s) => s.leagueId === leagueId && s.status !== 'complete') ?? null;
  }
  async getLatestSeason(leagueId: string) {
    return [...this.seasons].reverse().find((s) => s.leagueId === leagueId) ?? null;
  }
  async listActiveSeasons() {
    return this.seasons.filter((s) => s.status === 'active');
  }
  async setSeasonStatus(seasonId: string, status: SeasonStatus) {
    const s = this.seasons.find((x) => x.id === seasonId);
    if (s) s.status = status;
  }
  async listMatchweeks(seasonId: string) {
    return this.matchweeks.filter((m) => m.seasonId === seasonId).sort((a, b) => a.idx - b.idx);
  }
  async setMatchweekStatus(id: string, status: MatchweekStatus) {
    const m = this.matchweeks.find((x) => x.id === id);
    if (m) m.status = status;
  }

  async upsertSeasonMovies(rows: SeasonMovie[]) {
    for (const r of rows) {
      const i = this.seasonMovies.findIndex((x) => x.seasonId === r.seasonId && x.movieId === r.movieId);
      if (i >= 0) this.seasonMovies[i] = r;
      else this.seasonMovies.push(r);
    }
  }
  async listSeasonMovies(seasonId: string) {
    return this.seasonMovies.filter((x) => x.seasonId === seasonId);
  }
  async listPicks(seasonId: string) {
    return this.picks.filter((p) => p.seasonId === seasonId).sort((a, b) => a.pickNo - b.pickNo);
  }
  async insertPick(p: { seasonId: string; pickNo: number; teamId: string; movieId: string }) {
    if (this.picks.some((x) => x.seasonId === p.seasonId && (x.pickNo === p.pickNo || x.movieId === p.movieId))) throw new ConflictError('pick conflict');
    const pick: DraftPick = { id: this.id('pick'), ...p, madeAt: new Date().toISOString() };
    this.picks.push(pick);
    return pick;
  }
  async listRosterSlots(seasonId: string, teamId?: string) {
    return this.rosterSlots.filter((r) => r.seasonId === seasonId && (!teamId || r.teamId === teamId));
  }
  async replaceRosterSlots(teamId: string, seasonId: string, slots: RosterSlot[]) {
    this.rosterSlots = this.rosterSlots.filter((r) => !(r.teamId === teamId && r.seasonId === seasonId)).concat(slots);
  }

  async listTransactions(seasonId: string) {
    return this.transactions.filter((t) => t.seasonId === seasonId);
  }
  async insertTransaction(t: Omit<Transaction, 'id'>) {
    const row = { ...t, id: this.id('tx') };
    this.transactions.push(row);
    return row;
  }
  async updateTransaction(id: string, patch: Partial<Pick<Transaction, 'status'>>) {
    const t = this.transactions.find((x) => x.id === id);
    if (t) Object.assign(t, patch);
  }

  async getMovies(ids: string[]) {
    return this.movies.filter((m) => ids.includes(m.id));
  }
  async upsertMovie(m: Omit<Movie, 'id'>) {
    const i = this.movies.findIndex((x) => x.tmdbId === m.tmdbId);
    if (i >= 0) {
      const old = this.movies[i];
      this.movies[i] = { ...m, id: old.id, category: old.category, releaseDate: old.releaseDate, releaseStatus: old.releaseStatus };
      return this.movies[i];
    }
    const created: Movie = { ...m, id: this.id('movie') };
    this.movies.push(created);
    return created;
  }
  async listTrackedMovies(sinceDate: string) {
    return this.movies.filter((m) => (m.releaseDate !== null && m.releaseDate >= sinceDate) || ['tbd', 'postponed', 'out_of_season'].includes(m.releaseStatus));
  }
  async updateMovieRelease(id: string, patch: { releaseDate: string | null; releaseStatus: ReleaseStatus }) {
    const m = this.movies.find((x) => x.id === id);
    if (m) {
      m.releaseDate = patch.releaseDate;
      m.releaseStatus = patch.releaseStatus;
    }
  }
  async insertReleaseChange(c: ReleaseChangeRow) {
    this.releaseChanges.push(c);
  }
  async listActiveHolders(movieId: string): Promise<ReleaseHolder[]> {
    const live = new Set(this.seasons.filter((s) => s.status !== 'complete').map((s) => s.id));
    return this.rosterSlots
      .filter((r) => r.movieId === movieId && r.slot !== 'bench' && live.has(r.seasonId))
      .map((r) => ({ teamId: r.teamId, userId: this.teams.find((t) => t.id === r.teamId)!.userId, seasonId: r.seasonId }));
  }
  async insertNotifications(rows: Notification[]) {
    this.notifications.push(...rows);
  }

  async listBoxOffice(movieIds: string[]) {
    return this.boxOffice.filter((b) => movieIds.includes(b.movieId));
  }
  async upsertBoxOffice(rows: BoxOfficeRow[]) {
    for (const r of rows) {
      const i = this.boxOffice.findIndex((x) => x.movieId === r.movieId && x.weekendStart === r.weekendStart);
      if (i >= 0) this.boxOffice[i] = r;
      else this.boxOffice.push(r);
    }
  }
  async listReviewSnapshots(movieIds: string[]) {
    return this.reviews.filter((r) => movieIds.includes(r.movieId));
  }
  async insertReviewSnapshots(rows: ReviewSnapshot[]) {
    this.reviews.push(...rows);
  }
  async listMovieWeekScores(weekendStart: string) {
    return this.weekScores.filter((s) => s.weekendStart === weekendStart);
  }
  async upsertMovieWeekScores(rows: MovieWeekScore[]) {
    for (const r of rows) {
      const i = this.weekScores.findIndex((x) => x.movieId === r.movieId && x.weekendStart === r.weekendStart);
      if (i >= 0) this.weekScores[i] = r;
      else this.weekScores.push(r);
    }
  }

  async listLineupSnapshots(matchweekId: string) {
    return this.lineupSnapshots.filter((l) => l.matchweekId === matchweekId);
  }
  async replaceLineupSnapshots(matchweekId: string, rows: LineupSnapshotRow[]) {
    this.lineupSnapshots = this.lineupSnapshots.filter((l) => l.matchweekId !== matchweekId).concat(rows);
  }
  async listFixtures(matchweekId: string) {
    return this.fixtures.filter((f) => f.matchweekId === matchweekId);
  }
  async listScoredFixtures(seasonId: string) {
    const mws = new Set(this.matchweeks.filter((m) => m.seasonId === seasonId).map((m) => m.id));
    return this.fixtures.filter((f) => mws.has(f.matchweekId) && (f.status === 'provisional' || f.status === 'final'));
  }
  async updateFixtures(rows: FixtureUpdate[]) {
    for (const r of rows) {
      const f = this.fixtures.find((x) => x.id === r.id);
      if (f) Object.assign(f, { homeScore: r.homeScore, awayScore: r.awayScore, homeBo: r.homeBo, homeReview: r.homeReview, awayBo: r.awayBo, awayReview: r.awayReview, result: r.result, status: r.status });
    }
  }
  async saveStandings(seasonId: string, rows: StandingRow[], provisional: boolean) {
    this.standings.set(seasonId, { rows, provisional });
  }
  async getStandings(seasonId: string) {
    return this.standings.get(seasonId) ?? null;
  }

  async upsertBoxOfficeInputs(rows: BoxOfficeInput[]) {
    for (const r of rows) {
      const i = this.boInputs.findIndex((x) => x.tmdbId === r.tmdbId && x.weekendStart === r.weekendStart);
      if (i >= 0) this.boInputs[i] = r;
      else this.boInputs.push(r);
    }
  }
  async upsertReviewInputs(rows: ReviewInput[]) {
    for (const r of rows) {
      const i = this.reviewInputs.findIndex((x) => x.tmdbId === r.tmdbId);
      if (i >= 0) this.reviewInputs[i] = r;
      else this.reviewInputs.push(r);
    }
  }
  async listBoxOfficeInputs(weekendStart: string) {
    return this.boInputs.filter((x) => x.weekendStart === weekendStart);
  }
  async listReviewInputs() {
    return [...this.reviewInputs];
  }

  async startJobRun(job: string, detail: Record<string, unknown> = {}) {
    const id = this.id('job');
    this.jobRuns.push({ id, job, status: 'running', detail });
    return id;
  }
  async finishJobRun(id: string, status: 'ok' | 'error', detail: Record<string, unknown>) {
    const j = this.jobRuns.find((x) => x.id === id);
    if (j) Object.assign(j, { status, detail });
  }
}
