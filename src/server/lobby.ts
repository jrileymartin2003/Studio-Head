import { normalizeUsername, usernameError } from '../lib/profile';
// Accounts, the league lobby and the commissioner's "start the draft" step. Routes stay thin; the rules live here so tests cover them.
import { fmtDate, seasonEndDate, seasonOpeningWeekend } from '../lib/calendar';
import { buildSeasonPlan, cyclesFor } from '../lib/scheduler';
import { draftSize, resolveRules } from '../lib/types';
import { HttpError } from './errors';
import { startSeason } from './jobs/startSeason';
import { ConflictError, type Repo } from './repo';

/** Studio and manager names: control characters out, runs of spaces collapsed, trimmed, cut to `max`. */
export function cleanName(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}
export const STUDIO_NAME_MIN = 2, STUDIO_NAME_MAX = 40;
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Throws 422 for a bad studio name and 409 when another studio in the league already has it. `exceptTeamId` lets a studio keep or re-case its own name. */
export async function checkStudioName(repo: Repo, leagueId: string, raw: unknown, exceptTeamId?: string): Promise<string> {
  const name = cleanName(raw, STUDIO_NAME_MAX);
  if (name.length < STUDIO_NAME_MIN) throw new HttpError(422, `studio name must be ${STUDIO_NAME_MIN}-${STUDIO_NAME_MAX} characters`);
  const teams = await repo.listTeams(leagueId);
  if (teams.some((t) => t.id !== exceptTeamId && sameName(t.name, name))) throw new HttpError(409, 'another studio in this league already has that name');
  return name;
}

export async function getMe(repo: Repo, userId: string) {
  return { userId, displayName: await repo.ensureProfile(userId, 'Studio Head') };
}

/** Share the @handle from your browser profile with your leagues (it appears on award statuettes). null clears it. */
export async function setMyUsername(repo: Repo, userId: string, body: unknown) {
  const raw = (body as { username?: unknown } | null)?.username;
  if (raw === null) { await repo.setUsername(userId, null); return { userId, username: null }; }
  if (typeof raw !== 'string' || usernameError(raw)) throw new HttpError(422, usernameError(String(raw ?? '')) ?? 'that username is not valid');
  const username = normalizeUsername(raw);
  await repo.ensureProfile(userId, username);
  await repo.setUsername(userId, username);
  return { userId, username };
}

export async function updateMe(repo: Repo, userId: string, body: unknown) {
  const displayName = cleanName((body as { displayName?: unknown } | null)?.displayName, 40);
  if (!displayName) throw new HttpError(422, 'your name needs at least 1 character');
  await repo.ensureProfile(userId, displayName);
  await repo.setDisplayName(userId, displayName);
  return { userId, displayName };
}

/** The leagues you have a studio in, for the lobby. */
export async function listMyLeagues(repo: Repo, userId: string) {
  const leagues = await repo.listLeaguesForUser(userId);
  return Promise.all(leagues.map(async (l) => {
    const [teams, season] = await Promise.all([repo.listTeams(l.id), repo.getLatestSeason(l.id)]);
    return {
      id: l.id, name: l.name, maxTeams: l.maxTeams, teamCount: teams.length, isCommissioner: l.ownerId === userId,
      studioName: teams.find((t) => t.userId === userId)?.name ?? null, seasonStatus: season?.status ?? null,
    };
  }));
}

/** What an invite link shows before you sign in or join. Public: names and counts only. */
export async function leaguePreview(repo: Repo, leagueId: string) {
  const league = await repo.getLeague(leagueId).catch(() => null); // a malformed id is just "not found"
  if (!league) throw new HttpError(404, 'that league was not found. Ask the Head of Production for a fresh invite link');
  const [teams, active] = await Promise.all([repo.listTeams(leagueId), repo.getActiveSeason(leagueId)]);
  const reason = active ? 'the season has already started' : teams.length >= league.maxTeams ? 'the league is full' : null;
  return {
    id: league.id, name: league.name, maxTeams: league.maxTeams, teamCount: teams.length,
    commissioner: teams.find((t) => t.userId === league.ownerId)?.name ?? null,
    studios: teams.map((t) => t.name), open: !reason, reason,
  };
}

/** Rename your own studio, any time. Names stay unique within a league. */
export async function renameTeam(repo: Repo, userId: string, teamId: string, body: unknown) {
  const team = await repo.getTeam(teamId);
  if (!team) throw new HttpError(404, 'team not found');
  if (team.userId !== userId) throw new HttpError(403, 'not your studio');
  const name = await checkStudioName(repo, team.leagueId, (body as { name?: unknown } | null)?.name, team.id);
  try {
    await repo.renameTeam(team.id, name);
  } catch (e) {
    if (e instanceof ConflictError) throw new HttpError(409, 'another studio in this league already has that name');
    throw e;
  }
  return { ...team, name };
}

/**
 * Commissioner only. Opens the draft: builds the season calendar and freezes the film pool from the upcoming releases the
 * daily TMDB sync has imported. Projections can still be imported on the Results desk until the first pick is made.
 */
export async function startLeagueSeason(repo: Repo, userId: string, leagueId: string, now: Date = new Date()) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  if (league.ownerId !== userId) throw new HttpError(403, 'only the Head of Production can start the draft');
  if (await repo.getLatestSeason(leagueId)) throw new HttpError(409, 'this league has already started its season');
  const teams = await repo.listTeams(leagueId);
  if (teams.length < 2) throw new HttpError(422, 'invite at least one more studio before starting the draft');

  const today = fmtDate(now);
  const startWeekend = seasonOpeningWeekend(today);
  const rules = resolveRules(league);
  const weeks = buildSeasonPlan({ teamIds: teams.map((t) => t.id), startWeekend, cycles: cyclesFor(teams.length), seed: 1, weeks: rules.format === 'pickup' ? rules.pickup.seasonWeekends : undefined }).matchweeks.length;
  const lastDay = seasonEndDate(startWeekend, weeks);
  const upcoming = (await repo.listTrackedMovies(today)).filter((m) => m.releaseStatus === 'scheduled' && !!m.releaseDate && m.releaseDate >= startWeekend && m.releaseDate <= lastDay);
  if (upcoming.length === 0) throw new HttpError(409, 'no upcoming films have been imported yet. The daily TMDB sync fills the pool, so run it once and try again');
  const need = teams.length * draftSize(rules);
  if (upcoming.length < need) throw new HttpError(422, `${teams.length} studios with ${need / teams.length} films each need ${need} films, but only ${upcoming.length} release inside the season`);

  const season = await startSeason(repo, {
    leagueId, startDate: startWeekend, pool: upcoming.map((m) => ({ movieId: m.id, category: m.category, projOpeningWw: null })),
  });
  return { season, pool: upcoming.length };
}
