import assert from 'node:assert/strict';
import test from 'node:test';
import { CATEGORIES, type Category } from '../src/lib/types';
import { createLeague, joinLeague } from '../src/server/actions';
import { HttpError } from '../src/server/errors';
import { cleanName, getMe, leaguePreview, listMyLeagues, renameTeam, startLeagueSeason, updateMe } from '../src/server/lobby';
import { MemoryRepo } from '../src/server/memoryRepo';

const fails = async (p: Promise<unknown>, status: number, re: RegExp) => {
  await assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === status && re.test(e.message));
};

async function league(repo = new MemoryRepo(), teamName = 'Gold Reel Pictures') {
  const { league: l, team } = await createLeague(repo, 'u1', { name: 'Friday Night Film Club', maxTeams: 4, teamName });
  return { repo, league: l, team };
}

test('cleanName trims, collapses spaces, strips control characters and caps the length', () => {
  assert.equal(cleanName('  Gold   Reel\n\tPictures ', 40), 'Gold Reel Pictures');
  assert.equal(cleanName('a'.repeat(60), 40).length, 40);
  assert.equal(cleanName(42, 40), '');
});

test('creating a league names the commissioner’s studio, with a fallback and validation', async () => {
  const { team, league: l } = await league();
  assert.equal(team.name, 'Gold Reel Pictures');
  assert.equal(l.ownerId, 'u1');
  const fallback = await createLeague(new MemoryRepo(), 'u1', { name: 'Office League' });
  assert.equal(fallback.team.name, 'Office League FC');
  await fails(createLeague(new MemoryRepo(), 'u1', { name: 'Office League', teamName: 'x' }), 422, /studio name/);
  await fails(createLeague(new MemoryRepo(), 'u1', { name: 'x' }), 422, /name must be/);
});

test('joining needs a valid studio name that nobody else in the league has', async () => {
  const { repo, league: l } = await league();
  await fails(joinLeague(repo, 'u2', l.id, { teamName: 'g' }), 422, /studio name/);
  await fails(joinLeague(repo, 'u2', l.id, { teamName: '  gold REEL pictures ' }), 409, /already has that name/);
  const t = await joinLeague(repo, 'u2', l.id, { teamName: '  Night   Owl Films ' });
  assert.equal(t.name, 'Night Owl Films');
  await fails(joinLeague(repo, 'u2', l.id, { teamName: 'Another One' }), 409, /already have a team/);
});

test('renaming: own studio only, unique in the league, keeping or re-casing your own name is fine', async () => {
  const { repo, league: l, team } = await league();
  const other = await joinLeague(repo, 'u2', l.id, { teamName: 'Night Owl Films' });
  assert.equal((await renameTeam(repo, 'u1', team.id, { name: 'GOLD REEL PICTURES' })).name, 'GOLD REEL PICTURES');
  await fails(renameTeam(repo, 'u1', team.id, { name: 'night owl films' }), 409, /already has that name/);
  await fails(renameTeam(repo, 'u1', other.id, { name: 'Hijacked' }), 403, /not your studio/);
  await fails(renameTeam(repo, 'u1', team.id, { name: ' ' }), 422, /studio name/);
  await fails(renameTeam(repo, 'u1', 'nope', { name: 'Whatever' }), 404, /not found/);
  assert.equal((await repo.getTeam(team.id))!.name, 'GOLD REEL PICTURES');
});

test('the lobby lists only your leagues and the invite preview is public but shows names and counts only', async () => {
  const { repo, league: l } = await league();
  await joinLeague(repo, 'u2', l.id, { teamName: 'Night Owl Films' });
  await createLeague(repo, 'u3', { name: 'Someone Else’s League' });
  const mine = await listMyLeagues(repo, 'u2');
  assert.equal(mine.length, 1);
  assert.deepEqual({ studio: mine[0].studioName, teams: mine[0].teamCount, max: mine[0].maxTeams, mine: mine[0].isCommissioner }, { studio: 'Night Owl Films', teams: 2, max: 4, mine: false });
  const p = await leaguePreview(repo, l.id);
  assert.deepEqual({ open: p.open, reason: p.reason, commissioner: p.commissioner }, { open: true, reason: null, commissioner: 'Gold Reel Pictures' });
  assert.ok(!('ownerId' in p));
  await joinLeague(repo, 'u3', l.id, { teamName: 'Three' });
  await joinLeague(repo, 'u4', l.id, { teamName: 'Four' });
  assert.equal((await leaguePreview(repo, l.id)).reason, 'the league is full');
  await fails(leaguePreview(repo, 'missing'), 404, /not found/);
});

test('your manager name is created on first use and can be changed', async () => {
  const repo = new MemoryRepo();
  assert.equal((await getMe(repo, 'u9')).displayName, 'Studio Head');
  assert.equal((await updateMe(repo, 'u9', { displayName: '  Takeo   M ' })).displayName, 'Takeo M');
  assert.equal((await getMe(repo, 'u9')).displayName, 'Takeo M');
  await fails(updateMe(repo, 'u9', { displayName: '   ' }), 422, /at least 1/);
});

async function seedFilms(repo: MemoryRepo, n: number, firstFriday: string) {
  for (let i = 0; i < n; i++) {
    const d = new Date(`${firstFriday}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 7 * (i % 14));
    await repo.upsertMovie({
      tmdbId: 500 + i, title: `Film ${i}`, releaseDate: d.toISOString().slice(0, 10), releaseStatus: 'scheduled', posterPath: null, genres: [],
      studio: null, category: CATEGORIES[i % 6] as Category, budget: null, overview: null, cast: [], trailerKey: null,
    });
  }
}

test('the commissioner starts the draft from the imported films, and only once', async () => {
  const { repo, league: l } = await league();
  const now = new Date('2026-12-04T15:00:00Z'); // a Friday: the season starts the next one
  await fails(startLeagueSeason(repo, 'u1', l.id, now), 422, /invite at least one more/);
  await joinLeague(repo, 'u2', l.id, { teamName: 'Night Owl Films' });
  await fails(startLeagueSeason(repo, 'u2', l.id, now), 403, /only the Head of Production/);
  await fails(startLeagueSeason(repo, 'u1', l.id, now), 409, /no upcoming films/);
  await seedFilms(repo, 4, '2027-01-08');
  await fails(startLeagueSeason(repo, 'u1', l.id, now), 422, /need 8 films, but only 4/); // a pickup league drafts 4 tentpoles each
  await seedFilms(repo, 40, '2027-01-08');
  const r = await startLeagueSeason(repo, 'u1', l.id, now);
  assert.equal(r.season.status, 'drafting');
  assert.equal(r.season.startWeekend, '2027-01-01'); // a December start still opens on New Year's Day: no 2026 films
  assert.ok(r.pool >= 8);
  assert.equal((await repo.listSeasonMovies(r.season.id)).length, r.pool);
  await fails(startLeagueSeason(repo, 'u1', l.id, now), 409, /already started/);
  await fails(joinLeague(repo, 'u3', l.id, { teamName: 'Late Arrival' }), 409, /already started/);
});

test('on a real server only the site admin can enter shared weekend results and review scores', async () => {
  const { importBoxOffice, importReviews, getDeskView } = await import('../src/server/dataDesk');
  const { isSiteAdmin } = await import('../src/server/admin');
  const before = { url: process.env.SUPABASE_URL, ids: process.env.ADMIN_USER_IDS };
  try {
    assert.equal(isSiteAdmin('anyone'), true); // demo mode: no Supabase, everyone
    process.env.SUPABASE_URL = 'http://example.invalid';
    process.env.ADMIN_USER_IDS = ' owner-1 , owner-2 ';
    assert.equal(isSiteAdmin('owner-2'), true);
    assert.equal(isSiteAdmin('u1'), false);
    delete process.env.ADMIN_USER_IDS;
    assert.equal(isSiteAdmin('owner-1'), false);

    const { repo, league: l } = await league();
    await joinLeague(repo, 'u2', l.id, { teamName: 'Night Owl Films' });
    await seedFilms(repo, 48, '2027-01-08');
    await startLeagueSeason(repo, 'u1', l.id, new Date('2026-12-04T15:00:00Z'));
    await fails(importBoxOffice(repo, 'u1', l.id, 'tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final\n500,2027-01-08,1,1,,0'), 403, /site admin/);
    await fails(importReviews(repo, 'u1', l.id, 'tmdb_id,critics_pct,audience\n500,80,70'), 403, /site admin/);
    assert.equal((await getDeskView(repo, 'u1', l.id)).canEnterResults, false);
    process.env.ADMIN_USER_IDS = 'u1';
    assert.equal((await getDeskView(repo, 'u1', l.id)).canEnterResults, true);
    assert.equal((await importReviews(repo, 'u1', l.id, 'tmdb_id,critics_pct,audience\n500,80,70')).saved, 1);
  } finally {
    if (before.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = before.url;
    if (before.ids === undefined) delete process.env.ADMIN_USER_IDS; else process.env.ADMIN_USER_IDS = before.ids;
  }
});

test('the studio-name shuffle always fits the 2-40 character rule', async () => {
  const { suggestStudioName } = await import('../src/lib/studioNames');
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const n = suggestStudioName(rnd);
    assert.ok(n.length >= 2 && n.length <= 40, n);
    seen.add(n);
  }
  assert.ok(seen.size > 500, 'plenty of variety');
});
