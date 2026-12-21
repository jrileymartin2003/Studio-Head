// Writers Room: build a film from a daily deck of cards (one per slot) under a budget cap, and see what it opens to.
// Every day has one best possible film for its deck, the perfect cut; the goal is to find it in one take. Pure and seeded.
// The talent cards are invented people; the numbers are game rules (genre baselines, star value, release season and chemistry
// between cards), not box-office forecasts.
import { hash, rng } from './daily';
import { seedFor, type Level } from './level';

export interface Card { id: string; label: string; sub: string; cost: number; bo: number; cr: number; tag: string; title?: string }
export interface Slot { key: SlotKey; label: string; hint: string }
export type SlotKey = 'genre' | 'lead' | 'support' | 'director' | 'setting' | 'month' | 'scale' | 'hook';

export const SLOTS: readonly Slot[] = [
  { key: 'genre', label: 'Genre', hint: 'sets the baseline' },
  { key: 'lead', label: 'Lead', hint: 'the name above the title' },
  { key: 'support', label: 'Supporting', hint: 'the scene stealer' },
  { key: 'director', label: 'Director', hint: 'the voice behind it' },
  { key: 'setting', label: 'Setting', hint: 'where it happens' },
  { key: 'month', label: 'Release', hint: 'when it opens' },
  { key: 'scale', label: 'Production', hint: 'how much is on screen' },
  { key: 'hook', label: 'Hook', hint: 'the one-line pitch' },
];

/** Card values are points; an opening in $M is points × SCALE. Costs are $M of the cap. */
export const SCALE = 3;

const POOLS: Record<SlotKey, Card[]> = {
  genre: [
    { id: 'horror', label: 'Horror', sub: 'Cheap to make, loyal crowd, critics are a coin flip.', cost: 0, bo: 22, cr: 58, tag: 'BASE $66M' },
    { id: 'scifi', label: 'Sci-fi epic', sub: 'Huge ceiling, huge bill. Lives or dies on scale.', cost: 0, bo: 34, cr: 64, tag: 'BASE $102M' },
    { id: 'romcom', label: 'Rom-com', sub: 'Modest openings, long legs, date-night money.', cost: 0, bo: 14, cr: 66, tag: 'BASE $42M' },
    { id: 'action', label: 'Action', sub: 'Travels everywhere. Stars and stunts sell it.', cost: 0, bo: 28, cr: 55, tag: 'BASE $84M' },
    { id: 'animation', label: 'Animation', sub: 'Families turn out in force. Timing is everything.', cost: 0, bo: 30, cr: 72, tag: 'BASE $90M' },
    { id: 'drama', label: 'Prestige drama', sub: 'Small openings, big reviews, awards chatter.', cost: 0, bo: 10, cr: 80, tag: 'BASE $30M' },
  ],
  lead: [
    { id: 'mercer', label: 'Dane Mercer', sub: 'A-list action star. Opens anything, costs a fortune.', cost: 46, bo: 24, cr: -4, tag: 'STAR POWER ★★★' },
    { id: 'calder', label: 'Ivy Calder', sub: 'Two-time Oscar winner. Critics follow her anywhere.', cost: 20, bo: 11, cr: 12, tag: 'PRESTIGE ★★' },
    { id: 'park', label: 'Theo Park', sub: 'Breakout from a festival hit. Cheap, hungry, unproven.', cost: 3, bo: 3, cr: 5, tag: 'NEWCOMER ★' },
    { id: 'vega', label: 'Lena Vega', sub: 'Pop star turned actor. Her fans will show up.', cost: 22, bo: 14, cr: -6, tag: 'CROSSOVER ★★' },
    { id: 'holt', label: 'Gus Holt', sub: 'Beloved comedian. Everyone’s favorite uncle.', cost: 25, bo: 15, cr: 0, tag: 'COMEDY ★★' },
    { id: 'reyes', label: 'Ana Reyes', sub: 'Scream queen with a cult following.', cost: 6, bo: 6, cr: 3, tag: 'GENRE ICON ★' },
    { id: 'whitlock', label: 'Oliver Whitlock', sub: 'Voice-acting legend. Kids know the voice before the face.', cost: 12, bo: 8, cr: 4, tag: 'VOICE ★★' },
  ],
  support: [
    { id: 'quinn', label: 'Rosa Quinn', sub: 'Steals every scene she is in. Great with any lead.', cost: 8, bo: 4, cr: 6, tag: 'CHARACTER' },
    { id: 'bell', label: 'Marcus Bell', sub: 'Comedy veteran. Gold in a comedy, odd anywhere dark.', cost: 9, bo: 5, cr: 2, tag: 'COMEDY' },
    { id: 'brenner', label: 'Hal Brenner', sub: 'That guy from everything. Reliable, invisible.', cost: 3, bo: 1, cr: 3, tag: 'JOURNEYMAN' },
    { id: 'sato', label: 'Kenji Sato', sub: 'Martial-arts icon. The fight scenes sell the trailer.', cost: 10, bo: 6, cr: 1, tag: 'ACTION' },
    { id: 'ford', label: 'June Ford', sub: 'Child star with perfect timing.', cost: 5, bo: 4, cr: 2, tag: 'FAMILY' },
    { id: 'marlowe', label: 'Victor Marlowe', sub: 'Villain specialist. Every hero needs one.', cost: 7, bo: 4, cr: 5, tag: 'VILLAIN' },
  ],
  director: [
    { id: 'voss', label: 'Nadia Voss', sub: 'Auteur. Festival darling. Audiences find her slow.', cost: 12, bo: -3, cr: 16, tag: 'AUTEUR' },
    { id: 'tanner', label: 'Rick Tanner', sub: 'Franchise hitmaker. Big, loud, on time, on budget.', cost: 16, bo: 14, cr: -7, tag: 'HITMAKER' },
    { id: 'okafor', label: 'Jules Okafor', sub: 'Horror specialist. Does more with less than anyone.', cost: 5, bo: 4, cr: 6, tag: 'GENRE SPECIALIST' },
    { id: 'lin', label: 'Mei Lin', sub: 'Animation veteran with three family classics.', cost: 8, bo: 5, cr: 8, tag: 'ANIMATION' },
    { id: 'brooks', label: 'Sam Brooks', sub: 'The rom-com whisperer. Knows exactly where the laughs go.', cost: 6, bo: 4, cr: 5, tag: 'ROMANCE' },
    { id: 'kade', label: 'Ezra Kade', sub: 'Stunt coordinator turned director. Practical everything.', cost: 9, bo: 8, cr: 0, tag: 'STUNTS' },
  ],
  setting: [
    { id: 'cabin', label: 'A cabin, miles from anyone', sub: 'One location. Nowhere to run.', cost: 0, bo: 0, cr: 0, tag: 'CONTAINED' },
    { id: 'tokyo', label: 'Neo-Tokyo, 2089', sub: 'Rain, neon, a city of forty million.', cost: 10, bo: 3, cr: 2, tag: 'WORLD-BUILDING' },
    { id: 'paris', label: 'Paris in the rain', sub: 'Cobblestones, cafés, a missed train.', cost: 4, bo: 1, cr: 2, tag: 'ROMANTIC' },
    { id: 'space', label: 'A ship at the edge of the galaxy', sub: 'Six crew, one signal, no rescue.', cost: 12, bo: 4, cr: 2, tag: 'DEEP SPACE' },
    { id: 'town', label: 'A small town with a secret', sub: 'Everyone knows everyone. Nobody is talking.', cost: 2, bo: 1, cr: 3, tag: 'SMALL TOWN' },
    { id: 'vegas', label: 'Las Vegas, one night', sub: 'Neon, money and a clock running down.', cost: 6, bo: 3, cr: 1, tag: 'ONE NIGHT' },
    { id: 'kingdom', label: 'A kingdom under the sea', sub: 'Coral palaces and a sunken crown.', cost: 8, bo: 3, cr: 3, tag: 'FANTASY WORLD' },
  ],
  month: [
    { id: 'oct', label: 'October', sub: 'Spooky season. Horror owns the month.', cost: 0, bo: 0, cr: 0, tag: 'FALL' },
    { id: 'jul', label: 'July', sub: 'Summer tentpole season. Crowded, lucrative.', cost: 0, bo: 4, cr: 0, tag: 'SUMMER' },
    { id: 'feb', label: 'February', sub: 'Valentine’s weekend. Quiet otherwise.', cost: 0, bo: -2, cr: 0, tag: 'WINTER' },
    { id: 'dec', label: 'December', sub: 'The holidays. Families, gifts, crowded screens.', cost: 0, bo: 5, cr: 0, tag: 'HOLIDAY' },
    { id: 'may', label: 'May', sub: 'Summer kicks off on Memorial Day weekend.', cost: 0, bo: 3, cr: 0, tag: 'KICKOFF' },
    { id: 'sep', label: 'September', sub: 'Back to school. A quiet month to open in.', cost: 0, bo: -3, cr: 0, tag: 'QUIET' },
    { id: 'nov', label: 'November', sub: 'Awards season begins. Critics are paying attention.', cost: 0, bo: 1, cr: 4, tag: 'AWARDS SEASON' },
  ],
  scale: [
    { id: 'lean', label: 'Lean', sub: 'Practical effects, short shoot, tight crew.', cost: 15, bo: 0, cr: 3, tag: '$15M' },
    { id: 'mid', label: 'Mid-budget', sub: 'Room for a set piece or two.', cost: 35, bo: 6, cr: 0, tag: '$35M' },
    { id: 'tent', label: 'Tentpole', sub: 'Every frame expensive. Needs a huge opening.', cost: 60, bo: 15, cr: -3, tag: '$60M' },
  ],
  hook: [
    { id: 'signal', label: 'The last signal', sub: 'A radio picks up a voice that died years ago.', cost: 0, bo: 2, cr: 4, tag: 'MYSTERY', title: 'Dead Air' },
    { id: 'swap', label: 'Wrong life', sub: 'Two strangers wake up in each other’s lives.', cost: 0, bo: 3, cr: 1, tag: 'HIGH CONCEPT', title: 'Swap Meet' },
    { id: 'heist', label: 'One last job', sub: 'A crew robs the one place that cannot be robbed.', cost: 0, bo: 4, cr: 0, tag: 'CAPER', title: 'The Vault' },
    { id: 'chosen', label: 'The reluctant chosen one', sub: 'Destiny calls. They let it go to voicemail.', cost: 0, bo: 3, cr: 1, tag: 'QUEST', title: 'Not the One' },
    { id: 'revenge', label: 'One night, one mission', sub: 'They took everything. Now they will get it back.', cost: 0, bo: 4, cr: -1, tag: 'REVENGE', title: 'Last Light' },
    { id: 'reunion', label: 'One last weekend', sub: 'Old friends, one house, twenty years of secrets.', cost: 0, bo: 1, cr: 4, tag: 'ENSEMBLE', title: 'The Long Weekend' },
    { id: 'creature', label: 'Something in the water', sub: 'The lake has been quiet for fifty years. Until now.', cost: 0, bo: 3, cr: 2, tag: 'CREATURE', title: 'Still Water' },
    { id: 'toy', label: 'A toy that wants to be real', sub: 'Left in an attic, it sets out to find its kid.', cost: 0, bo: 4, cr: 3, tag: 'ADVENTURE', title: 'Pocket Sized' },
  ],
};

/** Chemistry: when every card id in `when` is in the film, add bo and cr points. The reveal names each rule that fired. */
export const CHEMISTRY: ReadonlyArray<{ when: string[]; bo: number; cr: number; why: string }> = [
  { when: ['horror', 'cabin'], bo: 7, cr: 4, why: 'Horror in a remote cabin' },
  { when: ['horror', 'oct'], bo: 9, cr: 0, why: 'Horror in October' },
  { when: ['horror', 'okafor'], bo: 5, cr: 8, why: 'A horror specialist on a horror film' },
  { when: ['horror', 'tent'], bo: -11, cr: -4, why: 'Tentpole money on a horror film' },
  { when: ['horror', 'bell'], bo: -3, cr: -5, why: 'A comedy veteran in a dark film' },
  { when: ['horror', 'reyes'], bo: 6, cr: 2, why: 'A scream queen in a horror film' },
  { when: ['horror', 'creature'], bo: 5, cr: 2, why: 'A creature feature hook' },
  { when: ['horror', 'town'], bo: 5, cr: 3, why: 'Horror in a town with a secret' },
  { when: ['horror', 'signal'], bo: 4, cr: 3, why: 'A ghostly signal for a horror film' },
  { when: ['horror', 'lean'], bo: 4, cr: 2, why: 'Horror made lean' },
  { when: ['scifi', 'tokyo'], bo: 8, cr: 5, why: 'Sci-fi with a world to build' },
  { when: ['scifi', 'space'], bo: 9, cr: 4, why: 'Sci-fi in deep space' },
  { when: ['scifi', 'jul'], bo: 12, cr: 0, why: 'A sci-fi epic in July' },
  { when: ['scifi', 'may'], bo: 8, cr: 0, why: 'A sci-fi epic to open the summer' },
  { when: ['scifi', 'tent'], bo: 14, cr: 2, why: 'Sci-fi with the budget to sell it' },
  { when: ['scifi', 'lean'], bo: -9, cr: -2, why: 'Sci-fi on a shoestring' },
  { when: ['scifi', 'signal'], bo: 4, cr: 4, why: 'A mystery signal for a sci-fi film' },
  { when: ['romcom', 'paris'], bo: 6, cr: 6, why: 'A rom-com in Paris' },
  { when: ['romcom', 'feb'], bo: 10, cr: 0, why: 'A rom-com on Valentine’s weekend' },
  { when: ['romcom', 'bell'], bo: 5, cr: 4, why: 'A comedy veteran in a comedy' },
  { when: ['romcom', 'swap'], bo: 4, cr: 2, why: 'A body-swap hook on a rom-com' },
  { when: ['romcom', 'brooks'], bo: 6, cr: 6, why: 'The rom-com whisperer on a rom-com' },
  { when: ['romcom', 'holt'], bo: 5, cr: 2, why: 'A beloved comedian in a rom-com' },
  { when: ['romcom', 'tent'], bo: -8, cr: -2, why: 'Tentpole money on a rom-com' },
  { when: ['romcom', 'reunion'], bo: 4, cr: 3, why: 'A reunion hook on a rom-com' },
  { when: ['action', 'mercer'], bo: 9, cr: 0, why: 'An action star in an action film' },
  { when: ['action', 'kade'], bo: 7, cr: 2, why: 'A stunt director on an action film' },
  { when: ['action', 'sato'], bo: 6, cr: 2, why: 'A martial-arts icon in the fights' },
  { when: ['action', 'revenge'], bo: 6, cr: 1, why: 'A revenge hook on an action film' },
  { when: ['action', 'vegas'], bo: 5, cr: 1, why: 'Action against the clock in Vegas' },
  { when: ['action', 'may'], bo: 6, cr: 0, why: 'Action to open the summer' },
  { when: ['action', 'jul'], bo: 6, cr: 0, why: 'Action in July' },
  { when: ['action', 'heist'], bo: 5, cr: 1, why: 'A heist hook on an action film' },
  { when: ['animation', 'lin'], bo: 8, cr: 8, why: 'An animation veteran directing' },
  { when: ['animation', 'whitlock'], bo: 7, cr: 4, why: 'A legendary voice in the lead' },
  { when: ['animation', 'toy'], bo: 8, cr: 5, why: 'A toy’s adventure for families' },
  { when: ['animation', 'dec'], bo: 10, cr: 0, why: 'Animation for the holidays' },
  { when: ['animation', 'jul'], bo: 6, cr: 0, why: 'Animation in the summer holidays' },
  { when: ['animation', 'kingdom'], bo: 6, cr: 3, why: 'Animation in a fantasy world' },
  { when: ['animation', 'ford'], bo: 3, cr: 2, why: 'A child star in a family film' },
  { when: ['animation', 'mercer'], bo: -4, cr: -2, why: 'An action star miscast in a cartoon' },
  { when: ['drama', 'voss'], bo: 3, cr: 10, why: 'An auteur on a prestige drama' },
  { when: ['drama', 'calder'], bo: 5, cr: 9, why: 'An Oscar winner in a prestige drama' },
  { when: ['drama', 'nov'], bo: 6, cr: 6, why: 'A prestige drama in awards season' },
  { when: ['drama', 'town'], bo: 3, cr: 5, why: 'A small-town drama' },
  { when: ['drama', 'reunion'], bo: 3, cr: 4, why: 'An ensemble reunion drama' },
  { when: ['drama', 'tent'], bo: -12, cr: -6, why: 'Tentpole money on a drama' },
  { when: ['drama', 'tanner'], bo: -5, cr: -8, why: 'A hitmaker on a quiet drama' },
  { when: ['mercer', 'tanner'], bo: 8, cr: -3, why: 'Star and hitmaker: a four-quadrant push' },
  { when: ['calder', 'voss'], bo: 0, cr: 9, why: 'A prestige lead with an auteur' },
  { when: ['mercer', 'voss'], bo: -6, cr: 4, why: 'An action star in an art film' },
  { when: ['park', 'quinn'], bo: 3, cr: 4, why: 'A newcomer carried by a scene stealer' },
  { when: ['vega', 'jul'], bo: 4, cr: 0, why: 'A pop star’s summer movie' },
  { when: ['holt', 'bell'], bo: 3, cr: 2, why: 'Two comedians riffing' },
  { when: ['mercer', 'marlowe'], bo: 4, cr: 2, why: 'A star hero against a great villain' },
];

export interface Deck { seed: string; cap: number; slots: Array<Slot & { cards: Card[] }> }
export interface Score { gross: number; critics: number; spent: number; lines: Array<{ why: string; amt: number }> }
export interface Cut extends Score { cards: Card[] }

/** Score a film: one card per slot, in slot order (missing slots are skipped). Opening in $M, critics 8 to 99. */
export function score(cards: ReadonlyArray<Card | null | undefined>): Score {
  const ids = new Set(cards.filter(Boolean).map((c) => c!.id));
  let bo = 0, cr = 0;
  const lines: Score['lines'] = [];
  cards.forEach((c, i) => {
    if (!c) return;
    bo += c.bo; cr += c.cr;
    if (c.bo) lines.push({ why: i === 0 ? `Genre baseline: ${c.label}` : `${SLOTS[i].label}: ${c.label}`, amt: c.bo * SCALE });
  });
  for (const r of CHEMISTRY) if (r.when.every((w) => ids.has(w))) { bo += r.bo; cr += r.cr; if (r.bo) lines.push({ why: r.why, amt: r.bo * SCALE }); }
  return {
    gross: Math.max(10, Math.round(bo * SCALE)),
    critics: Math.max(8, Math.min(99, Math.round(cr))),
    spent: cards.reduce((a, c) => a + (c ? c.cost : 0), 0),
    lines: lines.sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt)),
  };
}

/** The perfect cut: the highest opening any film from this deck makes under the cap (better critics score breaks ties). */
export function perfectCut(deck: Deck): Cut {
  let best: Cut | null = null;
  const acc: Card[] = [];
  const walk = (i: number) => {
    if (i === deck.slots.length) {
      const sc = score(acc);
      if (sc.spent <= deck.cap && (!best || sc.gross > best.gross || (sc.gross === best.gross && sc.critics > best.critics))) best = { ...sc, cards: acc.slice() };
      return;
    }
    for (const c of deck.slots[i].cards) { acc.push(c); walk(i + 1); acc.pop(); }
  };
  walk(0);
  return best!;
}

export const capFor = (level: Level) => ({ easy: 140, medium: 120, cinephile: 100 }[level]);
/** The share of the perfect cut that counts as a win for the streak. */
export const winPctFor = (level: Level) => ({ easy: 75, medium: 90, cinephile: 97 }[level]);

function draw(seed: string, level: Level): Deck {
  const r = rng(hash(seed));
  const pick = (pool: Card[], n: number) => {
    const a = pool.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, n);
  };
  return { seed, cap: capFor(level), slots: SLOTS.map((s) => ({ ...s, cards: pick(POOLS[s.key], 3) })) };
}

/**
 * A deck worth playing: taking the best-scoring card in every slot must not fit under the cap, so the perfect cut takes a
 * trade-off rather than just the biggest card each time. Redraws with a suffixed seed until it holds (a handful of tries).
 */
export function makeDeck(seed: string, level: Level): Deck {
  for (let t = 0; t < 40; t++) {
    const deck = draw(t ? `${seed}#${t}` : seed, level);
    const greedy = deck.slots.map((s) => s.cards.slice().sort((a, b) => b.bo - a.bo || a.cost - b.cost)[0]);
    if (score(greedy).spent > deck.cap) return { ...deck, seed };
  }
  return { ...draw(seed, level), seed };
}
export const dailyDeck = (day: string, level: Level) => makeDeck(seedFor(`writers:${day}`, level), level);

const GRADES: ReadonlyArray<[number, string]> = [[100, 'The Perfect Cut'], [90, 'Director’s Cut'], [75, 'Theatrical Cut'], [55, 'Rough Cut'], [0, 'Straight to Streaming']];
export function grade(gross: number, best: number): { pct: number; name: string; perfect: boolean } {
  const pct = Math.min(100, Math.round((gross / best) * 100));
  return { pct, name: GRADES.find(([min]) => pct >= min)![1], perfect: gross >= best };
}

/** A box-office verdict from the return on spend and the critics score. */
export function verdict(s: Score): string {
  const roi = s.gross / Math.max(1, s.spent);
  if (roi >= 3.6) return s.critics >= 85 ? 'A hit and a contender' : 'Box-office hit';
  if (s.critics >= 85) return 'Critics’ darling';
  return roi < 1.8 ? 'Flop' : 'Solid opener';
}

export const filmTitle = (cards: ReadonlyArray<Card | null | undefined>) => cards[7]?.title ?? 'Untitled project';

export function writersShare(day: string, tag: string, cards: ReadonlyArray<Card>, s: Score, best: number): string {
  const g = grade(s.gross, best);
  const bar = '🟨'.repeat(Math.round(g.pct / 20)) + '⬛'.repeat(5 - Math.round(g.pct / 20));
  return `Studio Head · Writers Room${tag} · ${day}\n${filmTitle(cards)}: $${s.gross}M of $${best}M (${g.pct}%) · ${s.critics}% critics\n${bar} ${g.name}`;
}
