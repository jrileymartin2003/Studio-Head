import assert from 'node:assert/strict';
import test from 'node:test';
import { SLOTS, dailyDeck, grade, perfectCut, score, writersShare } from '../src/lib/games/writers';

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
