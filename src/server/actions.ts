// Request-level logic behind the user-facing API routes. Routes stay thin; everything testable lives here.
import { assignDefaultLineup, slotAccepts } from '../lib/lineup';
import { genreNeeds, teamForPick, totalPicks, validateRosterAfterPick } from '../lib/draft';
import { computePoolStandings, computeStandings, rankBonuses } from '../lib/scheduler';
import { weekendStartOf } from '../lib/calendar';
import { applyEmphasis, EMPHASIS, resolveConfig } from '../lib/scoring';
import { resolveWeights } from '../lib/season';
import {
  buildSquad, draftSize, rosterSize, resolveRules, slotKeys, type Category, type DraftPick, type Fixture, type RosterSlot, type ScoringWeights, type StandingRow,
} from '../lib/types';
import { HttpError } from './errors';
import { checkStudioName, cleanName, STUDIO_NAME_MAX, STUDIO_NAME_MIN } from './lobby';
import { ConflictError, type Repo } from './repo';
import { scorePickupTeamWeek } from './pickupScoring';
import { isLiveMovie } from '../lib/lineup';

/** A league can be as small as a head-to-head between two friends or as big as ten studios. */
export const MIN_TEAMS = 2, MAX_TEAMS = 10;

export async function createLeague(repo: Repo, userId: string, body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = cleanName(b.name, 60);
  const maxTeams = Number(b.maxTeams ?? 8);
  const emphasis = b.emphasis ?? 'balanced';
  if (name.length < 2) throw new HttpError(422, 'name must be 2-60 characters');
  if (!Number.isInteger(maxTeams) || maxTeams < MIN_TEAMS || maxTeams > MAX_TEAMS) throw new HttpError(422, `maxTeams must be an integer from ${MIN_TEAMS} to ${MAX_TEAMS}`);
  if (!['balanced', 'box_heavy', 'critics_choice'].includes(emphasis as string)) throw new HttpError(422, 'unknown emphasis');
  // A studio name is optional over the API (the league's name plus "FC" is the fallback), but one that is given must be valid.
  const given = cleanName(b.teamName, STUDIO_NAME_MAX);
  if (b.teamName !== undefined && b.teamName !== '' && given.length < STUDIO_NAME_MIN) throw new HttpError(422, `studio name must be ${STUDIO_NAME_MIN}-${STUDIO_NAME_MAX} characters`);
  const teamName = given || cleanName(`${name} FC`, STUDIO_NAME_MAX);
  await repo.ensureProfile(userId, 'Studio Head'); // leagues and teams point at the profile row
  // New leagues play the weekly-pickup format; leagues created before it keep their genre screens.
  const format = b.format === 'classic' ? 'classic' : 'pickup';
  const league = await repo.createLeague({ name, ownerId: userId, maxTeams, scoringConfig: { emphasis, rules: { format } } });
  const team = await repo.addTeam(league.id, userId, teamName);
  return { league, team };
}

export async function joinLeague(repo: Repo, userId: string, leagueId: string, body: unknown) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const teams = await repo.listTeams(leagueId);
  if (await repo.getActiveSeason(leagueId)) throw new HttpError(409, 'the season has already started');
  if (teams.length >= league.maxTeams) throw new HttpError(409, 'league is full');
  if (teams.some((t) => t.userId === userId)) throw new HttpError(409, 'you already have a team in this league');
  const name = await checkStudioName(repo, leagueId, (body as { teamName?: unknown } | null)?.teamName);
  await repo.ensureProfile(userId, 'Studio Head');
  try {
    return await repo.addTeam(leagueId, userId, name);
  } catch (e) {
    if (e instanceof ConflictError) throw new HttpError(409, 'you already have a team in this league, or that studio name was just taken');
    throw e;
  }
}

/** One snake-draft pick. Validates turn order, availability and the roster category rule. */
export async function makePick(repo: Repo, userId: string, leagueId: string, body: unknown) {
  const movieId = (body as { movieId?: unknown })?.movieId;
  if (typeof movieId !== 'string') throw new HttpError(422, 'movieId is required');
  const teams = await repo.listTeams(leagueId);
  const team = teams.find((t) => t.userId === userId);
  if (!team) throw new HttpError(403, 'you are not in this league');
  const season = await repo.getActiveSeason(leagueId);
  if (!season || season.status !== 'drafting') throw new HttpError(409, 'no draft is in progress');
  const rules = resolveRules(await repo.getLeague(leagueId));
  const picks = await repo.listPicks(season.id);
  const total = totalPicks(season.draftOrder.length, season.rounds);
  const pickNo = picks.length + 1;
  if (pickNo > total) throw new HttpError(409, 'the draft is complete');
  if (teamForPick(pickNo, season.draftOrder, rules.snake) !== team.id) throw new HttpError(403, 'it is not your turn');
  const pool = await repo.listSeasonMovies(season.id);
  const entry = pool.find((p) => p.movieId === movieId);
  if (!entry) throw new HttpError(404, 'that movie is not in this season\'s pool');
  if (picks.some((p) => p.movieId === movieId)) throw new HttpError(409, 'that movie has already been drafted');
  const mine = picks.filter((p) => p.teamId === team.id).map((p) => pool.find((x) => x.movieId === p.movieId)!.category);
  const check = rules.format === 'pickup' ? { ok: true as const } : validateRosterAfterPick(mine, entry.category, season.rounds, rules.squad, rules.strictGenres);
  if (!check.ok) {
    // Relaxation: if the board has nothing legal left for this team, any film is allowed so the draft can never deadlock.
    const taken = new Set(picks.map((p) => p.movieId));
    const anyLegal = pool.some((p) => !taken.has(p.movieId) && validateRosterAfterPick(mine, p.category, season.rounds, rules.squad, true).ok);
    if (anyLegal || mine.length >= season.rounds) throw new HttpError(422, check.reason);
  }

  let pick: DraftPick;
  try {
    pick = await repo.insertPick({ seasonId: season.id, pickNo, teamId: team.id, movieId });
  } catch (e) {
    if (e instanceof ConflictError) throw new HttpError(409, 'pick conflict, refresh the board');
    throw e;
  }

  if (mine.length + 1 === season.rounds && rules.format === 'pickup') {
    // Pickup league: the tentpoles open the studio's discography, one numbered slot each.
    const mineAll = [...picks.filter((p) => p.teamId === team.id), pick];
    await repo.replaceRosterSlots(team.id, season.id, mineAll.map((p, i) => ({ teamId: team.id, seasonId: season.id, movieId: p.movieId, slot: `d${i + 1}`, benchOrder: null })));
  } else if (mine.length + 1 === season.rounds) {
    const myPicks = [...picks.filter((p) => p.teamId === team.id), pick].map((p) => ({ movieId: p.movieId, category: pool.find((x) => x.movieId === p.movieId)!.category }));
    const lineup = assignDefaultLineup(myPicks, rules.squad);
    const slots: RosterSlot[] = [
      ...lineup.active.filter((a) => a.movieId).map((a) => ({ teamId: team.id, seasonId: season.id, movieId: a.movieId!, slot: a.slot, benchOrder: null })),
      ...lineup.bench.map((b) => ({ teamId: team.id, seasonId: season.id, movieId: b.movieId, slot: 'bench' as const, benchOrder: b.order })),
    ];
    await repo.replaceRosterSlots(team.id, season.id, slots);
  }
  const complete = pickNo === total;
  if (complete) await repo.setSeasonStatus(season.id, 'active');
  return { pick, complete, nextTeamId: complete ? null : teamForPick(pickNo + 1, season.draftOrder, rules.snake) };
}

export interface LineupBody {
  slots: Record<string, string>;
  bench: string[];
}

/** Replace a team's lineup for the next unlocked matchweek. */
export async function updateLineup(repo: Repo, userId: string, teamId: string, body: unknown, now: Date = new Date()) {
  const team = await repo.getTeam(teamId);
  if (!team) throw new HttpError(404, 'team not found');
  if (team.userId !== userId) throw new HttpError(403, 'not your team');
  const season = await repo.getActiveSeason(team.leagueId);
  if (!season || season.status !== 'active') throw new HttpError(409, 'lineups can be edited once the draft is complete');
  const next = (await repo.listMatchweeks(season.id)).find((m) => m.status === 'open');
  if (!next) throw new HttpError(409, 'the season is over');
  if (now.getTime() >= Date.parse(next.lineupLocksAt)) {
    throw new HttpError(423, `lineups for week ${next.idx + 1} locked at ${next.lineupLocksAt}; edits reopen after Monday's scoring run`);
  }

  const squad = resolveRules(await repo.getLeague(team.leagueId)).squad;
  const ROSTER_SIZE = rosterSize(squad);
  const b = body as Partial<LineupBody> | null;
  if (!b || typeof b.slots !== 'object' || !b.slots || !Array.isArray(b.bench) || b.bench.length !== squad.bench) throw new HttpError(422, `body needs slots{} for ${squad.slots.length} active slots and a bench of ${squad.bench}`);
  const active = slotKeys(squad).map((slot) => [slot, (b.slots as Record<string, unknown>)[slot]] as const);
  if (active.some(([, id]) => typeof id !== 'string')) throw new HttpError(422, 'every active slot needs a movieId');
  const ids = [...active.map(([, id]) => id as string), ...b.bench.map(String)];
  const current = await repo.listRosterSlots(season.id, team.id);
  if (ids.length !== ROSTER_SIZE || new Set(ids).size !== ROSTER_SIZE) throw new HttpError(422, `lineup must use each of your ${ROSTER_SIZE} movies exactly once`);
  if (!ids.every((id) => current.some((r) => r.movieId === id))) throw new HttpError(422, 'lineup contains a movie that is not on your roster');
  const pool = await repo.listSeasonMovies(season.id);
  const cat = (id: string): Category => pool.find((p) => p.movieId === id)!.category;
  for (const [slot, id] of active) {
    if (!slotAccepts(slot, cat(id as string), squad)) throw new HttpError(422, `${cat(id as string)} cannot start in the ${squad.slots.find((x) => x.key === slot)?.label ?? slot} slot`);
  }
  const slots: RosterSlot[] = [
    ...active.map(([slot, id]) => ({ teamId: team.id, seasonId: season.id, movieId: id as string, slot, benchOrder: null })),
    ...b.bench.map((id, i) => ({ teamId: team.id, seasonId: season.id, movieId: String(id), slot: 'bench' as const, benchOrder: i + 1 })),
  ];
  await repo.replaceRosterSlots(team.id, season.id, slots);
  return { matchweek: next.idx + 1, locksAt: next.lineupLocksAt };
}

export async function getStandingsView(repo: Repo, leagueId: string) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const season = await repo.getLatestSeason(leagueId);
  const teams = await repo.listTeams(leagueId);
  if (!season) return { season: null, provisional: false, rows: [] as Array<StandingRow & { teamName: string }> };
  const saved = await repo.getStandings(season.id);
  let rows: StandingRow[];
  let provisional: boolean;
  if (saved) {
    ({ rows, provisional } = saved);
  } else {
    const fixtures = await repo.listScoredFixtures(season.id);
    const rules = resolveRules(league);
    rows = rules.format === 'pickup' ? computePoolStandings(teams, fixtures, rules.pickup.bonus.rankScale) : computeStandings(teams, fixtures, resolveConfig(league.scoringConfig).drawMargin);
    provisional = fixtures.some((f) => f.status === 'provisional');
  }
  const name = new Map(teams.map((t) => [t.id, t.name]));
  // Form guide: each team's results in matchweek order (W/D/L), from scored weeks only.
  const form = new Map<string, Array<'W' | 'D' | 'L'>>();
  const scored = (await repo.listMatchweeks(season.id)).filter((m) => m.status === 'provisional' || m.status === 'final');
  for (const mw of scored) {
    for (const f of await repo.listFixtures(mw.id)) {
      if (!f.away || !f.result) continue;
      const add = (id: string, r: 'W' | 'D' | 'L') => form.set(id, [...(form.get(id) ?? []), r]);
      add(f.home, f.result === 'H' ? 'W' : f.result === 'D' ? 'D' : 'L');
      add(f.away, f.result === 'A' ? 'W' : f.result === 'D' ? 'D' : 'L');
    }
  }
  return {
    season: { id: season.id, status: season.status, matchweeks: season.matchweeks, startWeekend: season.startWeekend },
    provisional, playedWeeks: scored.length,
    rows: rows.map((r) => ({ ...r, teamName: name.get(r.teamId) ?? '?', form: form.get(r.teamId) ?? [] })),
  };
}

/** Head-to-head scoreboard for matchweek `week` (1-based): fixtures plus each side's movies and points. */
export async function getMatchupView(repo: Repo, leagueId: string, week: number) {
  const season = await repo.getLatestSeason(leagueId);
  if (!season) throw new HttpError(404, 'no season');
  const mw = (await repo.listMatchweeks(season.id)).find((m) => m.idx === week - 1);
  if (!mw) throw new HttpError(404, 'no such matchweek');
  const teams = await repo.listTeams(leagueId);
  const name = new Map(teams.map((t) => [t.id, t.name]));
  const fixtures: Fixture[] = await repo.listFixtures(mw.id);
  const snaps = await repo.listLineupSnapshots(mw.id);
  const scores = await repo.listMovieWeekScores(mw.weekendStart);
  const league = await repo.getLeague(leagueId);
  const config = resolveConfig(league?.scoringConfig);
  const emphasis = config.emphasis;
  // Before the weekend locks there are no snapshots yet: preview each side with its current lineup.
  const preview = snaps.length === 0 ? await repo.listRosterSlots(season.id) : [];
  const rows = snaps.length
    ? snaps
    : preview.map((r) => ({ matchweekId: mw.id, teamId: r.teamId, slot: r.slot, benchOrder: r.benchOrder, originalMovieId: r.movieId, movieId: r.movieId, subbedIn: false }));
  const grossRows = await repo.listBoxOffice([...new Set(rows.map((r) => r.movieId).filter((x): x is string => !!x))]);
  const rules = resolveRules(league);
  if (rules.format === 'pickup') return pickupMatchup(repo, { season, mw, week, teams: name, fixtures, snaps, scores, config, rules, preview: snaps.length === 0 });
  const side = (teamId: string | null) =>
    teamId === null
      ? null
      : {
          teamId, teamName: name.get(teamId),
          lineup: rows.filter((s) => s.teamId === teamId).map((s) => {
            const raw = scores.find((x) => x.movieId === s.movieId) ?? null;
            return {
              slot: s.slot, benchOrder: s.benchOrder, movieId: s.movieId, originalMovieId: s.originalMovieId, subbedIn: s.subbedIn,
              raw, points: raw ? applyEmphasis(raw, emphasis, config) : null,
              grossWw: grossRows.find((b) => b.movieId === s.movieId && b.weekendStart === mw.weekendStart)?.wwWeekend ?? null,
            };
          }),
        };
  return {
    week, weekendStart: mw.weekendStart, status: mw.status, emphasis, preview: snaps.length === 0,
    fixtures: fixtures.map((f) => ({ ...f, homeSide: side(f.home), awaySide: side(f.away) })),
  };
}

/** Draft for whoever is on the clock: best remaining projection that still keeps the roster legal. */
export async function autoPick(repo: Repo, userId: string, leagueId: string, noise?: () => number) {
  const teams = await repo.listTeams(leagueId);
  const team = teams.find((t) => t.userId === userId);
  if (!team) throw new HttpError(403, 'you are not in this league');
  const season = await repo.getActiveSeason(leagueId);
  if (!season || season.status !== 'drafting') throw new HttpError(409, 'no draft is in progress');
  const rules = resolveRules(await repo.getLeague(leagueId));
  const picks = await repo.listPicks(season.id);
  const pool = await repo.listSeasonMovies(season.id);
  const taken = new Set(picks.map((p) => p.movieId));
  const mine = picks.filter((p) => p.teamId === team.id).map((p) => pool.find((x) => x.movieId === p.movieId)!.category);
  const ranked = pool
    .filter((p) => !taken.has(p.movieId))
    .map((p) => ({ p, v: (p.projOpeningWw ?? 0) * (noise ? 0.75 + 0.5 * noise() : 1) }))
    .sort((a, b) => b.v - a.v);
  // Fill open genre slots first (scarce genres run out), then take the best projection that is legal.
  if (rules.format === 'pickup') {
    if (!ranked.length) throw new HttpError(409, 'no films are left to draft');
    return makePick(repo, userId, leagueId, { movieId: ranked[0].p.movieId });
  }
  const needs = rules.strictGenres ? genreNeeds(mine, rules.squad) : new Map();
  const choice = (needs.size ? ranked.find((r) => needs.has(r.p.category) && validateRosterAfterPick(mine, r.p.category, season.rounds, rules.squad, true).ok) : undefined)
    ?? ranked.find((r) => validateRosterAfterPick(mine, r.p.category, season.rounds, rules.squad, rules.strictGenres).ok)
    ?? ranked.find((r) => validateRosterAfterPick(mine, r.p.category, season.rounds, rules.squad, false).ok);
  if (!choice) throw new HttpError(409, 'no legal pick is available');
  return makePick(repo, userId, leagueId, { movieId: choice.p.movieId });
}

/** Everything the draft room, roster and lineup screens need in one read. */
export async function getLeagueState(repo: Repo, userId: string, leagueId: string) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const teams = await repo.listTeams(leagueId);
  const me = teams.find((t) => t.userId === userId) ?? null;
  const season = await repo.getLatestSeason(leagueId);
  // Each studio's owner: account name and the @handle they shared from their profile (shown on award statuettes).
  const members = (await repo.listMembers(teams.map((t) => t.userId))).map((m) => ({ teamId: teams.find((t) => t.userId === m.userId)!.id, displayName: m.displayName, username: m.username }));
  if (!season) return { league, teams, me, members, season: null };
  const [picks, pool, matchweeks, slots] = await Promise.all([
    repo.listPicks(season.id), repo.listSeasonMovies(season.id), repo.listMatchweeks(season.id), repo.listRosterSlots(season.id),
  ]);
  const movies = await repo.getMovies(pool.map((p) => p.movieId));
  const byId = new Map(movies.map((m) => [m.id, m]));
  const total = totalPicks(season.draftOrder.length, season.rounds);
  const complete = picks.length >= total;
  return {
    league, teams, me, members,
    season,
    draft: {
      picks, total, complete,
      pickNo: complete ? null : picks.length + 1,
      onTheClock: complete ? null : teamForPick(picks.length + 1, season.draftOrder, resolveRules(league).snake),
    },
    pool: pool.map((p) => ({ movieId: p.movieId, category: p.category, projOpeningWw: p.projOpeningWw, movie: byId.get(p.movieId) ?? null })),
    matchweeks,
    rosters: slots, // rosters are public once drafted
  };
}

/** The caller's eight films with status inputs, review scores and every scored weekend, for the My Slate screen. */
export async function getSlateView(repo: Repo, userId: string, leagueId: string) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const team = (await repo.listTeams(leagueId)).find((t) => t.userId === userId);
  if (!team) throw new HttpError(403, 'you are not in this league');
  const season = await repo.getLatestSeason(leagueId);
  if (!season) throw new HttpError(404, 'no season');
  const config = resolveConfig(league.scoringConfig);
  const slots = await repo.listRosterSlots(season.id, team.id);
  const ids = slots.map((r) => r.movieId);
  const [movies, pool, reviews, mws, picks] = await Promise.all([repo.getMovies(ids), repo.listSeasonMovies(season.id), repo.listReviewSnapshots(ids), repo.listMatchweeks(season.id), repo.listPicks(season.id)]);
  const drafted = new Set(picks.map((p) => p.movieId));
  const grossRows = await repo.listBoxOffice(ids);
  const films = [];
  for (const slot of slots) {
    const movie = movies.find((m) => m.id === slot.movieId);
    if (!movie) continue;
    const weeks = [];
    if (movie.releaseDate) {
      for (let k = 1; k <= config.windowWeekends; k++) {
        const ws = weekendStartOf(movie.releaseDate, k);
        const raw = (await repo.listMovieWeekScores(ws)).find((x) => x.movieId === movie.id);
        if (!raw) continue;
        weeks.push({
          k, weekendStart: ws, points: applyEmphasis(raw, config.emphasis, config),
          grossWw: grossRows.find((b) => b.movieId === movie.id && b.weekendStart === ws)?.wwWeekend ?? null,
          cumulativeWw: grossRows.find((b) => b.movieId === movie.id && b.weekendStart === ws)?.wwCumulative ?? null,
        });
      }
    }
    const review = reviews.filter((r) => r.movieId === movie.id).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0] ?? null;
    films.push({
      movie, slot: slot.slot, benchOrder: slot.benchOrder, category: pool.find((p) => p.movieId === movie.id)?.category ?? movie.category,
      projOpeningWw: pool.find((p) => p.movieId === movie.id)?.projOpeningWw ?? null,
      criticsPct: review?.criticsPct ?? null, audiencePct: review?.audiencePct ?? null,
      weeks, totalPoints: Math.round(weeks.reduce((t, w) => t + w.points.total, 0) * 100) / 100, tentpole: drafted.has(movie.id),
    });
  }
  const firstOpen = mws.find((m) => m.status === 'open') ?? null;
  return {
    teamId: team.id, emphasis: config.emphasis, multipliers: config.emphasisTable?.[config.emphasis] ?? EMPHASIS[config.emphasis],
    asOfWeekend: firstOpen?.weekendStart ?? mws.at(-1)?.weekendStart ?? null, editable: !!firstOpen, films,
  };
}

// ---- Commissioner settings -------------------------------------------------------------------------

const GROUPS = new Set<string | null>([...CATEGORIES_LIST(), null]);
function CATEGORIES_LIST(): string[] { return ['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy']; }

/** Settings screen payload: the league's rules and scoring constants plus what is still editable. */
export async function getLeagueSettings(repo: Repo, userId: string, leagueId: string) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const season = await repo.getLatestSeason(leagueId);
  const picks = season ? await repo.listPicks(season.id) : [];
  const mws = season ? await repo.listMatchweeks(season.id) : [];
  const teams = await repo.listTeams(leagueId);
  return {
    name: league.name, isCommissioner: league.ownerId === userId, maxTeams: league.maxTeams, teamCount: teams.length,
    commissioner: teams.find((t) => t.userId === league.ownerId)?.name ?? null,
    rules: resolveRules(league), scoring: resolveConfig(league.scoringConfig),
    weights: resolveWeights(resolveConfig(league.scoringConfig).emphasis, league.scoringConfig.weights), customWeights: !!league.scoringConfig.weights,
    draftStarted: picks.length > 0, scoringStarted: mws.some((m) => m.status !== 'open'),
    seasonStatus: season?.status ?? null,
  };
}

const num = (v: unknown, lo: number, hi: number, label: string): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new HttpError(422, `${label} must be between ${lo} and ${hi}`);
  return n;
};

const tableOf = (v: unknown, label: string): [number, number, number, number, number] => {
  if (!Array.isArray(v) || v.length !== 5) throw new HttpError(422, `${label} needs five values (90+, 75+, 60+, 40+, under 40)`);
  return v.map((x, i) => num(x, -100, 100, `${label} row ${i + 1}`)) as [number, number, number, number, number];
};
/** Validates a league's custom points. Every field is required so a saved league never depends on defaults that might change. */
export function parseWeights(raw: unknown): ScoringWeights {
  const w = (raw ?? {}) as Record<string, unknown>;
  if (w.boMethod !== 'curve' && w.boMethod !== 'linear') throw new HttpError(422, 'box office method must be curve or linear');
  const t = (w.tiers ?? {}) as Record<string, unknown>;
  const tier = (k: string) => num(t[k], -200, 200, `${k} tier points`);
  const a = (w.awards ?? {}) as Record<string, unknown>; // older saves and clients may omit awards: use the standard bonuses
  const award = (k: 'crown' | 'eye' | 'sleeper' | 'pickup') => (a[k] === undefined ? { crown: 20, eye: 20, sleeper: 15, pickup: 15 }[k] : num(a[k], 0, 100, `${k} award bonus`));
  return {
    boMethod: w.boMethod, boPoints: num(w.boPoints, 0, 100, 'box office points'), boCap: num(w.boCap, 0, 1000, 'box office cap'), weekendWin: num(w.weekendWin, 0, 100, 'weekend #1 bonus'),
    tiers: { bust: tier('bust'), miss: tier('miss'), on_target: tier('on_target'), beat: tier('beat'), smash: tier('smash'), breakout: tier('breakout') },
    critics: tableOf(w.critics, 'critics'), audience: tableOf(w.audience, 'audience'),
    awards: { crown: award('crown'), eye: award('eye'), sleeper: award('sleeper'), pickup: award('pickup') },
  };
}

/** Commissioner-only. Squad shape and draft order rules lock when the first pick is made; scoring locks when a matchweek is scored. */
export async function updateLeagueSettings(repo: Repo, userId: string, leagueId: string, body: unknown) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  if (league.ownerId !== userId) throw new HttpError(403, 'only the Head of Production can change league settings');
  const cur = await getLeagueSettings(repo, userId, leagueId);
  const b = (body ?? {}) as { rules?: Record<string, unknown>; scoring?: Record<string, unknown>; maxTeams?: unknown };
  if (b.maxTeams !== undefined && Number(b.maxTeams) !== league.maxTeams) {
    const n = Number(b.maxTeams);
    if (!Number.isInteger(n) || n < MIN_TEAMS || n > MAX_TEAMS) throw new HttpError(422, `league size must be a whole number from ${MIN_TEAMS} to ${MAX_TEAMS}`);
    if (cur.draftStarted) throw new HttpError(409, 'the draft has started: league size can only change before the first pick');
    if (n < cur.teamCount) throw new HttpError(422, `${cur.teamCount} studios have already joined, so the league cannot be smaller than that`);
    const season = await repo.getLatestSeason(leagueId);
    if (season) {
      const pool = await repo.listSeasonMovies(season.id);
      const roster = draftSize(resolveRules(league));
      if (pool.length < n * roster) throw new HttpError(422, `${n} studios with ${roster} films each needs ${n * roster} films, but the pool has ${pool.length}`);
    }
    await repo.setLeagueMaxTeams(leagueId, n);
  }
  const config: Record<string, unknown> = { ...league.scoringConfig };

  if (b.rules) {
    const r = b.rules;
    const rules = { ...cur.rules };
    if (r.pickSeconds !== undefined) rules.pickSeconds = Math.round(num(r.pickSeconds, 5, 300, 'pick timer'));
    if (r.lateDropsPerSeason !== undefined) rules.lateDropsPerSeason = Math.round(num(r.lateDropsPerSeason, 0, 6, 'late drops per season'));
    if (r.razzie !== undefined) rules.razzie = !!r.razzie;
    if (r.pickup !== undefined) {
      const p = r.pickup as Record<string, unknown>;
      const cur2 = rules.pickup;
      const next = { ...cur2, bonus: { ...cur2.bonus } };
      const shape = p.draftRounds !== undefined || p.seasonWeekends !== undefined;
      if (shape && cur.draftStarted) throw new HttpError(409, 'the draft has started: draft rounds and season length can only change before the first pick');
      if (p.draftRounds !== undefined) next.draftRounds = Math.round(num(p.draftRounds, 3, 5, 'draft rounds'));
      if (p.seasonWeekends !== undefined) next.seasonWeekends = Math.round(num(p.seasonWeekends, 8, 52, 'season length'));
      if (p.tentpoleMultiplier !== undefined) next.tentpoleMultiplier = Math.round(num(p.tentpoleMultiplier, 1, 3, 'tentpole multiplier') * 2) / 2;
      if (p.budget !== undefined) next.budget = Math.round(num(p.budget, 50, 500, 'pickup budget'));
      if (p.windowWeekends !== undefined) next.windowWeekends = Math.round(num(p.windowWeekends, 1, 3, 'pickup window'));
      if (p.cutsPerSeason !== undefined) next.cutsPerSeason = Math.round(num(p.cutsPerSeason, 0, 5, 'cuts per season'));
      const b2 = (p.bonus ?? {}) as Record<string, unknown>;
      for (const [k, lo, hi] of [['numberOne', 0, 20], ['sleeper', 0, 20], ['sleeperMaxBid', 0, 50], ['streak', 0, 10], ['streakAfter', 2, 10], ['openingNight', 0, 10], ['fullSlate', 0, 50]] as const) {
        if (b2[k] !== undefined) next.bonus[k] = Math.round(num(b2[k], lo, hi, `${k} bonus`));
      }
      if (b2.rankScale !== undefined) next.bonus.rankScale = Math.round(num(b2.rankScale, 0, 2, 'ranking bonus') * 2) / 2;
      rules.pickup = next;
      if (p.draftRounds !== undefined && rules.format === 'pickup') {
        const season = await repo.getLatestSeason(leagueId);
        if (season && season.status === 'drafting') {
          const teams = await repo.listTeams(leagueId);
          const pool = await repo.listSeasonMovies(season.id);
          if (pool.length < teams.length * next.draftRounds) throw new HttpError(422, 'the movie pool is too small for that many draft rounds');
          await repo.setSeasonRounds(season.id, next.draftRounds);
        }
      }
    }
    if (r.biggestLoser !== undefined) rules.biggestLoser = !!r.biggestLoser;
    const structural = r.snake !== undefined || r.strictGenres !== undefined || r.squad !== undefined;
    if (structural && cur.draftStarted) throw new HttpError(409, 'the draft has started: snake order, genre rule and squad can only change before the first pick');
    if (r.snake !== undefined) rules.snake = !!r.snake;
    if (r.strictGenres !== undefined) rules.strictGenres = !!r.strictGenres;
    if (r.squad !== undefined) {
      const sq = r.squad as { groups?: unknown; bench?: unknown };
      if (!Array.isArray(sq.groups) || sq.groups.length < 3 || sq.groups.length > 8) throw new HttpError(422, 'a squad needs 3 to 8 active slots');
      if (!sq.groups.every((g) => GROUPS.has(g as string | null))) throw new HttpError(422, 'unknown genre for a slot');
      const bench = Math.round(num(sq.bench, 0, 4, 'bench size'));
      rules.squad = buildSquad(sq.groups as Array<Category | null>, bench);
      const teams = await repo.listTeams(leagueId);
      const season = await repo.getLatestSeason(leagueId);
      if (season && season.status === 'drafting') {
        const pool = await repo.listSeasonMovies(season.id);
        if (pool.length < teams.length * rosterSize(rules.squad)) throw new HttpError(422, 'the movie pool is too small for that squad size');
        await repo.setSeasonRounds(season.id, rosterSize(rules.squad));
      }
    }
    config.rules = rules;
  }

  if (b.scoring) {
    if (cur.scoringStarted) throw new HttpError(409, 'scoring has started: scoring rules are locked for this season');
    const s = b.scoring;
    const next: Record<string, unknown> = { ...(config as object) };
    if (s.boDivisor !== undefined) next.boDivisor = num(s.boDivisor, 1_000_000, 200_000_000, 'box office divisor');
    if (s.boCap !== undefined) next.boCap = num(s.boCap, 5, 500, 'box office cap');
    if (s.windowWeekends !== undefined) next.windowWeekends = Math.round(num(s.windowWeekends, 1, 8, 'scoring window'));
    if (s.drawMargin !== undefined) next.drawMargin = num(s.drawMargin, 0, 10, 'draw margin');
    if (s.surpriseFactor !== undefined) next.surpriseFactor = num(s.surpriseFactor, 0, 100, 'surprise factor');
    if (s.surpriseMax !== undefined) next.surpriseMax = num(s.surpriseMax, 0, 50, 'surprise cap');
    if (s.emphasis !== undefined) {
      if (!['balanced', 'box_heavy', 'critics_choice'].includes(s.emphasis as string)) throw new HttpError(422, 'unknown emphasis');
      next.emphasis = s.emphasis;
    }
    Object.assign(config, next);
    if (s.weights === null) delete config.weights; // back to the scoring mode's points
    else if (s.weights !== undefined) config.weights = parseWeights(s.weights);
  }
  await repo.updateLeagueConfig(leagueId, config);
  return getLeagueSettings(repo, userId, leagueId);
}

/** Matchup screen for a pickup league: each side's films in their window (tentpoles multiplied) and the weekend's bonuses. */
async function pickupMatchup(repo: Repo, a: {
  season: import('../lib/types').Season; mw: import('../lib/types').Matchweek; week: number; teams: Map<string, string>; fixtures: Fixture[];
  snaps: import('../lib/types').LineupSnapshotRow[]; scores: import('../lib/types').MovieWeekScore[]; config: ReturnType<typeof resolveConfig>; rules: ReturnType<typeof resolveRules>; preview: boolean;
}) {
  const [roster, picks, transactions, pool, mws] = await Promise.all([repo.listRosterSlots(a.season.id), repo.listPicks(a.season.id), repo.listTransactions(a.season.id), repo.listSeasonMovies(a.season.id), repo.listMatchweeks(a.season.id)]);
  const movies = new Map((await repo.getMovies(pool.map((p) => p.movieId))).map((m) => [m.id, m]));
  const boxOffice = await repo.listBoxOffice(pool.map((p) => p.movieId));
  const points = new Map(a.scores.map((x) => [x.movieId, applyEmphasis(x, a.config.emphasis, a.config)]));
  const inSnap = new Set(a.snaps.map((x) => `${x.teamId}|${x.movieId}`));
  const ctx = {
    rules: a.rules.pickup, mw: a.mw, lastIdx: mws.length - 1, tentpoles: new Set(picks.map((p) => p.movieId)), transactions, movies,
    categoryOf: (id: string) => pool.find((p) => p.movieId === id)?.category ?? movies.get(id)?.category ?? 'Other',
    projOf: (id: string) => pool.find((p) => p.movieId === id)?.projOpeningWw ?? null,
    boxOffice,
  };
  const side = (teamId: string | null) => {
    if (teamId === null) return null;
    const live = (id: string) => (a.preview ? !!movies.get(id) && isLiveMovie(movies.get(id)!, a.mw.weekendStart, a.config.windowWeekends) : inSnap.has(`${teamId}|${id}`));
    const w = scorePickupTeamWeek(teamId, roster, points, live, ctx);
    return {
      teamId, teamName: a.teams.get(teamId), bonuses: w.bonuses, total: w.total,
      lineup: w.films.map((f) => ({
        slot: f.slot, benchOrder: null, movieId: f.movieId, originalMovieId: f.movieId, subbedIn: false, multiplier: f.multiplier, tentpole: f.multiplier !== 1 || ctx.tentpoles.has(f.movieId),
        raw: a.scores.find((x) => x.movieId === f.movieId) ?? null, points: points.get(f.movieId) ?? null,
        grossWw: boxOffice.find((b) => b.movieId === f.movieId && b.weekendStart === a.mw.weekendStart)?.wwWeekend ?? null,
      })),
    };
  };
  return {
    week: a.week, weekendStart: a.mw.weekendStart, status: a.mw.status, emphasis: a.config.emphasis, preview: a.preview, format: 'pickup' as const,
    fixtures: [],
    ranking: (() => {
      // Every studio against the whole league: weekend score, its place and the ranking bonus it earns.
      const sides = [...a.teams.keys()].map((id) => side(id)!);
      const scored = !a.preview;
      const bonus = scored ? rankBonuses(new Map(sides.map((x) => [x.teamId, x.total])), sides.length, a.rules.pickup.bonus.rankScale) : new Map<string, { place: number; bonus: number }>();
      return sides
        .map((x) => ({ ...x, place: bonus.get(x.teamId)?.place ?? null, rankBonus: bonus.get(x.teamId)?.bonus ?? null }))
        .sort((p, q) => (scored ? q.total - p.total : (p.teamName ?? '').localeCompare(q.teamName ?? '')));
    })(),
  };
}
