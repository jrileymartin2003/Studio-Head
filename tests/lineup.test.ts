import assert from 'node:assert/strict';
import test from 'node:test';
import { assignDefaultLineup, autoSub, slotAccepts } from '../src/lib/lineup';
import { buildSquad, DEFAULT_SQUAD, type Category } from '../src/lib/types';

const cats: Record<string, Category> = {
  act1: 'Action & Adventure', com1: 'Comedy', dra1: 'Drama', hor1: 'Horror & Thriller', sci1: 'Sci-Fi & Fantasy', oth1: 'Other',
  benchCom: 'Comedy', benchAct: 'Action & Adventure', benchOth: 'Other',
};
const categoryOf = (id: string) => cats[id];
const lineup = (over: Record<string, string | null> = {}, bench: string[] = ['benchCom', 'benchAct']) => ({
  active: [
    { slot: 'action', movieId: over.action === undefined ? 'act1' : over.action },
    { slot: 'comedy', movieId: over.comedy === undefined ? 'com1' : over.comedy },
    { slot: 'drama', movieId: over.drama === undefined ? 'dra1' : over.drama },
    { slot: 'horror', movieId: over.horror === undefined ? 'hor1' : over.horror },
    { slot: 'scifi', movieId: over.scifi === undefined ? 'sci1' : over.scifi },
    { slot: 'flex', movieId: over.flex === undefined ? 'oth1' : over.flex },
  ],
  bench: bench.map((movieId, i) => ({ order: i + 1, movieId })),
});

test('default squad is five genre slots plus a flex, with a bench of two', () => {
  assert.deepEqual(DEFAULT_SQUAD.slots.map((s) => s.key), ['action', 'comedy', 'drama', 'horror', 'scifi', 'flex']);
  assert.equal(DEFAULT_SQUAD.bench, 2);
});

test('squad keys stay unique when a genre repeats', () => {
  const sq = buildSquad(['Comedy', 'Comedy', null, null], 1);
  assert.deepEqual(sq.slots.map((s) => s.key), ['comedy', 'comedy2', 'flex', 'flex2']);
});

test('slot eligibility: genre slots are strict, flex takes anything', () => {
  assert.equal(slotAccepts('comedy', 'Comedy'), true);
  assert.equal(slotAccepts('comedy', 'Drama'), false);
  assert.equal(slotAccepts('comedy', 'Other'), false);
  for (const c of ['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy', 'Other'] as Category[]) assert.equal(slotAccepts('flex', c), true);
});

test('with everyone live nothing changes', () => {
  const out = autoSub(lineup(), categoryOf, () => true);
  assert.ok(out.every((s) => !s.subbedIn && s.movieId === s.originalMovieId));
});

test('a postponed Comedy is replaced by the first live bench film that is a Comedy, skipping other genres', () => {
  const out = autoSub(lineup({}, ['benchAct', 'benchCom']), categoryOf, (id) => id !== 'com1');
  const slot = out.find((s) => s.slot === 'comedy')!;
  assert.equal(slot.movieId, 'benchCom');
  assert.equal(slot.subbedIn, true);
  assert.equal(slot.fromBenchOrder, 2);
});

test('a flex vacancy takes the first live bench film in bench order', () => {
  const out = autoSub(lineup(), categoryOf, (id) => id !== 'oth1');
  assert.equal(out.find((s) => s.slot === 'flex')!.movieId, 'benchCom');
});

test('one bench film is used at most once, earlier slots win', () => {
  // comedy and flex both vacated, one live Comedy on the bench: the comedy slot (earlier) gets it, flex scores 0
  const out = autoSub(lineup({}, ['benchCom']), categoryOf, (id) => !['com1', 'oth1'].includes(id));
  assert.equal(out.find((s) => s.slot === 'comedy')!.movieId, 'benchCom');
  assert.equal(out.find((s) => s.slot === 'flex')!.movieId, null);
});

test('no eligible bench film leaves the slot empty (scores 0)', () => {
  const out = autoSub(lineup({}, ['benchAct']), categoryOf, (id) => id !== 'dra1');
  const s = out.find((x) => x.slot === 'drama')!;
  assert.equal(s.movieId, null);
  assert.equal(s.subbedIn, false);
});

test('an empty slot is treated as vacated and gets a sub', () => {
  const out = autoSub(lineup({ comedy: null }), categoryOf, () => true);
  assert.equal(out.find((s) => s.slot === 'comedy')!.movieId, 'benchCom');
});

test('custom squads drive auto-sub: two comedy slots', () => {
  const sq = buildSquad(['Comedy', 'Comedy', null], 1);
  const l = { active: [{ slot: 'comedy', movieId: 'c1' }, { slot: 'comedy2', movieId: 'c2' }, { slot: 'flex', movieId: 'x' }], bench: [{ order: 1, movieId: 'cb' }] };
  const kind: Record<string, Category> = { c1: 'Comedy', c2: 'Comedy', x: 'Drama', cb: 'Comedy' };
  const out = autoSub(l, (id) => kind[id], (id) => id !== 'c2', sq);
  assert.equal(out.find((s) => s.slot === 'comedy2')!.movieId, 'cb');
});

test('default lineup puts genre matches in genre slots, spills the rest to flex then bench', () => {
  const picks: Array<{ movieId: string; category: Category }> = [
    { movieId: 'm1', category: 'Other' }, { movieId: 'm2', category: 'Comedy' }, { movieId: 'm3', category: 'Comedy' },
    { movieId: 'm4', category: 'Action & Adventure' }, { movieId: 'm5', category: 'Drama' }, { movieId: 'm6', category: 'Horror & Thriller' },
    { movieId: 'm7', category: 'Sci-Fi & Fantasy' }, { movieId: 'm8', category: 'Drama' },
  ];
  const { active, bench } = assignDefaultLineup(picks);
  const at = (slot: string) => active.find((a) => a.slot === slot)!.movieId;
  assert.equal(at('action'), 'm4');
  assert.equal(at('comedy'), 'm2');
  assert.equal(at('drama'), 'm5');
  assert.equal(at('horror'), 'm6');
  assert.equal(at('scifi'), 'm7');
  assert.equal(at('flex'), 'm1');
  assert.deepEqual(bench.map((b) => b.movieId), ['m3', 'm8']);
});

test('a missing genre leaves its slot empty and the film waits on the bench', () => {
  const picks = [
    { movieId: 'a', category: 'Comedy' as Category }, { movieId: 'b', category: 'Comedy' as Category }, { movieId: 'c', category: 'Comedy' as Category },
    { movieId: 'd', category: 'Drama' as Category },
  ];
  const { active } = assignDefaultLineup(picks);
  assert.equal(active.find((a) => a.slot === 'action')!.movieId, null);
  assert.equal(active.find((a) => a.slot === 'flex')!.movieId, 'b');
});
