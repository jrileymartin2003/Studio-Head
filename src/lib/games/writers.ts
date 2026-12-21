// Writers Room: build a film from a daily deck of cards (one per slot) under a budget cap, and see what it opens to.
// Every day has one best possible film for its deck, the perfect cut; the goal is to find it in one take. Pure and seeded.
// The talent cards are real actors and filmmakers, described only by plain public facts (two films they are known for). Their
// fees, opening values and pairings are game numbers, not real salaries, forecasts or claims about them. Each level has its own
// talent pool and rules: Easy shows what pairs with what and lets you change picks; Medium locks each pick; Cinephile also
// hides the running total, uses awkward fees and a cap you must add up to yourself, and leans on real working relationships.
import { hash, rng } from './daily';
import { seedFor, type Level } from './level';

export interface Card {
  id: string; label: string; sub: string; cost: number; bo: number; cr: number; tag: string; title?: string;
  /** Talent: two films they are known for. */
  known?: string;
  /** Chemistry with other cards by id: [bo, cr] points when both are in the film. Set on one side of a pair only. */
  pairs?: Record<string, [number, number]>;
}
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

const GENERIC: Record<'genre' | 'setting' | 'month' | 'scale' | 'hook', Card[]> = {
  genre: [
    { id: 'horror', label: 'Horror', sub: 'Cheap to make, loyal crowd, critics are a coin flip.', cost: 0, bo: 22, cr: 58, tag: 'BASE $66M' },
    { id: 'scifi', label: 'Sci-fi epic', sub: 'Huge ceiling, huge bill. Lives or dies on scale.', cost: 0, bo: 34, cr: 64, tag: 'BASE $102M' },
    { id: 'romcom', label: 'Rom-com', sub: 'Modest openings, long legs, date-night money.', cost: 0, bo: 14, cr: 66, tag: 'BASE $42M' },
    { id: 'action', label: 'Action', sub: 'Travels everywhere. Stars and stunts sell it.', cost: 0, bo: 28, cr: 55, tag: 'BASE $84M' },
    { id: 'animation', label: 'Animation', sub: 'Families turn out in force. Timing is everything.', cost: 0, bo: 30, cr: 72, tag: 'BASE $90M' },
    { id: 'drama', label: 'Prestige drama', sub: 'Small openings, big reviews, awards chatter.', cost: 0, bo: 10, cr: 80, tag: 'BASE $30M' },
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


// ---------- talent ----------
type P = [id: string, label: string, known: string, sub: string, tag: string, cost: number, bo: number, cr: number, pairs?: Record<string, [number, number]>];
const card = ([id, label, known, sub, tag, cost, bo, cr, pairs]: P): Card => ({ id, label, known, sub, tag, cost, bo, cr, pairs });

const LEADS: Record<string, P> = {
  cruise: ['cruise', 'Tom Cruise', 'Top Gun: Maverick · Mission: Impossible', 'Action lead who does his own stunts.', 'ACTION STAR', 44, 17, 2, { action: [8, 2], jul: [3, 0], mcquarrie: [6, 3] }],
  zendaya: ['zendaya', 'Zendaya', 'Dune · Challengers', 'Young star with a huge following.', 'STAR', 24, 14, 4, { scifi: [5, 2], villeneuve: [5, 3], guadagnino: [4, 4] }],
  gosling: ['gosling', 'Ryan Gosling', 'La La Land · Barbie', 'Leading man for comedy, romance and sci-fi.', 'LEADING MAN', 30, 15, 5, { romcom: [5, 3], scifi: [4, 3], chazelle: [6, 5], villeneuve: [4, 4], gerwig: [5, 3] }],
  curtis: ['curtis', 'Jamie Lee Curtis', 'Halloween · Everything Everywhere All at Once', 'Horror icon and Oscar winner.', 'HORROR ICON', 12, 7, 5, { horror: [7, 3], oct: [3, 0], daniels: [3, 5] }],
  black: ['black', 'Jack Black', 'School of Rock · Kung Fu Panda', 'Comedy star and a famous animated voice.', 'COMEDY · VOICE', 20, 13, 2, { animation: [8, 4], romcom: [4, 1] }],
  reeves: ['reeves', 'Keanu Reeves', 'John Wick · The Matrix', 'Action and sci-fi leading man.', 'ACTION STAR', 32, 16, 3, { action: [8, 2], scifi: [5, 2], stahelski: [7, 3] }],
  hanks: ['hanks', 'Tom Hanks', 'Toy Story · Forrest Gump', 'Two-time Oscar winner and a beloved voice.', 'PRESTIGE · VOICE', 35, 15, 8, { animation: [7, 4], drama: [5, 5] }],
  davis: ['davis', 'Viola Davis', 'Fences · The Woman King', 'Oscar, Emmy and Tony winner.', 'PRESTIGE', 16, 7, 12, { drama: [7, 6], bigelow: [3, 4] }],
  pugh: ['pugh', 'Florence Pugh', 'Midsommar · Little Women', 'Acclaimed lead in horror and drama.', 'RISING STAR', 18, 9, 9, { horror: [5, 3], drama: [5, 4], aster: [6, 6], gerwig: [5, 4] }],
  taylorjoy: ['taylorjoy', 'Anya Taylor-Joy', 'The Witch · Furiosa', 'Genre lead with arthouse credibility.', 'RISING STAR', 15, 8, 7, { horror: [5, 3], action: [4, 2], eggers: [6, 6], miller: [5, 4] }],
  collette: ['collette', 'Toni Collette', 'Hereditary · Little Miss Sunshine', 'Character lead across horror and comedy.', '', 9, 5, 10, { horror: [5, 4], drama: [3, 4], aster: [7, 7] }],
  mescal: ['mescal', 'Paul Mescal', 'Aftersun · Gladiator II', 'Irish lead in drama and epics.', '', 14, 7, 9, { drama: [6, 6], action: [3, 1] }],
  goth: ['goth', 'Mia Goth', 'Pearl · X', 'Horror lead and co-writer.', '', 7, 5, 8, { horror: [6, 4], west: [8, 7] }],
  yeun: ['yeun', 'Steven Yeun', 'Minari · Nope', 'Lead in drama and genre film.', '', 11, 6, 9, { drama: [5, 5], horror: [3, 2], peele: [6, 5] }],
  yeoh: ['yeoh', 'Michelle Yeoh', 'Everything Everywhere All at Once · Crouching Tiger, Hidden Dragon', 'Action legend and Oscar winner.', '', 20, 11, 8, { action: [7, 3], drama: [3, 4], daniels: [8, 9] }],
  keoghan: ['keoghan', 'Barry Keoghan', 'Saltburn · The Banshees of Inisherin', 'Irish character lead.', '', 10, 6, 8, { drama: [5, 5], horror: [3, 3] }],
};
const SUPPORTS: Record<string, P> = {
  jackson: ['jackson', 'Samuel L. Jackson', 'Pulp Fiction · The Avengers', 'Scene-stealer in action and crime.', 'ACTION · CRIME', 14, 7, 3, { action: [5, 2], scifi: [3, 1] }],
  mccarthy: ['mccarthy', 'Melissa McCarthy', 'Bridesmaids · Spy', 'Comedy star.', 'COMEDY', 12, 7, 2, { romcom: [6, 3], horror: [-4, -4] }],
  ortega: ['ortega', 'Jenna Ortega', 'Wednesday · Scream', 'Young star of horror and dark comedy.', 'HORROR', 10, 7, 3, { horror: [6, 3], oct: [2, 0], west: [4, 4] }],
  pascal: ['pascal', 'Pedro Pascal', 'The Last of Us · The Mandalorian', 'Genre favorite in sci-fi and action.', 'SCI-FI · ACTION', 18, 9, 4, { scifi: [5, 2], action: [4, 1] }],
  hader: ['hader', 'Bill Hader', 'Barry · Inside Out', 'Comedian and voice actor.', 'COMEDY · VOICE', 9, 5, 4, { romcom: [4, 2], animation: [4, 3], docter: [4, 4] }],
  spencer: ['spencer', 'Octavia Spencer', 'The Help · Hidden Figures', 'Oscar-winning character actor.', 'DRAMA', 8, 4, 6, { drama: [5, 5] }],
  dafoe: ['dafoe', 'Willem Dafoe', 'The Lighthouse · Spider-Man', 'Character actor in horror, art film and blockbusters.', 'CHARACTER', 9, 4, 7, { horror: [5, 4], drama: [4, 4], eggers: [6, 7] }],
  quan: ['quan', 'Ke Huy Quan', 'Everything Everywhere All at Once · Indiana Jones and the Temple of Doom', 'Oscar winner with action chops.', 'CHARACTER', 6, 4, 6, { action: [4, 2], daniels: [6, 7] }],
  chau: ['chau', 'Hong Chau', 'The Whale · The Menu', 'Character actor in drama and satire.', '', 7, 3, 8, { drama: [5, 5], horror: [2, 2] }],
  henry: ['henry', 'Brian Tyree Henry', 'If Beale Street Could Talk · Bullet Train', 'Character actor across drama and action.', '', 8, 4, 6, { drama: [4, 4], action: [4, 2] }],
  turturro: ['turturro', 'John Turturro', 'Barton Fink · The Big Lebowski', 'Character actor of the Coen brothers films.', '', 6, 3, 6, { drama: [4, 4], romcom: [2, 2] }],
};
const DIRECTORS: Record<string, P> = {
  nolan: ['nolan', 'Christopher Nolan', 'Inception · Oppenheimer', 'Large-format spectacle, puzzle plots.', 'SCI-FI · EPIC', 22, 14, 8, { scifi: [9, 4], drama: [4, 4], tent: [4, 2], jul: [3, 0] }],
  villeneuve: ['villeneuve', 'Denis Villeneuve', 'Dune · Arrival', 'Big, serious science fiction.', 'SCI-FI', 18, 10, 9, { scifi: [8, 5], space: [3, 2] }],
  peele: ['peele', 'Jordan Peele', 'Get Out · Nope', 'Horror with a hook.', 'HORROR', 12, 9, 9, { horror: [9, 5], oct: [2, 0] }],
  gerwig: ['gerwig', 'Greta Gerwig', 'Barbie · Little Women', 'Comedy and drama with heart.', 'COMEDY · DRAMA', 14, 9, 9, { romcom: [5, 4], drama: [6, 5] }],
  stahelski: ['stahelski', 'Chad Stahelski', 'John Wick', 'Former stuntman; action director.', 'ACTION', 10, 8, 2, { action: [9, 3] }],
  mcquarrie: ['mcquarrie', 'Christopher McQuarrie', 'Mission: Impossible – Fallout · Jack Reacher', 'Writer-director of action thrillers.', 'ACTION', 12, 9, 4, { action: [7, 3] }],
  docter: ['docter', 'Pete Docter', 'Up · Inside Out', 'Animation director with two Oscars.', 'ANIMATION', 12, 9, 10, { animation: [10, 6], dec: [2, 0] }],
  rcurtis: ['rcurtis', 'Richard Curtis', 'Love Actually · About Time', 'Writer-director of romantic comedies.', 'ROMANCE', 9, 6, 5, { romcom: [8, 4], dec: [3, 1], paris: [2, 1] }],
  bigelow: ['bigelow', 'Kathryn Bigelow', 'The Hurt Locker · Zero Dark Thirty', 'Oscar-winning director of tense drama.', 'DRAMA · ACTION', 12, 5, 10, { drama: [5, 5], action: [5, 3] }],
  aster: ['aster', 'Ari Aster', 'Hereditary · Midsommar', 'Slow-burn horror.', 'HORROR', 8, 4, 11, { horror: [7, 5], lean: [3, 1] }],
  eggers: ['eggers', 'Robert Eggers', 'The Witch · The Lighthouse', '', '', 9, 4, 11, { horror: [7, 6], town: [2, 2], cabin: [3, 2] }],
  daniels: ['daniels', 'Daniels', 'Everything Everywhere All at Once · Swiss Army Man', '', '', 10, 5, 12, { action: [4, 4], scifi: [4, 5], swap: [3, 3] }],
  west: ['west', 'Ti West', 'X · Pearl', '', '', 5, 4, 8, { horror: [7, 4], lean: [4, 1], cabin: [3, 1] }],
  sciamma: ['sciamma', 'Céline Sciamma', 'Portrait of a Lady on Fire · Petite Maman', '', '', 6, 2, 14, { drama: [6, 7], romcom: [2, 4] }],
  guadagnino: ['guadagnino', 'Luca Guadagnino', 'Call Me by Your Name · Challengers', '', '', 10, 5, 10, { drama: [5, 5], romcom: [4, 4], paris: [2, 2] }],
  miller: ['miller', 'George Miller', 'Mad Max: Fury Road · Happy Feet', '', '', 16, 11, 9, { action: [9, 4], animation: [5, 3] }],
  chazelle: ['chazelle', 'Damien Chazelle', 'Whiplash · La La Land', '', '', 12, 6, 11, { drama: [5, 5], romcom: [5, 4] }],
};

/** Talent pools by level: household names on Easy, more acclaimed and less obvious names on Cinephile. */
const TALENT: Record<Level, Record<'lead' | 'support' | 'director', P[]>> = (() => {
  const pick = (from: Record<string, P>, ids: string[]) => ids.map((i) => from[i]);
  return {
    easy: {
      lead: pick(LEADS, ['cruise', 'zendaya', 'gosling', 'curtis', 'black', 'reeves', 'hanks', 'davis']),
      support: pick(SUPPORTS, ['jackson', 'mccarthy', 'ortega', 'pascal', 'hader', 'spencer']),
      director: pick(DIRECTORS, ['nolan', 'peele', 'gerwig', 'stahelski', 'docter', 'rcurtis', 'mcquarrie']),
    },
    medium: {
      lead: pick(LEADS, ['cruise', 'zendaya', 'gosling', 'curtis', 'black', 'reeves', 'hanks', 'davis', 'pugh', 'taylorjoy']),
      support: pick(SUPPORTS, ['jackson', 'mccarthy', 'ortega', 'pascal', 'hader', 'spencer', 'dafoe', 'quan']),
      director: pick(DIRECTORS, ['nolan', 'villeneuve', 'peele', 'gerwig', 'stahelski', 'docter', 'rcurtis', 'mcquarrie', 'aster', 'bigelow']),
    },
    cinephile: {
      lead: pick(LEADS, ['collette', 'mescal', 'goth', 'yeun', 'yeoh', 'keoghan', 'pugh', 'taylorjoy']),
      support: pick(SUPPORTS, ['dafoe', 'quan', 'chau', 'henry', 'turturro', 'ortega']),
      director: pick(DIRECTORS, ['eggers', 'daniels', 'west', 'sciamma', 'guadagnino', 'miller', 'chazelle', 'aster', 'villeneuve']),
    },
  };
})();

const poolFor = (key: SlotKey, level: Level): Card[] =>
  key === 'lead' || key === 'support' || key === 'director' ? TALENT[level][key].map(card) : GENERIC[key];

/** Every card that can appear, by id (for naming pairings in the breakdown). */
const ALL: Map<string, Card> = new Map([
  ...Object.values(GENERIC).flat(), ...[LEADS, SUPPORTS, DIRECTORS].flatMap((g) => Object.values(g).map(card)),
].map((c) => [c.id, c]));
const isTalent = (id: string) => id in LEADS || id in SUPPORTS || id in DIRECTORS;
const isGenre = (id: string) => GENERIC.genre.some((c) => c.id === id);
const GENRE_NOUN: Record<string, string> = { horror: 'a horror film', scifi: 'a sci-fi epic', romcom: 'a rom-com', action: 'an action film', animation: 'an animated film', drama: 'a prestige drama' };
function pairWhy(a: Card, b: Card): string {
  if (isGenre(b.id)) return `${a.label} ${a.id in DIRECTORS ? 'directing' : 'in'} ${GENRE_NOUN[b.id]}`;
  if (isTalent(b.id)) return `${a.label} and ${b.label} together`;
  return `${a.label} with ${b.label.charAt(0).toLowerCase()}${b.label.slice(1)}`;
}
/** The pairings a card has with the other cards in a deck, as plain labels (Easy shows these as hints). */
export function pairsInDeck(c: Card, deck: Deck): string[] {
  const here = new Map(deck.slots.flatMap((s) => s.cards).map((x) => [x.id, x]));
  const out = new Set<string>();
  for (const [id, [bo, cr]] of Object.entries(c.pairs ?? {})) if (bo + cr > 0 && here.has(id)) out.add(here.get(id)!.label);
  for (const other of here.values()) { const v = other.pairs?.[c.id]; if (v && v[0] + v[1] > 0) out.add(other.label); }
  for (const r of CHEMISTRY) if (r.when.includes(c.id) && r.bo + r.cr > 0) for (const w of r.when) if (w !== c.id && here.has(w)) out.add(here.get(w)!.label);
  return [...out];
}

/** Chemistry between genre, setting, release and scale cards: when every id in `when` is in the film, add bo and cr. */
export const CHEMISTRY: ReadonlyArray<{ when: string[]; bo: number; cr: number; why: string }> = [
  { when: ['horror', 'cabin'], bo: 7, cr: 4, why: 'Horror in a remote cabin' },
  { when: ['horror', 'oct'], bo: 9, cr: 0, why: 'Horror in October' },
  { when: ['horror', 'tent'], bo: -11, cr: -4, why: 'Tentpole money on a horror film' },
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
  { when: ['romcom', 'swap'], bo: 4, cr: 2, why: 'A body-swap hook on a rom-com' },
  { when: ['romcom', 'tent'], bo: -8, cr: -2, why: 'Tentpole money on a rom-com' },
  { when: ['romcom', 'reunion'], bo: 4, cr: 3, why: 'A reunion hook on a rom-com' },
  { when: ['action', 'revenge'], bo: 6, cr: 1, why: 'A revenge hook on an action film' },
  { when: ['action', 'vegas'], bo: 5, cr: 1, why: 'Action against the clock in Vegas' },
  { when: ['action', 'may'], bo: 6, cr: 0, why: 'Action to open the summer' },
  { when: ['action', 'jul'], bo: 6, cr: 0, why: 'Action in July' },
  { when: ['action', 'heist'], bo: 5, cr: 1, why: 'A heist hook on an action film' },
  { when: ['animation', 'toy'], bo: 8, cr: 5, why: 'A toy’s adventure for families' },
  { when: ['animation', 'dec'], bo: 10, cr: 0, why: 'Animation for the holidays' },
  { when: ['animation', 'jul'], bo: 6, cr: 0, why: 'Animation in the summer holidays' },
  { when: ['animation', 'kingdom'], bo: 6, cr: 3, why: 'Animation in a fantasy world' },
  { when: ['drama', 'nov'], bo: 6, cr: 6, why: 'A prestige drama in awards season' },
  { when: ['drama', 'town'], bo: 3, cr: 5, why: 'A small-town drama' },
  { when: ['drama', 'reunion'], bo: 3, cr: 4, why: 'An ensemble reunion drama' },
  { when: ['drama', 'tent'], bo: -12, cr: -6, why: 'Tentpole money on a drama' },
];

export interface Rules { canChange: boolean; showTotal: boolean; showPairs: boolean; showTags: boolean; overCapIsZero: boolean }
export const RULES: Record<Level, Rules> = {
  easy: { canChange: true, showTotal: true, showPairs: true, showTags: true, overCapIsZero: false },
  medium: { canChange: false, showTotal: true, showPairs: false, showTags: true, overCapIsZero: false },
  cinephile: { canChange: false, showTotal: false, showPairs: false, showTags: false, overCapIsZero: true },
};
export interface Deck { seed: string; level: Level; cap: number; slots: Array<Slot & { cards: Card[] }> }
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
  for (const c of cards) {
    if (!c?.pairs) continue;
    for (const [id, [pb, pc]] of Object.entries(c.pairs)) {
      if (!ids.has(id)) continue;
      bo += pb; cr += pc;
      if (pb) lines.push({ why: pairWhy(c, ALL.get(id) ?? cards.find((x) => x?.id === id)!), amt: pb * SCALE });
    }
  }
  return {
    gross: Math.max(10, Math.round(bo * SCALE)),
    critics: Math.max(8, Math.min(99, Math.round(cr))),
    spent: Math.round(cards.reduce((a, c) => a + (c ? c.cost : 0), 0) * 10) / 10,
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

export const capFor = (level: Level) => ({ easy: 150, medium: 120, cinephile: 100 }[level]);
/** The share of the perfect cut that counts as a win for the streak. */
export const winPctFor = (level: Level) => ({ easy: 75, medium: 90, cinephile: 97 }[level]);

function draw(seed: string, level: Level): Deck {
  const r = rng(hash(seed));
  const pick = (pool: Card[], n: number) => {
    const a = pool.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, n);
  };
  // Cinephile: awkward fees (to the tenth of a million) and a cap that is not a round number, so the sums take real arithmetic.
  const odd = level === 'cinephile';
  const fee = (c: Card) => (odd && c.cost ? { ...c, cost: Math.round(c.cost * (0.82 + 0.36 * r()) * 10) / 10 } : c);
  const cap = odd ? Math.round((capFor(level) - 9 + 12 * r()) * 2) / 2 : capFor(level);
  return { seed, level, cap, slots: SLOTS.map((s) => ({ ...s, cards: pick(poolFor(s.key, level), 3).map(fee) })) };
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
