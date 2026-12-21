import assert from 'node:assert/strict';
import test from 'node:test';
import { filledGenreSlots, genreNeeds, teamForPick, totalPicks, validateRosterAfterPick } from '../src/lib/draft';
import { autoPick, makePick, updateLeagueSettings } from '../src/server/actions';
import { HttpError } from '../src/server/errors';
import { MemoryRepo } from '../src/server/memoryRepo';
import { startSeason } from '../src/server/jobs/startSeason';
import { buildSquad, CATEGORIES, DEFAULT_SQUAD, ROSTER_SIZE, type Category, type Movie, type Team } from '../src/lib/types';

test('snake order: round 1 forward, round 2 reversed, round 3 forward again', () => {
  const order = ['a', 'b', 'c', 'd'];
  const seq = Array.from({ length: 12 }, (_, i) => teamForPick(i + 1, order));
  assert.deepEqual(seq, ['a', 'b', 'c', 'd', 'd', 'c', 'b', 'a', 'a', 'b', 'c', 'd']);
  assert.equal(totalPicks(4, 8), 32);
});

test('linear order repeats the same order every round', () => {
  const order = ['a', 'b', 'c'];
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => teamForPick(i + 1, order, false)), ['a', 'b', 'c', 'a', 'b', 'c']);
});

test('roster rule: every genre slot must still be fillable', () => {
  const rounds = 8; // 5 genre slots + flex + 2 bench
  assert.deepEqual(validateRosterAfterPick([], 'Other', rounds), { ok: true });
  // five films with no genre match drafted, 3 picks left: a sixth non-matching film would leave 5 slots with 2 picks
  const five: Category[] = ['Other', 'Other', 'Other', 'Other', 'Other'];
  assert.equal(validateRosterAfterPick(five, 'Other', rounds).ok, false);
  assert.equal(validateRosterAfterPick(['Comedy', 'Comedy', 'Comedy', 'Comedy'], 'Comedy', rounds).ok, false);
  assert.equal(validateRosterAfterPick(['Comedy', 'Comedy'], 'Drama', rounds).ok, true);
  // a second film in a genre only counts once toward the slot
  assert.equal(filledGenreSlots(['Comedy', 'Comedy', 'Drama'], DEFAULT_SQUAD), 2);
  // full roster cannot take another pick
  assert.equal(validateRosterAfterPick(Array(8).fill('Comedy') as Category[], 'Drama', rounds).ok, false);
  // strict off: anything goes
  assert.equal(validateRosterAfterPick(five, 'Other', rounds, DEFAULT_SQUAD, false).ok, true);
  // custom squad with two comedy slots needs two comedies
  const sq = buildSquad(['Comedy', 'Comedy', null], 0);
  assert.equal(filledGenreSlots(['Comedy'], sq), 1);
  assert.equal(validateRosterAfterPick(['Drama'], 'Drama', 3, sq).ok, false);
  assert.deepEqual([...genreNeeds(['Comedy'], sq)], [['Comedy', 1]]);
});

test('full snake draft through makePick: turn order enforced, rosters filled, season goes active', async () => {
  const repo = new MemoryRepo();
  const league = await repo.createLeague({ name: 'Draft League', ownerId: 'u1', maxTeams: 8, scoringConfig: {} });
  const teams: Team[] = [];
  for (let i = 1; i <= 4; i++) teams.push(await repo.addTeam(league.id, `u${i}`, `Team ${i}`));
  const movies: Movie[] = [];
  for (let i = 0; i < 48; i++) {
    movies.push(await repo.upsertMovie({
      tmdbId: 500 + i, title: `D${i}`, releaseDate: '2026-12-18', releaseStatus: 'scheduled', posterPath: null, genres: [], studio: null,
      category: CATEGORIES[i % 6], budget: null, overview: null, cast: [], trailerKey: null,
    }));
  }
  const season = await startSeason(repo, { leagueId: league.id, startDate: '2026-12-18', cycles: 1, seed: 3, pool: movies.map((m) => ({ movieId: m.id, category: m.category, projOpeningWw: 1 })) });
  const userOf = (teamId: string) => teams.find((t) => t.id === teamId)!.userId;

  // wrong turn is rejected
  const first = teamForPick(1, season.draftOrder);
  const other = teams.find((t) => t.id !== first)!;
  await assert.rejects(() => makePick(repo, other.userId, league.id, { movieId: movies[0].id }), (e) => e instanceof HttpError && e.status === 403);
  // a stranger is rejected
  await assert.rejects(() => makePick(repo, 'stranger', league.id, { movieId: movies[0].id }), (e) => e instanceof HttpError && e.status === 403);

  const taken = new Set<string>();
  for (let pickNo = 1; pickNo <= 32; pickNo++) {
    const teamId = teamForPick(pickNo, season.draftOrder);
    // choose the first available movie that passes the roster rule, preferring Other to stress the rule
    const mineCats = (await repo.listPicks(season.id)).filter((p) => p.teamId === teamId).map((p) => movies.find((m) => m.id === p.movieId)!.category);
    const candidates = movies.filter((m) => !taken.has(m.id));
    const choice = candidates.find((m) => m.category === 'Other' && validateRosterAfterPick(mineCats, m.category, 8).ok) ?? candidates.find((m) => validateRosterAfterPick(mineCats, m.category, 8).ok)!;
    if (pickNo === 5) {
      // duplicate pick of an already-drafted movie
      await assert.rejects(() => makePick(repo, userOf(teamId), league.id, { movieId: [...taken][0] }), (e) => e instanceof HttpError && e.status === 409);
    }
    const res = await makePick(repo, userOf(teamId), league.id, { movieId: choice.id });
    taken.add(choice.id);
    assert.equal(res.complete, pickNo === 32);
  }
  assert.equal((await repo.getActiveSeason(league.id))?.status, 'active');
  await assert.rejects(() => makePick(repo, teams[0].userId, league.id, { movieId: movies[47].id }), (e) => e instanceof HttpError && e.status === 409);

  for (const t of teams) {
    const slots = await repo.listRosterSlots(season.id, t.id);
    assert.equal(slots.length, ROSTER_SIZE);
    assert.equal(slots.filter((s) => s.slot === 'bench').length, 2);
    const catOf = (id: string) => movies.find((m) => m.id === id)!.category;
    assert.equal(catOf(slots.find((s) => s.slot === 'action')!.movieId), 'Action & Adventure');
    assert.equal(catOf(slots.find((s) => s.slot === 'comedy')!.movieId), 'Comedy');
    assert.equal(catOf(slots.find((s) => s.slot === 'drama')!.movieId), 'Drama');
    assert.equal(catOf(slots.find((s) => s.slot === 'horror')!.movieId), 'Horror & Thriller');
    assert.equal(catOf(slots.find((s) => s.slot === 'scifi')!.movieId), 'Sci-Fi & Fantasy');
  }
});

test('settings: commissioner-only, squad locks after the first pick, pick timer stays editable', async () => {
  const repo = new MemoryRepo();
  const league = await repo.createLeague({ name: 'Rules League', ownerId: 'u1', maxTeams: 8, scoringConfig: {} });
  const teams: Team[] = [];
  for (let i = 1; i <= 4; i++) teams.push(await repo.addTeam(league.id, `u${i}`, `Team ${i}`));
  const movies: Movie[] = [];
  for (let i = 0; i < 60; i++) {
    movies.push(await repo.upsertMovie({
      tmdbId: 700 + i, title: `R${i}`, releaseDate: '2026-12-18', releaseStatus: 'scheduled', posterPath: null, genres: [], studio: null,
      category: CATEGORIES[i % 6], budget: null, overview: null, cast: [], trailerKey: null,
    }));
  }
  await assert.rejects(() => updateLeagueSettings(repo, 'u2', league.id, { rules: { pickSeconds: 45 } }), (e) => e instanceof HttpError && e.status === 403);
  // 3 comedy slots + 1 flex + bench 1 = 5 rounds
  const s1 = await updateLeagueSettings(repo, 'u1', league.id, { rules: { snake: false, strictGenres: true, squad: { groups: ['Comedy', 'Comedy', 'Drama', null], bench: 1 } } });
  assert.equal(s1.rules.snake, false);
  assert.deepEqual(s1.rules.squad.slots.map((s) => s.key), ['comedy', 'comedy2', 'drama', 'flex']);
  const season = await startSeason(repo, { leagueId: league.id, startDate: '2026-12-18', cycles: 1, seed: 3, pool: movies.map((m) => ({ movieId: m.id, category: m.category, projOpeningWw: 1 })) });
  assert.equal(season.rounds, 5);
  // linear order: pick 5 goes to the first team again
  assert.equal(teamForPick(5, season.draftOrder, false), season.draftOrder[0]);
  await assert.rejects(() => updateLeagueSettings(repo, 'u1', league.id, { rules: { pickSeconds: 5000 } }), (e) => e instanceof HttpError && e.status === 422);
  const t1 = teams.find((t) => t.id === season.draftOrder[0])!;
  await makePick(repo, t1.userId, league.id, { movieId: movies.find((m) => m.category === 'Comedy')!.id });
  await assert.rejects(() => updateLeagueSettings(repo, 'u1', league.id, { rules: { snake: true } }), (e) => e instanceof HttpError && e.status === 409);
  const s2 = await updateLeagueSettings(repo, 'u1', league.id, { rules: { pickSeconds: 60 }, scoring: { boDivisor: 25_000_000, windowWeekends: 3 } });
  assert.equal(s2.rules.pickSeconds, 60);
  assert.equal(s2.scoring.boDivisor, 25_000_000);
  assert.equal(s2.scoring.windowWeekends, 3);
});

test('relaxation: when the board has nothing legal left, any film can be picked', async () => {
  const repo = new MemoryRepo();
  const league = await repo.createLeague({ name: 'Scarce', ownerId: 'u1', maxTeams: 8, scoringConfig: { rules: { squad: buildSquad(['Comedy', 'Comedy', 'Drama'], 0) } } });
  const teams: Team[] = [];
  for (let i = 1; i <= 4; i++) teams.push(await repo.addTeam(league.id, `u${i}`, `Team ${i}`));
  // only 1 comedy exists in a pool that must fill 2 comedy slots per team
  const kinds: Category[] = ['Comedy', 'Drama', 'Drama', 'Drama', 'Drama', 'Drama', 'Drama', 'Drama', 'Other', 'Other', 'Other', 'Other'];
  const movies: Movie[] = [];
  for (const [i, c] of kinds.entries()) {
    movies.push(await repo.upsertMovie({ tmdbId: 800 + i, title: `S${i}`, releaseDate: '2026-12-18', releaseStatus: 'scheduled', posterPath: null, genres: [], studio: null, category: c, budget: null, overview: null, cast: [], trailerKey: null }));
  }
  const season = await startSeason(repo, { leagueId: league.id, startDate: '2026-12-18', cycles: 1, seed: 3, pool: movies.map((m) => ({ movieId: m.id, category: m.category, projOpeningWw: 1 })) });
  const userOf = (teamId: string) => teams.find((t) => t.id === teamId)!.userId;
  // everyone drafts to completion with autopick: it must never deadlock
  for (let n = 1; n <= 12; n++) {
    const teamId = teamForPick(n, season.draftOrder);
    await autoPick(repo, userOf(teamId), league.id);
  }
  assert.equal((await repo.getActiveSeason(league.id))?.status, 'active');
});

import { createLeague } from '../src/server/actions';
test('league size: 2 to 10 studios, commissioner can change it until the draft starts, never below who has joined', async () => {
  const repo = new MemoryRepo();
  for (const n of [2, 6, 10]) assert.equal((await createLeague(repo, 'c', { name: `Size ${n}`, maxTeams: n })).league.maxTeams, n);
  for (const n of [1, 11, 2.5, 'x']) await assert.rejects(() => createLeague(repo, 'c', { name: 'Bad size', maxTeams: n }), (e) => e instanceof HttpError && e.status === 422);

  const { league } = await createLeague(repo, 'u1', { name: 'Flexible League', maxTeams: 4 });
  await repo.addTeam(league.id, 'u2', 'Team 2'); await repo.addTeam(league.id, 'u3', 'Team 3');
  const cur = await updateLeagueSettings(repo, 'u1', league.id, {});
  assert.deepEqual([cur.maxTeams, cur.teamCount, cur.isCommissioner], [4, 3, true]);
  assert.equal((await updateLeagueSettings(repo, 'u1', league.id, { maxTeams: 10 })).maxTeams, 10);
  assert.equal((await updateLeagueSettings(repo, 'u1', league.id, { maxTeams: 3 })).maxTeams, 3);
  await assert.rejects(() => updateLeagueSettings(repo, 'u1', league.id, { maxTeams: 2 }), (e) => e instanceof HttpError && e.status === 422); // 3 already joined
  await assert.rejects(() => updateLeagueSettings(repo, 'u1', league.id, { maxTeams: 11 }), (e) => e instanceof HttpError && e.status === 422);
  await assert.rejects(() => updateLeagueSettings(repo, 'u2', league.id, { maxTeams: 5 }), (e) => e instanceof HttpError && e.status === 403);
  assert.equal((await repo.getLeague(league.id))!.maxTeams, 3);
});

test('league size: a pool too small for the studios is refused, and the size locks once picks start', async () => {
  const repo = new MemoryRepo();
  const { league } = await createLeague(repo, 'u1', { name: 'Small Pool League', maxTeams: 2, format: 'classic' });
  await repo.addTeam(league.id, 'u2', 'Team 2');
  const movies: Movie[] = [];
  for (let i = 0; i < 24; i++) movies.push(await repo.upsertMovie({ tmdbId: 900 + i, title: `S${i}`, releaseDate: '2026-12-18', releaseStatus: 'scheduled', posterPath: null, genres: [], studio: null, category: CATEGORIES[i % 6], budget: null, overview: null, cast: [], trailerKey: null }));
  const season = await startSeason(repo, { leagueId: league.id, startDate: '2026-12-18', seed: 1, pool: movies.map((m) => ({ movieId: m.id, category: m.category, projOpeningWw: 1 })) });
  assert.equal(season.draftOrder.length, 2); // a two-studio league runs a normal draft
  // 8 films each (6 screens + 2 backlot) x 3 studios = 24 fits; 4 studios = 32 does not
  assert.equal((await updateLeagueSettings(repo, 'u1', league.id, { maxTeams: 3 })).maxTeams, 3);
  await assert.rejects(() => updateLeagueSettings(repo, 'u1', league.id, { maxTeams: 4 }), (e) => e instanceof HttpError && e.status === 422);
  const first = (await repo.listTeams(league.id)).find((t) => t.id === season.draftOrder[0])!;
  await makePick(repo, first.userId, league.id, { movieId: movies[0].id });
  await assert.rejects(() => updateLeagueSettings(repo, 'u1', league.id, { maxTeams: 2 }), (e) => e instanceof HttpError && e.status === 409);
});
