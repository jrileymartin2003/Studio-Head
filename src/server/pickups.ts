// The weekly pickup in a pickup league: blind bids that lock on Thursday, free adds until Friday evening, and cuts before a film opens.
// Bids and cuts are roster transactions (kind 'pickup' and 'cut'). Bids resolve lazily: the first read or job after a week's lock
// settles it, so no extra scheduled job is needed. Every step is safe to repeat.
import { lineupLockAt, openingWeekendStart, weekendStartOf } from '../lib/calendar';
import { applyEmphasis, resolveConfig } from '../lib/scoring';
import { budgetLeft, inWindow, resolveBids, streakAt, type Bid } from '../lib/pickups';
import { resolveRules, type Matchweek, type Movie, type RosterSlot, type Season, type Transaction } from '../lib/types';
import { HttpError } from './errors';
import type { Repo } from './repo';

const MAX_BIDS = 3;
/** Free adds stay open until Friday 6:00 PM Eastern (23:00 UTC, an hour earlier in summer) of the week's weekend. */
const freeAddClosesAt = (mw: Matchweek) => `${mw.weekendStart}T23:00:00.000Z`;
const isPickupLeague = (rules: ReturnType<typeof resolveRules>) => rules.format === 'pickup';

async function load(repo: Repo, leagueId: string) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const rules = resolveRules(league);
  const season = await repo.getLatestSeason(leagueId);
  return { league, rules, season };
}

/** The matchweek studios are bidding for right now: the first one not yet scored whose Thursday lock is still ahead. */
export function biddingWeek(mws: readonly Matchweek[], now: Date): Matchweek | null {
  return mws.find((m) => m.status === 'open' && now.getTime() < Date.parse(m.lineupLocksAt)) ?? null;
}

/** The week whose lock has passed but whose free adds are still open, if any. */
function freeAddWeek(mws: readonly Matchweek[], now: Date): Matchweek | null {
  return mws.find((m) => now.getTime() >= Date.parse(m.lineupLocksAt) && now.getTime() < Date.parse(freeAddClosesAt(m))) ?? null;
}

const nextSlotKey = (slots: readonly RosterSlot[]) => `d${slots.reduce((n, s) => Math.max(n, /^d(\d+)$/.test(s.slot) ? Number(s.slot.slice(1)) : 0), 0) + 1}`;

async function addToRoster(repo: Repo, season: Season, teamId: string, movieId: string) {
  const slots = await repo.listRosterSlots(season.id, teamId);
  if (slots.some((s) => s.movieId === movieId)) return;
  await repo.replaceRosterSlots(teamId, season.id, [...slots, { teamId, seasonId: season.id, movieId, slot: nextSlotKey(slots), benchOrder: null }]);
}

/** Settle every week whose lock has passed and still has sealed bids. Returns how many bids were settled. */
export async function resolvePickups(repo: Repo, leagueId: string, now: Date): Promise<{ resolved: number }> {
  const { rules, season } = await load(repo, leagueId);
  if (!season || !isPickupLeague(rules) || season.status === 'drafting') return { resolved: 0 };
  const txs = await repo.listTransactions(season.id);
  const pending = txs.filter((t) => t.kind === 'pickup' && t.status === 'pending');
  if (!pending.length) return { resolved: 0 };
  const mws = await repo.listMatchweeks(season.id);
  const standings = await repo.getStandings(season.id);
  const tableRank = new Map((standings?.rows ?? []).map((r) => [r.teamId, r.rank]));
  let resolved = 0;
  for (const mw of mws) {
    if (now.getTime() < Date.parse(mw.lineupLocksAt)) continue;
    const week = pending.filter((t) => t.weekIdx === mw.idx);
    if (!week.length) continue;
    const owned = new Set((await repo.listRosterSlots(season.id)).map((r) => r.movieId));
    const allowance = new Map<string, number>();
    for (const t of week) allowance.set(t.teamId, 1 + txs.filter((c) => c.kind === 'cut' && c.rank === 1 && c.teamId === t.teamId && c.weekIdx === mw.idx).length);
    const bids: Bid[] = week.filter((t) => !owned.has(t.movieOutId)).map((t) => ({ id: t.id, teamId: t.teamId, movieId: t.movieOutId, rank: t.rank ?? 1, amount: Number(t.amount ?? 0), createdAt: t.createdAt }));
    const { wins } = resolveBids(bids, tableRank, allowance);
    const won = new Set(wins.map((w) => w.id));
    for (const t of week) {
      await repo.updateTransaction(t.id, { status: won.has(t.id) ? 'won' : 'lost' });
      if (won.has(t.id)) await addToRoster(repo, season, t.teamId, t.movieOutId);
      resolved++;
    }
  }
  return { resolved };
}

interface Money { left: number; wonBids: Array<{ movieId: string; amount: number; weekIdx: number | null }>; cuts: Transaction[] }
function moneyFor(teamId: string, txs: readonly Transaction[], movies: ReadonlyMap<string, Movie>, rules: ReturnType<typeof resolveRules>): Money {
  const mine = txs.filter((t) => t.teamId === teamId);
  const wonBids = mine.filter((t) => t.kind === 'pickup' && t.status === 'won').map((t) => ({ movieId: t.movieOutId, amount: Number(t.amount ?? 0), weekIdx: t.weekIdx ?? null }));
  const cuts = mine.filter((t) => t.kind === 'cut');
  const cutIds = new Set(cuts.map((c) => c.movieOutId));
  // A pickup that left the season (moved out or cancelled) and was not cut is refunded in full.
  const gone = wonBids.filter((b) => !cutIds.has(b.movieId) && ['out_of_season', 'cancelled'].includes(movies.get(b.movieId)?.releaseStatus ?? ''));
  const left = budgetLeft(rules.pickup, wonBids.map((b) => b.amount), [...cuts.map((c) => Number(c.amount ?? 0)), ...gone.map((g) => g.amount)]);
  return { left, wonBids, cuts };
}

/** Everything the Pickup screen needs. Settles any week whose lock has passed first. */
export async function getPickupView(repo: Repo, userId: string, leagueId: string, now: Date) {
  await resolvePickups(repo, leagueId, now);
  const { rules, season } = await load(repo, leagueId);
  if (!isPickupLeague(rules)) throw new HttpError(409, 'this league does not use weekly pickups');
  const teams = await repo.listTeams(leagueId);
  const me = teams.find((t) => t.userId === userId) ?? null;
  if (!season) throw new HttpError(404, 'no season');
  const [mws, pool, slots, txs, picks] = await Promise.all([repo.listMatchweeks(season.id), repo.listSeasonMovies(season.id), repo.listRosterSlots(season.id), repo.listTransactions(season.id), repo.listPicks(season.id)]);
  const movies = new Map((await repo.getMovies(pool.map((p) => p.movieId))).map((m) => [m.id, m]));
  const poolById = new Map(pool.map((p) => [p.movieId, p]));
  const owned = new Map(slots.map((s) => [s.movieId, s.teamId]));
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const film = (id: string) => {
    const m = movies.get(id);
    const p = poolById.get(id);
    return m ? { movieId: id, title: m.title, posterPath: m.posterPath, releaseDate: m.releaseDate, category: p?.category ?? m.category, projOpeningWw: p?.projOpeningWw ?? null, studio: m.studio, releaseStatus: m.releaseStatus } : null;
  };
  const week = season.status === 'active' ? biddingWeek(mws, now) : null;
  const wire = (mw: Matchweek | null) => mw
    ? pool.filter((p) => !owned.has(p.movieId) && inWindow(movies.get(p.movieId)?.releaseDate ?? null, mw.weekendStart, rules.pickup.windowWeekends) && !['cancelled', 'out_of_season'].includes(movies.get(p.movieId)?.releaseStatus ?? ''))
      .map((p) => film(p.movieId)!).filter(Boolean).sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '') || (b.projOpeningWw ?? 0) - (a.projOpeningWw ?? 0))
    : [];

  const money = me ? moneyFor(me.id, txs, movies, rules) : null;
  const myBids = me && week ? txs.filter((t) => t.teamId === me.id && t.kind === 'pickup' && t.status === 'pending' && t.weekIdx === week.idx).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).map((t) => ({ movieId: t.movieOutId, amount: Number(t.amount ?? 0), rank: t.rank ?? 1 })) : [];
  const wonWeeks = (teamId: string) => txs.filter((t) => t.teamId === teamId && t.kind === 'pickup' && t.status === 'won' && t.weekIdx !== null && t.weekIdx !== undefined).map((t) => t.weekIdx as number);
  const lastSettled = [...mws].reverse().find((m) => now.getTime() >= Date.parse(m.lineupLocksAt) && txs.some((t) => t.kind === 'pickup' && t.weekIdx === m.idx && t.status !== 'pending' && (t.rank ?? 0) > 0));
  const streakWeek = lastSettled?.idx ?? -1;

  const free = freeAddWeek(mws, now);
  const wonThisFree = me && free ? txs.some((t) => t.teamId === me.id && t.kind === 'pickup' && t.status === 'won' && t.weekIdx === free.idx) : true;
  const drafted = new Set(picks.map((p) => p.movieId));
  const cutsUsed = me ? txs.filter((t) => t.teamId === me.id && t.kind === 'cut').length : 0;

  const discography = me ? [
    ...slots.filter((s) => s.teamId === me.id).map((s) => {
      const f = film(s.movieId)!;
      const win = money!.wonBids.find((b) => b.movieId === s.movieId);
      const lock = f?.releaseDate ? lineupLockAt(openingWeekendStart(f.releaseDate)) : null;
      return { ...f, origin: drafted.has(s.movieId) ? 'drafted' as const : 'pickup' as const, bid: win?.amount ?? null, pickupWeek: win?.weekIdx ?? null, cut: false,
        canCut: !!lock && now.getTime() < Date.parse(lock) && cutsUsed < rules.pickup.cutsPerSeason && season.status === 'active' };
    }),
    ...money!.cuts.map((c) => ({ ...film(c.movieOutId)!, origin: c.rank === 1 ? 'drafted' as const : 'pickup' as const, bid: null, pickupWeek: null, cut: true, canCut: false })),
  ].filter((f) => f && f.movieId).sort((a, b) => (a.releaseDate ?? '9').localeCompare(b.releaseDate ?? '9')) : [];

  return {
    rules: rules.pickup,
    seasonStatus: season.status,
    week: week ? { idx: week.idx, number: week.idx + 1, weekendStart: week.weekendStart, locksAt: week.lineupLocksAt } : null,
    totalWeeks: mws.length,
    budget: money ? { total: rules.pickup.budget, left: money.left, spent: Math.round((rules.pickup.budget - money.left) * 100) / 100 } : null,
    wire: wire(week),
    myBids,
    streak: me ? streakAt(wonWeeks(me.id), streakWeek) : 0,
    freeAdd: me && free && !wonThisFree ? { weekNumber: free.idx + 1, closesAt: freeAddClosesAt(free), films: wire(free) } : null,
    cuts: { used: cutsUsed, allowed: rules.pickup.cutsPerSeason },
    discography,
    lastWeek: lastSettled ? {
      number: lastSettled.idx + 1,
      bids: txs.filter((t) => t.kind === 'pickup' && t.weekIdx === lastSettled.idx && (t.rank ?? 0) > 0 && t.status !== 'pending')
        .map((t) => ({ team: teamName.get(t.teamId) ?? '?', mine: t.teamId === me?.id, title: movies.get(t.movieOutId)?.title ?? '?', amount: Number(t.amount ?? 0), rank: t.rank ?? 1, won: t.status === 'won' }))
        .sort((a, b) => a.title.localeCompare(b.title) || b.amount - a.amount),
    } : null,
  };
}

const wholeMillions = (v: unknown) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || Math.round(n) !== n) throw new HttpError(422, 'bids are whole millions, $0 or more');
  return n;
};

/** Seal this week's bids: up to three films, best first. Replaces any bids already sealed for the week. */
export async function placeBids(repo: Repo, userId: string, leagueId: string, body: unknown, now: Date) {
  const { rules, season } = await load(repo, leagueId);
  if (!isPickupLeague(rules)) throw new HttpError(409, 'this league does not use weekly pickups');
  if (!season || season.status !== 'active') throw new HttpError(409, 'bidding opens once the draft is done');
  const team = (await repo.listTeams(leagueId)).find((t) => t.userId === userId);
  if (!team) throw new HttpError(403, 'you are not in this league');
  const raw = (body as { bids?: unknown })?.bids;
  if (!Array.isArray(raw)) throw new HttpError(422, 'bids must be a list');
  if (raw.length > MAX_BIDS) throw new HttpError(422, `bid on ${MAX_BIDS} films at most`);
  const bids = raw.map((b) => ({ movieId: String((b as { movieId?: unknown }).movieId ?? ''), amount: wholeMillions((b as { amount?: unknown }).amount) }));
  if (new Set(bids.map((b) => b.movieId)).size !== bids.length) throw new HttpError(422, 'each film can be on your sheet once');
  const mws = await repo.listMatchweeks(season.id);
  const week = biddingWeek(mws, now);
  if (!week) throw new HttpError(423, 'bidding is closed: the next week opens after the weekend');
  const view = await getPickupView(repo, userId, leagueId, now);
  const wire = new Set(view.wire.map((f) => f.movieId));
  for (const b of bids) if (!wire.has(b.movieId)) throw new HttpError(422, 'that film is not on the wire this week');
  const total = bids.reduce((a, b) => a + b.amount, 0);
  if (total > (view.budget?.left ?? 0)) throw new HttpError(422, `your bids add up to $${total}M but you have $${view.budget?.left ?? 0}M left`);
  const txs = await repo.listTransactions(season.id);
  for (const t of txs.filter((x) => x.teamId === team.id && x.kind === 'pickup' && x.status === 'pending' && x.weekIdx === week.idx)) await repo.updateTransaction(t.id, { status: 'expired' });
  for (const [i, b] of bids.entries()) {
    await repo.insertTransaction({ seasonId: season.id, teamId: team.id, kind: 'pickup', movieOutId: b.movieId, movieInId: b.movieId, status: 'pending', createdAt: now.toISOString(), amount: b.amount, weekIdx: week.idx, rank: i + 1 });
  }
  return getPickupView(repo, userId, leagueId, now);
}

/** After the lock and until Friday evening: a studio that won nothing that week may take one unclaimed film for free. */
export async function freeAdd(repo: Repo, userId: string, leagueId: string, body: unknown, now: Date) {
  const { season } = await load(repo, leagueId);
  const movieId = String((body as { movieId?: unknown })?.movieId ?? '');
  const view = await getPickupView(repo, userId, leagueId, now);
  if (!season || !view.freeAdd) throw new HttpError(423, 'no free add is open for you right now');
  if (!view.freeAdd.films.some((f) => f.movieId === movieId)) throw new HttpError(422, 'that film is not free to add');
  const team = (await repo.listTeams(leagueId)).find((t) => t.userId === userId)!;
  await repo.insertTransaction({ seasonId: season.id, teamId: team.id, kind: 'pickup', movieOutId: movieId, movieInId: movieId, status: 'won', createdAt: now.toISOString(), amount: 0, weekIdx: view.freeAdd.weekNumber - 1, rank: 0 });
  await addToRoster(repo, season, team.id, movieId);
  return getPickupView(repo, userId, leagueId, now);
}

/** The cutting room floor: drop a film before its opening weekend locks. Half a pickup's bid comes back; a tentpole buys a second pickup. */
export async function cutFilm(repo: Repo, userId: string, leagueId: string, body: unknown, now: Date) {
  const { season } = await load(repo, leagueId);
  const movieId = String((body as { movieId?: unknown })?.movieId ?? '');
  const view = await getPickupView(repo, userId, leagueId, now);
  const f = view.discography.find((x) => x.movieId === movieId && !x.cut);
  if (!season || !f) throw new HttpError(404, 'that film is not in your discography');
  if (!f.canCut) throw new HttpError(423, view.cuts.used >= view.cuts.allowed ? 'you have used every cut this season' : 'that film has already opened or its weekend has locked');
  const team = (await repo.listTeams(leagueId)).find((t) => t.userId === userId)!;
  const tentpole = f.origin === 'drafted';
  const refund = tentpole ? 0 : Math.round((f.bid ?? 0) * 50) / 100;
  await repo.insertTransaction({ seasonId: season.id, teamId: team.id, kind: 'cut', movieOutId: movieId, movieInId: null, status: 'done', createdAt: now.toISOString(), amount: refund, weekIdx: view.week?.idx ?? null, rank: tentpole ? 1 : 0 });
  const slots = await repo.listRosterSlots(season.id, team.id);
  await repo.replaceRosterSlots(team.id, season.id, slots.filter((s) => s.movieId !== movieId));
  return getPickupView(repo, userId, leagueId, now);
}

/** Demo bots: each seals a bid or two on the best films on the wire. */
export async function botBids(repo: Repo, leagueId: string, botUserIds: readonly string[], now: Date, rnd: () => number) {
  const teams = await repo.listTeams(leagueId);
  for (const uid of botUserIds) {
    if (!teams.some((t) => t.userId === uid)) continue;
    const view = await getPickupView(repo, uid, leagueId, now);
    if (!view.week || view.myBids.length || !view.wire.length || !view.budget) continue;
    const ranked = [...view.wire].sort((a, b) => (b.projOpeningWw ?? 0) * (0.6 + rnd()) - (a.projOpeningWw ?? 0) * (0.6 + rnd()));
    const n = rnd() < 0.5 ? 1 : 2;
    let left = view.budget.left;
    const bids = [];
    for (const f of ranked.slice(0, n)) {
      // Bigger films draw bigger bids; a bot keeps most of its budget for later in the season.
      const size = Math.min(1, Math.sqrt((f.projOpeningWw ?? 2e7) / 3e8));
      const want = Math.max(1, Math.round(view.budget.left * (0.04 + 0.16 * size) * (0.6 + 0.8 * rnd())));
      const amount = Math.min(left, want);
      left -= amount;
      bids.push({ movieId: f.movieId, amount });
    }
    if (bids.length) await placeBids(repo, uid, leagueId, { bids }, now);
  }
}

/**
 * Any studio's discography, for every member of the league to look at: each film, how it arrived (drafted tentpole or a
 * pickup and its winning bid), any cuts, and the points it has scored so far (tentpoles multiplied). Bids are public anyway.
 */
export async function getStudioDiscography(repo: Repo, userId: string, leagueId: string, teamId: string, now: Date) {
  await resolvePickups(repo, leagueId, now);
  const { league, rules, season } = await load(repo, leagueId);
  if (!isPickupLeague(rules)) throw new HttpError(409, 'this league does not use weekly pickups');
  if (!season) throw new HttpError(404, 'no season');
  const teams = await repo.listTeams(leagueId);
  if (!teams.some((t) => t.userId === userId)) throw new HttpError(403, 'you are not in this league');
  const team = teams.find((t) => t.id === teamId);
  if (!team) throw new HttpError(404, 'no such studio in this league');
  const [pool, slots, txs, picks] = await Promise.all([repo.listSeasonMovies(season.id), repo.listRosterSlots(season.id, team.id), repo.listTransactions(season.id), repo.listPicks(season.id)]);
  const movies = new Map((await repo.getMovies(pool.map((p) => p.movieId))).map((m) => [m.id, m]));
  const poolById = new Map(pool.map((p) => [p.movieId, p]));
  const drafted = new Set(picks.filter((p) => p.teamId === team.id).map((p) => p.movieId));
  const money = moneyFor(team.id, txs, movies, rules);
  const config = resolveConfig(league.scoringConfig);
  const scoreOf = async (id: string) => {
    const m = movies.get(id);
    if (!m?.releaseDate) return { points: 0, weeks: 0 };
    let points = 0, weeks = 0;
    for (let k = 1; k <= config.windowWeekends; k++) {
      const raw = (await repo.listMovieWeekScores(weekendStartOf(m.releaseDate, k))).find((x) => x.movieId === id);
      if (!raw) continue;
      points += applyEmphasis(raw, config.emphasis, config).total; weeks++;
    }
    return { points, weeks };
  };
  const film = (id: string) => {
    const m = movies.get(id);
    const p = poolById.get(id);
    return m ? { movieId: id, title: m.title, posterPath: m.posterPath, releaseDate: m.releaseDate, category: p?.category ?? m.category, projOpeningWw: p?.projOpeningWw ?? null, studio: m.studio, releaseStatus: m.releaseStatus } : null;
  };
  const films = [];
  for (const s of slots) {
    const f = film(s.movieId);
    if (!f) continue;
    const tentpole = drafted.has(s.movieId);
    const win = money.wonBids.find((b) => b.movieId === s.movieId);
    const sc = await scoreOf(s.movieId);
    const mult = tentpole ? rules.pickup.tentpoleMultiplier : 1;
    films.push({ ...f, origin: tentpole ? 'drafted' as const : 'pickup' as const, bid: win?.amount ?? null, pickupWeek: win?.weekIdx ?? null, cut: false, canCut: false,
      multiplier: mult, points: Math.round(sc.points * mult * 100) / 100, weeksScored: sc.weeks });
  }
  for (const c of money.cuts) {
    const f = film(c.movieOutId);
    if (f) films.push({ ...f, origin: c.rank === 1 ? 'drafted' as const : 'pickup' as const, bid: null, pickupWeek: null, cut: true, canCut: false, multiplier: 1, points: 0, weeksScored: 0 });
  }
  films.sort((a, b) => (a.releaseDate ?? '9').localeCompare(b.releaseDate ?? '9'));
  return {
    teamId: team.id, teamName: team.name, mine: team.userId === userId,
    budget: { total: rules.pickup.budget, left: money.left },
    cuts: { used: money.cuts.length, allowed: rules.pickup.cutsPerSeason },
    tentpoleMultiplier: rules.pickup.tentpoleMultiplier,
    films,
  };
}
