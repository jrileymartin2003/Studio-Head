import assert from 'node:assert/strict';
import test from 'node:test';
import { RULES, SLOTS, dailyDeck, grade, pairsInDeck, perfectCut, score, writersShare } from '../src/lib/games/writers';

test('writers room: the same deck for everyone on a day, eight slots of three, and a trade-off under the cap', () => {
  for (const level of ['easy', 'medium', 'cinephile'] as const) {
    const a = dailyDeck('2027-01-04', level);
    assert.deepEqual(a, dailyDeck('2027-01-04', level));
    assert.equal(a.slots.length, SLOTS.length);
    assert.ok(a.slots.every((s) => s.cards.length === 3 && new Set(s.cards.map((c) => c.id)).size === 3));
    const greedy = a.slots.map((s) => s.cards.slice().sort((x, y) => y.bo - x.bo)[0]);
    assert.ok(score(greedy).spent > a.cap, 'taking the top card in every slot never fits under the cap');
  }
  assert.notDeepEqual(dailyDeck('2027-01-04', 'medium'), dailyDeck('2027-01-05', 'medium'));
});

test('writers room: the perfect cut fits the cap and no affordable film beats it', () => {
  const deck = dailyDeck('2027-02-14', 'medium');
  const best = perfectCut(deck);
  assert.ok(best.spent <= deck.cap);
  let checked = 0;
  const walk = (i: number, acc: typeof best.cards) => {
    if (i === deck.slots.length) { const s = score(acc); if (s.spent <= deck.cap) { checked++; assert.ok(s.gross <= best.gross); } return; }
    for (const c of deck.slots[i].cards) walk(i + 1, [...acc, c]);
  };
  walk(0, []);
  assert.ok(checked > 100);
  const g = grade(best.gross, best.gross);
  assert.deepEqual([g.pct, g.perfect, g.name], [100, true, 'The Perfect Cut']);
  assert.equal(grade(best.gross * 0.5, best.gross).name, 'Straight to Streaming');
  assert.match(writersShare('2027-02-14', '', best.cards, best, best.gross), /of \$\d+M \(100%\)/);
});

test('writers room: chemistry is explained line by line and adds up to the opening', () => {
  const deck = dailyDeck('2027-03-01', 'easy');
  const film = deck.slots.map((s) => s.cards[0]);
  const s = score(film);
  assert.equal(s.lines.reduce((a, l) => a + l.amt, 0), s.gross);
  assert.ok(s.critics >= 8 && s.critics <= 99);
});

test('writers room: each level has its own talent, caps and rules', () => {
  const day = '2027-01-11';
  const names = (lv: 'easy' | 'medium' | 'cinephile') => new Set(Array.from({ length: 20 }, (_, i) => dailyDeck(`${day}-${i}`, lv)).flatMap((d) => d.slots.slice(1, 4).flatMap((s) => s.cards.map((c) => c.label))));
  const easy = names('easy'), cine = names('cinephile');
  assert.ok(easy.has('Tom Cruise') || easy.has('Zendaya'));
  assert.ok(![...cine].some((n) => n === 'Tom Cruise' || n === 'Zendaya'), 'cinephile draws from deeper talent');
  assert.equal(dailyDeck(day, 'easy').cap, 150);
  assert.equal(dailyDeck(day, 'medium').cap, 120);
  const c = dailyDeck(day, 'cinephile');
  assert.ok(c.cap >= 90 && c.cap <= 104);
  assert.ok(c.slots.flatMap((s) => s.cards).some((x) => x.cost % 1 !== 0), 'cinephile fees come in awkward amounts');
  assert.deepEqual([RULES.easy.canChange, RULES.medium.canChange, RULES.cinephile.canChange], [true, false, false]);
  assert.deepEqual([RULES.easy.showTotal, RULES.cinephile.showTotal, RULES.cinephile.overCapIsZero], [true, false, true]);
  // Easy hints name real pairings that are in today's deck
  const e = dailyDeck(day, 'easy');
  const hinted = e.slots.flatMap((s) => s.cards).filter((x) => pairsInDeck(x, e).length > 0);
  assert.ok(hinted.length > 0);
  for (const x of hinted) for (const label of pairsInDeck(x, e)) assert.ok(e.slots.some((s) => s.cards.some((y) => y.label === label)));
});

test('writers room: a real working relationship pays off on the scorecard', () => {
  let found = false;
  for (let i = 0; i < 400 && !found; i++) {
    const d = dailyDeck(`pair-${i}`, 'cinephile');
    const dafoe = d.slots[2].cards.find((c) => c.id === 'dafoe');
    const eggers = d.slots[3].cards.find((c) => c.id === 'eggers');
    if (!dafoe || !eggers) continue;
    found = true;
    const film = d.slots.map((s, j) => (j === 2 ? dafoe : j === 3 ? eggers : s.cards[0]));
    const without = d.slots.map((s, j) => (j === 2 ? dafoe : j === 3 ? d.slots[3].cards.find((c) => c.id !== 'eggers')! : s.cards[0]));
    const line = score(film).lines.find((l) => l.why === 'Willem Dafoe and Robert Eggers together');
    assert.ok(line && line.amt > 0);
    assert.ok(!score(without).lines.some((l) => l.why.includes('Robert Eggers together')));
  }
  assert.ok(found, 'some cinephile deck deals both Willem Dafoe and Robert Eggers');
});
