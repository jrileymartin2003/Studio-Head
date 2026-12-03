// Roster moves after the draft. Three rules that work as one package:
//  1. Swap: trade one of your unreleased films for a free unreleased film, until the Monday of the film's release week.
//  2. Late drop: after a film's Friday release and until Sunday ends, drop it for a free unreleased film. It goes on the claim list.
//  3. Claim: until Monday, give up one of your unreleased films to claim a listed film. Claims resolve in reverse standings order.
// Rosters stay a fixed size. Limits (swaps per week, pickups per season, late drops per season) keep the calendar from deciding the title.
import { addDays, openingWeekendStart, weekendEndsAt } from '../lib/calendar';
import { slotAccepts } from '../lib/lineup';
import { resolveRules, type Category, type LeagueRules, type Movie, type RosterSlot, type Season, type Team, type Transaction } from '../lib/types';
import { HttpError } from './errors';
import { MOVE_LIMITS } from '../lib/season';
import type { Repo } from './repo';
import { getRaceView } from './seasonBoard';

export { MOVE_LIMITS };

const iso = (d: Date) => d.toISOString();
/** Friday that opens the film's run. */
const opens = (m: Movie) => (m.releaseDate ? openingWeekendStart(m.releaseDate) : null);
/** Monday 00:00 UTC of release week: the last moment to swap a film away or in. */
export const swapDeadline = (m: Movie) => { const s = opens(m); return s ? `${addDays(s, -4)}T00:00:00.000Z` : null; };
export const isReleased = (m: Movie, now: Date) => { const s = opens(m); return !!s && now.getTime() >= Date.parse(`${s}T00:00:00.000Z`); };
export const canSwapAt = (m: Movie, now: Date) => { const d = swapDeadline(m); return !!d && now.getTime() < Date.parse(d) && m.releaseStatus !== 'cancelled'; };
/** Late drops run from Friday release until the weekend ends Monday 00:00 UTC. */
export const lateDropOpen = (m: Movie, now: Date) => { const s = opens(m); return !!s && isReleased(m, now) && now.getTime() < Date.parse(weekendEndsAt(s)); };
/** Claims close one day after the weekend ends, but resolve at the Monday scoring run. */
export const claimDeadline = (m: Movie) => { const s = opens(m); return s ? `${addDays(s, 4)}T00:00:00.000Z` : null; };

export interface MoveFilm { movieId: string; title: string; posterPath: string | null; category: Category; releaseDate: string | null }
export interface MovesView {
  now: string;
  rules: { lateDropsPerSeason: number; swapsPerWeek: number; pickupsPerSeason: number };
  used: { swapsThisWeek: number; pickups: number; lateDrops: number };
  mine: Array<MoveFilm & { slot: string; canSwap: boolean; canLateDrop: boolean; swapDeadline: string | null }>;
  free: Array<MoveFilm & { canSwap: boolean }>;
  listed: Array<MoveFilm & { claimDeadline: string | null; myClaim: boolean; dropper: string }>;
  history: Array<{ id: string; kind: string; status: string; team: string; out: string; in: string | null; at: string }>;
}

interface Ctx { season: Season; team: Team; rules: LeagueRules; slots: RosterSlot[]; movies: Map<string, Movie>; tx: Transaction[]; pool: Map<string, Category> }

async function load(repo: Repo, userId: string, leagueId: string): Promise<Ctx> {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const team = (await repo.listTeams(leagueId)).find((t) => t.userId === userId);
  if (!team) throw new HttpError(403, 'you are not in this league');
  const season = await repo.getActiveSeason(leagueId);
  if (!season || season.status !== 'active') throw new HttpError(409, 'roster moves open once the draft is complete');
  const pool = await repo.listSeasonMovies(season.id);
  const slots = await repo.listRosterSlots(season.id);
  const tx = await repo.listTransactions(season.id);
  const ids = [...new Set([...pool.map((p) => p.movieId), ...slots.map((s) => s.movieId)])];
  return { season, team, rules: resolveRules(league), slots, movies: new Map((await repo.getMovies(ids)).map((m) => [m.id, m])), tx, pool: new Map(pool.map((p) => [p.movieId, p.category])) };
}

/** Monday key for the "swaps per week" limit. */
const weekKey = (d: Date) => addDays(iso(d).slice(0, 10), -((d.getUTCDay() + 6) % 7));

const listedIds = (tx: Transaction[]) => new Set(tx.filter((t) => t.kind === 'late_drop' && t.status === 'listed').map((t) => t.movieOutId));
function freePool(c: Ctx): Set<string> {
  const owned = new Set(c.slots.map((s) => s.movieId));
  const listed = listedIds(c.tx);
  return new Set([...c.pool.keys()].filter((id) => !owned.has(id) && !listed.has(id)));
}
const film = (c: Ctx, id: string): MoveFilm => {
  const m = c.movies.get(id);
  return { movieId: id, title: m?.title ?? 'Unknown film', posterPath: m?.posterPath ?? null, category: c.pool.get(id) ?? m?.category ?? 'Other', releaseDate: m?.releaseDate ?? null };
};
const mineTx = (c: Ctx) => c.tx.filter((t) => t.teamId === c.team.id);
function usage(c: Ctx, now: Date) {
  const mine = mineTx(c);
  const wk = weekKey(now);
  return {
    swapsThisWeek: mine.filter((t) => t.kind === 'swap' && weekKey(new Date(t.createdAt)) === wk).length,
    pickups: mine.filter((t) => t.kind === 'swap' || t.kind === 'late_drop' || (t.kind === 'claim' && (t.status === 'won' || t.status === 'pending'))).length,
    lateDrops: mine.filter((t) => t.kind === 'late_drop').length,
  };
}

export async function getMovesView(repo: Repo, userId: string, leagueId: string, now: Date): Promise<MovesView> {
  const c = await load(repo, userId, leagueId);
  const used = usage(c, now);
  const free = freePool(c);
  const mySlots = c.slots.filter((s) => s.teamId === c.team.id);
  const teamName = new Map((await repo.listTeams(leagueId)).map((t) => [t.id, t.name]));
  const dropperOf = (id: string) => teamName.get(c.tx.find((t) => t.kind === 'late_drop' && t.movieOutId === id && t.status === 'listed')?.teamId ?? '') ?? '';
  return {
    now: iso(now),
    rules: { lateDropsPerSeason: c.rules.lateDropsPerSeason, ...MOVE_LIMITS },
    used,
    mine: mySlots.map((s) => {
      const m = c.movies.get(s.movieId)!;
      return { ...film(c, s.movieId), slot: s.slot, canSwap: canSwapAt(m, now), canLateDrop: lateDropOpen(m, now), swapDeadline: swapDeadline(m) };
    }),
    free: [...free].map((id) => ({ ...film(c, id), canSwap: !!c.movies.get(id) && canSwapAt(c.movies.get(id)!, now) })).sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '')),
    listed: [...listedIds(c.tx)].map((id) => ({
      ...film(c, id), claimDeadline: c.movies.get(id) ? claimDeadline(c.movies.get(id)!) : null,
      myClaim: c.tx.some((t) => t.kind === 'claim' && t.status === 'pending' && t.teamId === c.team.id && t.movieInId === id), dropper: dropperOf(id),
    })),
    history: [...c.tx].reverse().slice(0, 30).map((t) => ({
      id: t.id, kind: t.kind, status: t.status, team: teamName.get(t.teamId) ?? '', out: film(c, t.movieOutId).title, in: t.movieInId ? film(c, t.movieInId).title : null, at: t.createdAt,
    })),
  };
}

function checkPickup(c: Ctx, used: ReturnType<typeof usage>) {
  if (used.pickups >= MOVE_LIMITS.pickupsPerSeason) throw new HttpError(409, `you have used all ${MOVE_LIMITS.pickupsPerSeason} pickups for the season`);
}
function replaceSlot(c: Ctx, outId: string, inId: string): RosterSlot[] {
  const mine = c.slots.filter((s) => s.teamId === c.team.id);
  return mine.map((s) => (s.movieId === outId ? { ...s, movieId: inId } : s));
}
function assertFits(c: Ctx, outId: string, inId: string) {
  const slot = c.slots.find((s) => s.teamId === c.team.id && s.movieId === outId);
  if (!slot) throw new HttpError(422, 'that film is not on your roster');
  if (slot.slot !== 'bench' && !slotAccepts(slot.slot, c.pool.get(inId) ?? 'Other', c.rules.squad)) {
    throw new HttpError(422, `${c.pool.get(inId) ?? 'That genre'} cannot fill your ${slot.slot} slot`);
  }
}

export async function swap(repo: Repo, userId: string, leagueId: string, body: { out?: string; in?: string }, now: Date) {
  const c = await load(repo, userId, leagueId);
  const outM = c.movies.get(String(body.out)), inM = c.movies.get(String(body.in));
  if (!outM || !inM) throw new HttpError(422, 'pick one of your films and one free film');
  if (!freePool(c).has(inM.id)) throw new HttpError(409, 'that film is not free');
  if (!canSwapAt(outM, now)) throw new HttpError(409, `${outM.title} can no longer be swapped away: swaps close the Monday of its release week`);
  if (!canSwapAt(inM, now)) throw new HttpError(409, `${inM.title} is too close to release to pick up by swap`);
  const used = usage(c, now);
  if (used.swapsThisWeek >= MOVE_LIMITS.swapsPerWeek) throw new HttpError(409, `you have used both swaps for this week`);
  checkPickup(c, used);
  assertFits(c, outM.id, inM.id);
  await repo.replaceRosterSlots(c.team.id, c.season.id, replaceSlot(c, outM.id, inM.id));
  return repo.insertTransaction({ seasonId: c.season.id, teamId: c.team.id, kind: 'swap', movieOutId: outM.id, movieInId: inM.id, status: 'done', createdAt: iso(now) });
}

export async function lateDrop(repo: Repo, userId: string, leagueId: string, body: { out?: string; in?: string }, now: Date) {
  const c = await load(repo, userId, leagueId);
  const outM = c.movies.get(String(body.out)), inM = c.movies.get(String(body.in));
  if (!outM || !inM) throw new HttpError(422, 'pick the film to drop and a free unreleased film to take');
  if (!lateDropOpen(outM, now)) throw new HttpError(409, `${outM.title} cannot be late-dropped now: the window runs from its Friday release until Sunday ends`);
  if (!freePool(c).has(inM.id)) throw new HttpError(409, 'that film is not free');
  if (!canSwapAt(inM, now)) throw new HttpError(409, `${inM.title} is too close to release to pick up`);
  const used = usage(c, now);
  if (used.lateDrops >= c.rules.lateDropsPerSeason) throw new HttpError(409, c.rules.lateDropsPerSeason === 0 ? 'late drops are turned off in this league' : `you have used all ${c.rules.lateDropsPerSeason} late drops for the season`);
  checkPickup(c, used);
  assertFits(c, outM.id, inM.id);
  await repo.replaceRosterSlots(c.team.id, c.season.id, replaceSlot(c, outM.id, inM.id));
  return repo.insertTransaction({ seasonId: c.season.id, teamId: c.team.id, kind: 'late_drop', movieOutId: outM.id, movieInId: inM.id, status: 'listed', createdAt: iso(now) });
}

export async function claim(repo: Repo, userId: string, leagueId: string, body: { film?: string; give?: string }, now: Date) {
  const c = await load(repo, userId, leagueId);
  const target = c.movies.get(String(body.film)), give = c.movies.get(String(body.give));
  if (!target || !give) throw new HttpError(422, 'pick a listed film to claim and one of your unreleased films to give up');
  if (!listedIds(c.tx).has(target.id)) throw new HttpError(409, 'that film is not on the claim list');
  const deadline = claimDeadline(target);
  if (deadline && now.getTime() >= Date.parse(deadline)) throw new HttpError(409, 'claims for that film have closed');
  if (c.tx.some((t) => t.kind === 'late_drop' && t.movieOutId === target.id && t.teamId === c.team.id)) throw new HttpError(409, 'you cannot claim back a film you dropped');
  if (!canSwapAt(give, now)) throw new HttpError(409, `${give.title} has already opened or is about to, so it cannot be given up`);
  const used = usage(c, now);
  checkPickup(c, used);
  if (c.tx.some((t) => t.kind === 'claim' && t.status === 'pending' && t.teamId === c.team.id && t.movieInId === target.id)) throw new HttpError(409, 'you already have a claim on that film');
  if (c.tx.some((t) => t.kind === 'claim' && t.status === 'pending' && t.teamId === c.team.id && t.movieOutId === give.id)) throw new HttpError(409, `${give.title} is already offered in another claim`);
  assertFits(c, give.id, target.id);
  return repo.insertTransaction({ seasonId: c.season.id, teamId: c.team.id, kind: 'claim', movieOutId: give.id, movieInId: target.id, status: 'pending', createdAt: iso(now) });
}

/**
 * Resolve every listing whose release weekend has ended. The claimant with the fewest points wins (reverse standings;
 * ties go to the earlier claim). The winner's given-up film returns to the free pool; unclaimed films simply expire into it.
 */
export async function processClaims(repo: Repo, leagueId: string, now: Date): Promise<{ resolved: number }> {
  const season = await repo.getActiveSeason(leagueId);
  if (!season || season.status !== 'active') return { resolved: 0 };
  const tx = await repo.listTransactions(season.id);
  const listings = tx.filter((t) => t.kind === 'late_drop' && t.status === 'listed');
  if (!listings.length) return { resolved: 0 };
  const movies = new Map((await repo.getMovies(listings.map((l) => l.movieOutId))).map((m) => [m.id, m]));
  const totals = new Map((await getRaceView(repo, leagueId)).teams.map((t) => [t.teamId, t.total]));
  const league = await repo.getLeague(leagueId);
  const squad = resolveRules(league).squad;
  const pool = new Map((await repo.listSeasonMovies(season.id)).map((p) => [p.movieId, p.category]));
  let resolved = 0;
  for (const l of listings) {
    const m = movies.get(l.movieOutId);
    const s = m ? opens(m) : null;
    if (!s || now.getTime() < Date.parse(weekendEndsAt(s))) continue;
    const claims = tx.filter((t) => t.kind === 'claim' && t.status === 'pending' && t.movieInId === l.movieOutId)
      .sort((a, b) => (totals.get(a.teamId) ?? 0) - (totals.get(b.teamId) ?? 0) || a.createdAt.localeCompare(b.createdAt));
    let winner: Transaction | null = null;
    for (const cl of claims) {
      const slots = await repo.listRosterSlots(season.id, cl.teamId);
      const slot = slots.find((x) => x.movieId === cl.movieOutId);
      if (slot && (slot.slot === 'bench' || slotAccepts(slot.slot, pool.get(l.movieOutId) ?? 'Other', squad))) {
        await repo.replaceRosterSlots(cl.teamId, season.id, slots.map((x) => (x.movieId === cl.movieOutId ? { ...x, movieId: l.movieOutId } : x)));
        winner = cl;
        break;
      }
    }
    for (const cl of claims) await repo.updateTransaction(cl.id, { status: cl === winner ? 'won' : 'lost' });
    await repo.updateTransaction(l.id, { status: winner ? 'claimed' : 'expired' });
    resolved++;
  }
  return { resolved };
}
