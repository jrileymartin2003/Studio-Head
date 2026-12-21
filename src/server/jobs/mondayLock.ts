// Monday-morning job: lock the weekend's box office and reviews, score every head-to-head fixture,
// and rebuild the league table. Safe to run repeatedly: everything is recomputed from raw data, never incremented.
import { reviewCutoff, weekendEndsAt, weekendIndex, weekendStartOf } from '../../lib/calendar';
import { autoSub, isLiveMovie, type LineupInput } from '../../lib/lineup';
import type { BoxOfficeProvider, ProviderMovie, ReviewProvider } from '../../lib/providers';
import { applyEmphasis, computeWindowScores, resolveConfig, resultFromScores, sumTeamWeek, type RawScore, type ReviewValues, type WeekPoints } from '../../lib/scoring';
import { computeStandings } from '../../lib/scheduler';
import {
  resolveRules, type PickupRules, type SquadConfig, type ActiveSlot, type BoxOfficeRow, type Category, type FixtureUpdate, type LineupSnapshotRow, type Matchweek,
  type MovieWeekScore, type ReviewSnapshot, type RosterSlot, type ScoringConfig, type Season, type Team,
} from '../../lib/types';
import type { Repo } from '../repo';
import { processClaims } from '../moves';
import { resolvePickups } from '../pickups';
import { scorePickupTeamWeek, type PickupWeekCtx } from '../pickupScoring';

export interface LockDeps {
  repo: Repo;
  boxOffice: BoxOfficeProvider;
  reviews: ReviewProvider;
}

export interface LockSummary {
  seasons: Array<{ seasonId: string; matchweeks: Array<{ matchweekId: string; idx: number; status: 'provisional' | 'final' }> }>;
}

export async function runMondayLock(deps: LockDeps, now: Date = new Date()): Promise<LockSummary> {
  const { repo } = deps;
  const jobId = await repo.startJobRun('monday-lock', { now: now.toISOString() });
  const summary: LockSummary = { seasons: [] };
  try {
    for (const season of await repo.listActiveSeasons()) {
      const league = await repo.getLeague(season.leagueId);
      if (!league) continue;
      const config = resolveConfig(league.scoringConfig);
      const teams = await repo.listTeams(league.id);
      const matchweeks = await repo.listMatchweeks(season.id);
      const pending = matchweeks.filter((m) => m.status !== 'final' && now.getTime() >= Date.parse(weekendEndsAt(m.weekendStart)));
      const seasonSummary: LockSummary['seasons'][number] = { seasonId: season.id, matchweeks: [] };
      if (!pending.length) continue;

      const rules = resolveRules(league);
      if (rules.format === 'pickup') await resolvePickups(repo, league.id, now); // settle bids before reading rosters
      const rosterSlots = await repo.listRosterSlots(season.id);
      const seasonMovies = await repo.listSeasonMovies(season.id);
      for (const mw of pending) {
        const status = await lockMatchweek(deps, { season, mw, teams, config, squad: rules.squad, pickup: rules.format === 'pickup' ? rules.pickup : null, lastIdx: matchweeks.length - 1, rosterSlots, seasonMovies, now });
        seasonSummary.matchweeks.push({ matchweekId: mw.id, idx: mw.idx, status });
      }

      // Standings: recompute from every scored fixture in the season.
      const fixtures = await repo.listScoredFixtures(season.id);
      const rows = computeStandings(teams, fixtures, config.drawMargin);
      await repo.saveStandings(season.id, rows, fixtures.some((f) => f.status === 'provisional'));
      const all = await repo.listMatchweeks(season.id);
      if (all.length && all.every((m) => m.status === 'final')) await repo.setSeasonStatus(season.id, 'complete');
      await processClaims(repo, league.id, now);
      summary.seasons.push(seasonSummary);
    }
    await repo.finishJobRun(jobId, 'ok', { summary });
    return summary;
  } catch (e) {
    await repo.finishJobRun(jobId, 'error', { message: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

interface MatchweekCtx {
  season: Season;
  mw: Matchweek;
  teams: Team[];
  config: ScoringConfig;
  squad: SquadConfig;
  pickup: PickupRules | null; // set in a pickup league: every owned film scores, no lineups
  lastIdx: number;
  rosterSlots: RosterSlot[];
  seasonMovies: Array<{ movieId: string; projOpeningWw: number | null; category: Category }>;
  now: Date;
}

async function lockMatchweek(deps: LockDeps, c: MatchweekCtx): Promise<'provisional' | 'final'> {
  const { repo } = deps;
  const { mw, config, now } = c;
  const weekendStart = mw.weekendStart;

  // 1. The manager's lineup for each team. Reuse the saved snapshot on re-runs so later edits for the
  //    next week never leak back into this one.
  const saved = await repo.listLineupSnapshots(mw.id);
  const lineups = new Map<string, LineupInput>();
  for (const t of c.teams) {
    const fromSaved = saved.filter((s) => s.teamId === t.id);
    if (c.pickup) {
      lineups.set(t.id, { active: c.rosterSlots.filter((r) => r.teamId === t.id).map((r) => ({ slot: r.slot as ActiveSlot, movieId: r.movieId })), bench: [] });
    } else if (fromSaved.length) {
      lineups.set(t.id, {
        active: fromSaved.filter((s) => s.slot !== 'bench').map((s) => ({ slot: s.slot as ActiveSlot, movieId: s.originalMovieId })),
        bench: fromSaved.filter((s) => s.slot === 'bench' && s.originalMovieId).map((s) => ({ order: s.benchOrder ?? 0, movieId: s.originalMovieId! })),
      });
    } else {
      const slots = c.rosterSlots.filter((r) => r.teamId === t.id);
      lineups.set(t.id, {
        active: c.squad.slots.map(({ key: slot }) => ({ slot, movieId: slots.find((r) => r.slot === slot)?.movieId ?? null })),
        bench: slots.filter((r) => r.slot === 'bench').map((r) => ({ order: r.benchOrder ?? 0, movieId: r.movieId })),
      });
    }
  }

  const owned = [...new Set([...lineups.values()].flatMap((l) => [...l.active.map((a) => a.movieId), ...l.bench.map((b) => b.movieId)]).filter((x): x is string => !!x))];
  const movieIds = c.pickup ? [...new Set([...owned, ...c.seasonMovies.map((s) => s.movieId)])] : owned;
  const movies = new Map((await repo.getMovies(movieIds)).map((m) => [m.id, m]));
  const categoryOf = (id: string): Category => c.seasonMovies.find((s) => s.movieId === id)?.category ?? movies.get(id)?.category ?? 'Other';
  const live = (id: string) => {
    const m = movies.get(id);
    return !!m && isLiveMovie(m, weekendStart, config.windowWeekends);
  };
  const liveMovies = movieIds.map((id) => movies.get(id)!).filter((m) => m && live(m.id));
  const providerMovies: ProviderMovie[] = liveMovies.map((m) => ({ id: m.id, tmdbId: m.tmdbId, releaseDate: m.releaseDate! }));

  // 2. Pull box office. Never replace a final row with a non-final one.
  const existingBo = await repo.listBoxOffice(movieIds);
  const incoming = await deps.boxOffice.getWeekend({ weekendStart, movies: providerMovies });
  const toWrite: BoxOfficeRow[] = [];
  for (const r of incoming) {
    const m = movies.get(r.movieId);
    if (!m?.releaseDate) continue;
    const prev = existingBo.find((x) => x.movieId === r.movieId && x.weekendStart === r.weekendStart);
    if (prev?.isFinal && !r.isFinal) continue;
    toWrite.push({ ...r, weekendIndex: weekendIndex(m.releaseDate, r.weekendStart) });
  }
  await repo.upsertBoxOffice(toWrite);
  const bo = await repo.listBoxOffice(movieIds);

  // 3. Pull reviews; store a snapshot only when a value changed.
  const snaps = await repo.listReviewSnapshots(movieIds);
  const incomingReviews = await deps.reviews.getReviews({ movies: providerMovies });
  const newSnaps: ReviewSnapshot[] = [];
  for (const r of incomingReviews) {
    const latest = latestSnapshot(snaps.filter((s) => s.movieId === r.movieId), now.toISOString());
    if (latest && latest.criticsPct === r.criticsPct && latest.audiencePct === r.audiencePct) continue;
    if (r.criticsPct === null && r.audiencePct === null) continue;
    newSnaps.push({ ...r, capturedAt: now.toISOString() });
  }
  if (newSnaps.length) await repo.insertReviewSnapshots(newSnaps);
  const allSnaps = [...snaps, ...newSnaps];

  // 4. Raw points for every live movie this weekend.
  const rawByMovie = new Map<string, RawScore>();
  const scoreRows: MovieWeekScore[] = [];
  let pendingData = false;
  const cutoffPassed = now.getTime() >= Date.parse(reviewCutoff(weekendStart));
  const projOf = (id: string) => c.seasonMovies.find((s) => s.movieId === id)?.projOpeningWw ?? null;
  for (const m of liveMovies) {
    const k = weekendIndex(m.releaseDate!, weekendStart);
    const series = bo.filter((r) => r.movieId === m.id && r.weekendIndex <= k);
    const reviewAt = (idx: number): ReviewValues => {
      const cutoff = reviewCutoff(weekendStartOf(m.releaseDate!, idx));
      const s = latestSnapshot(allSnaps.filter((x) => x.movieId === m.id), cutoff);
      return { criticsPct: s?.criticsPct ?? null, audiencePct: s?.audiencePct ?? null };
    };
    const scores = computeWindowScores({ series, reviewAt, projOpeningWw: projOf(m.id), config });
    const mine = scores.find((s) => s.weekendIndex === k);
    const row = series.find((r) => r.weekendIndex === k);
    if (mine) {
      rawByMovie.set(m.id, mine);
      scoreRows.push({ movieId: m.id, weekendStart, weekendIndex: k, boRaw: mine.boRaw, criticRaw: mine.criticRaw, audienceRaw: mine.audienceRaw, surprise: mine.surprise });
    }
    if (!row || !row.isFinal) pendingData = true;
    if (k === 1 && reviewAt(1).criticsPct === null && !cutoffPassed) pendingData = true;
  }
  await repo.upsertMovieWeekScores(scoreRows);

  const points = new Map<string, WeekPoints>();
  for (const [id, raw] of rawByMovie) points.set(id, applyEmphasis(raw, config.emphasis, config));

  if (c.pickup) return scorePickupWeek(deps, c, { movies, live, points, bo, pendingData });

  // 5. Resolve lineups (auto-subs) and snapshot them.
  const resolvedByTeam = new Map<string, ReturnType<typeof autoSub>>();
  const snapshotRows: LineupSnapshotRow[] = [];
  for (const t of c.teams) {
    const lineup = lineups.get(t.id)!;
    const resolved = autoSub(lineup, categoryOf, live, c.squad);
    resolvedByTeam.set(t.id, resolved);
    for (const r of resolved) {
      snapshotRows.push({ matchweekId: mw.id, teamId: t.id, slot: r.slot, benchOrder: null, originalMovieId: r.originalMovieId, movieId: r.movieId, subbedIn: r.subbedIn });
    }
    for (const b of [...lineup.bench].sort((x, y) => x.order - y.order)) {
      snapshotRows.push({ matchweekId: mw.id, teamId: t.id, slot: 'bench', benchOrder: b.order, originalMovieId: b.movieId, movieId: b.movieId, subbedIn: false });
    }
  }
  await repo.replaceLineupSnapshots(mw.id, snapshotRows);

  // 6. Score fixtures.
  const status: 'provisional' | 'final' = pendingData ? 'provisional' : 'final';
  const weekOf = (teamId: string) => sumTeamWeek((resolvedByTeam.get(teamId) ?? []).map((r) => r.movieId), points);
  const updates: FixtureUpdate[] = [];
  for (const f of await repo.listFixtures(mw.id)) {
    const home = weekOf(f.home);
    if (f.away === null) {
      updates.push({ id: f.id, homeScore: home.total, awayScore: null, homeBo: home.bo, homeReview: home.review, awayBo: null, awayReview: null, result: null, status });
      continue;
    }
    const away = weekOf(f.away);
    const res = resultFromScores(home.total, away.total, config.drawMargin);
    updates.push({ id: f.id, homeScore: home.total, awayScore: away.total, homeBo: home.bo, homeReview: home.review, awayBo: away.bo, awayReview: away.review, result: res.result, status });
  }
  await repo.updateFixtures(updates);
  await repo.setMatchweekStatus(mw.id, status);
  return status;
}

function latestSnapshot(rows: ReviewSnapshot[], before: string): ReviewSnapshot | undefined {
  return rows.filter((r) => r.capturedAt < before).sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1))[0];
}

/** Pickup league: every owned film in its window scores (tentpoles multiplied), plus the weekend's bonuses. */
async function scorePickupWeek(
  deps: LockDeps, c: MatchweekCtx,
  d: { movies: Map<string, import('../../lib/types').Movie>; live: (id: string) => boolean; points: Map<string, WeekPoints>; bo: BoxOfficeRow[]; pendingData: boolean },
): Promise<'provisional' | 'final'> {
  const { repo } = deps;
  const { mw } = c;
  const [picks, transactions] = await Promise.all([repo.listPicks(c.season.id), repo.listTransactions(c.season.id)]);
  const ctx: PickupWeekCtx = {
    rules: c.pickup!, mw, lastIdx: c.lastIdx, tentpoles: new Set(picks.map((p) => p.movieId)), transactions, movies: d.movies,
    categoryOf: (id) => c.seasonMovies.find((s) => s.movieId === id)?.category ?? d.movies.get(id)?.category ?? 'Other',
    projOf: (id) => c.seasonMovies.find((s) => s.movieId === id)?.projOpeningWw ?? null,
    boxOffice: d.bo,
  };
  const weeks = new Map(c.teams.map((t) => [t.id, scorePickupTeamWeek(t.id, c.rosterSlots, d.points, d.live, ctx)]));
  const snapshotRows: LineupSnapshotRow[] = [];
  for (const [teamId, w] of weeks) for (const f of w.films) snapshotRows.push({ matchweekId: mw.id, teamId, slot: f.slot, benchOrder: null, originalMovieId: f.movieId, movieId: f.movieId, subbedIn: false });
  await repo.replaceLineupSnapshots(mw.id, snapshotRows);
  const status: 'provisional' | 'final' = d.pendingData ? 'provisional' : 'final';
  const updates: FixtureUpdate[] = [];
  for (const f of await repo.listFixtures(mw.id)) {
    const home = weeks.get(f.home)!;
    if (f.away === null) { updates.push({ id: f.id, homeScore: home.total, awayScore: null, homeBo: home.bo, homeReview: home.review, awayBo: null, awayReview: null, result: null, status }); continue; }
    const away = weeks.get(f.away)!;
    const res = resultFromScores(home.total, away.total, c.config.drawMargin);
    updates.push({ id: f.id, homeScore: home.total, awayScore: away.total, homeBo: home.bo, homeReview: home.review, awayBo: away.bo, awayReview: away.review, result: res.result, status });
  }
  await repo.updateFixtures(updates);
  await repo.setMatchweekStatus(mw.id, status);
  return status;
}
