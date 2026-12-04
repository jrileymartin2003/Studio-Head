// Facts for Guess Who and Box Office Blackjack. Hand-entered from memory: parent studio, approximate lifetime
// worldwide gross in $ millions (rounded), director and a one-word genre. Treat grosses as approximate.
import { FILMS, POPULAR_COUNT, type Facts, type Film, type Genre } from './films';
import type { Level } from './level';
export type { Facts, Genre };
const A: Genre = 'Action', C: Genre = 'Comedy', D: Genre = 'Drama', T: Genre = 'Thriller', H: Genre = 'Horror', S: Genre = 'Sci-Fi';
const WB = 'Warner Bros.', U = 'Universal', P = 'Paramount', DIS = 'Disney', FOX = '20th Century', SON = 'Sony', LG = 'Lionsgate', FOC = 'Focus', MIR = 'Miramax', SEA = 'Searchlight', MGM = 'MGM', WEI = 'Weinstein', ORI = 'Orion';

const RAW: Record<string, [string, number, string, Genre]> = {
  'The Dark Knight': [WB, 1006, 'Christopher Nolan', A], 'Batman Begins': [WB, 373, 'Christopher Nolan', A], 'Inception': [WB, 837, 'Christopher Nolan', S],
  'The Prestige': [WB, 110, 'Christopher Nolan', D], 'Oppenheimer': [U, 976, 'Christopher Nolan', D], 'Interstellar': [P, 773, 'Christopher Nolan', S], 'Dunkirk': [WB, 527, 'Christopher Nolan', A],
  'The Wolf of Wall Street': [P, 392, 'Martin Scorsese', C], 'Titanic': [FOX, 2264, 'James Cameron', D], 'Revolutionary Road': [P, 80, 'Sam Mendes', D],
  'Eternal Sunshine of the Spotless Mind': [FOC, 74, 'Michel Gondry', D], 'The Truman Show': [P, 264, 'Peter Weir', C],
  'Pulp Fiction': [MIR, 214, 'Quentin Tarantino', T], 'Kill Bill: Vol. 1': [MIR, 181, 'Quentin Tarantino', A], 'Django Unchained': [SON, 426, 'Quentin Tarantino', A],
  'Once Upon a Time in Hollywood': [SON, 377, 'Quentin Tarantino', D], 'Fight Club': [FOX, 101, 'David Fincher', D], 'Se7en': [WB, 327, 'David Fincher', T],
  "Ocean's Eleven": [WB, 451, 'Steven Soderbergh', C], 'Good Will Hunting': [MIR, 226, 'Gus Van Sant', D], 'The Departed': [WB, 291, 'Martin Scorsese', T],
  'The Shawshank Redemption': [SON, 29, 'Frank Darabont', D], 'Forrest Gump': [P, 678, 'Robert Zemeckis', D], 'Cast Away': [FOX, 429, 'Robert Zemeckis', D],
  'Saving Private Ryan': [P, 482, 'Steven Spielberg', D], 'Catch Me If You Can': [P, 352, 'Steven Spielberg', D], 'Toy Story': [DIS, 394, 'John Lasseter', C],
  'Apollo 13': [U, 355, 'Ron Howard', D], 'A Few Good Men': [SON, 243, 'Rob Reiner', D], 'Top Gun': [P, 357, 'Tony Scott', A], 'Jerry Maguire': [SON, 274, 'Cameron Crowe', C],
  'Rain Man': [MGM, 355, 'Barry Levinson', D], 'Mission: Impossible': [P, 458, 'Brian De Palma', A], 'Mission: Impossible – Fallout': [P, 792, 'Christopher McQuarrie', A],
  'Edge of Tomorrow': [WB, 370, 'Doug Liman', S], 'Man of Steel': [WB, 668, 'Zack Snyder', A], 'Gladiator': [U, 465, 'Ridley Scott', A], 'Les Misérables': [U, 442, 'Tom Hooper', D],
  'Joker': [WB, 1079, 'Todd Phillips', T], 'Her': [WB, 48, 'Spike Jonze', S], 'Lost in Translation': [FOC, 119, 'Sofia Coppola', D], 'Ghostbusters': [SON, 295, 'Ivan Reitman', C],
  'Alien': [FOX, 104, 'Ridley Scott', H], 'Avatar': [FOX, 2924, 'James Cameron', S], 'Guardians of the Galaxy': [DIS, 773, 'James Gunn', S], 'The Avengers': [DIS, 1520, 'Joss Whedon', A],
  'Avengers: Endgame': [DIS, 2799, 'Joe and Anthony Russo', A], 'Iron Man': [P, 585, 'Jon Favreau', A], 'Sherlock Holmes': [WB, 525, 'Guy Ritchie', A], 'Zodiac': [P, 85, 'David Fincher', T],
  'Brokeback Mountain': [FOC, 178, 'Ang Lee', D], 'Knives Out': [LG, 312, 'Rian Johnson', T], 'Skyfall': [SON, 1109, 'Sam Mendes', A], 'Casino Royale': [SON, 617, 'Martin Campbell', A],
  'No Time to Die': [MGM, 774, 'Cary Joji Fukunaga', A], 'Blade Runner 2049': [WB, 260, 'Denis Villeneuve', S], 'La La Land': [LG, 446, 'Damien Chazelle', D],
  'Crazy, Stupid, Love.': [WB, 143, 'Glenn Ficarra and John Requa', C], 'Barbie': [WB, 1446, 'Greta Gerwig', C], 'The Big Short': [P, 133, 'Adam McKay', D], 'The Notebook': [WB, 118, 'Nick Cassavetes', D],
  'Mean Girls': [P, 130, 'Mark Waters', C], 'Raiders of the Lost Ark': [P, 390, 'Steven Spielberg', A], 'Star Wars': [FOX, 775, 'George Lucas', S],
  'Star Wars: The Force Awakens': [DIS, 2071, 'J.J. Abrams', S], 'The Fugitive': [WB, 368, 'Andrew Davis', T], 'Men in Black': [SON, 589, 'Barry Sonnenfeld', S],
  'No Country for Old Men': [P, 171, 'Joel and Ethan Coen', T], 'Pirates of the Caribbean: The Curse of the Black Pearl': [DIS, 654, 'Gore Verbinski', A],
  'Edward Scissorhands': [FOX, 86, 'Tim Burton', S], 'Black Swan': [SEA, 331, 'Darren Aronofsky', T], 'Thor': [P, 449, 'Kenneth Branagh', A], 'Thor: Ragnarok': [DIS, 854, 'Taika Waititi', A],
  'Rush': [U, 98, 'Ron Howard', D], 'The Silence of the Lambs': [ORI, 273, 'Jonathan Demme', T], 'Taxi Driver': [SON, 28, 'Martin Scorsese', T], 'The Remains of the Day': [SON, 63, 'James Ivory', D],
  'Love Actually': [U, 247, 'Richard Curtis', C], 'Pride & Prejudice': [FOC, 121, 'Joe Wright', D], 'Notting Hill': [U, 364, 'Roger Michell', C], 'Pretty Woman': [DIS, 464, 'Garry Marshall', C],
  'Erin Brockovich': [U, 256, 'Steven Soderbergh', D], 'Little Women': [SON, 218, 'Greta Gerwig', D], 'Lady Bird': ['A24', 79, 'Greta Gerwig', C], 'Dune': [WB, 402, 'Denis Villeneuve', S],
  'Call Me by Your Name': [SON, 43, 'Luca Guadagnino', D], 'Spider-Man: No Way Home': [SON, 1922, 'Jon Watts', A], 'Doctor Strange': [DIS, 677, 'Scott Derrickson', A],
  'The Imitation Game': [WEI, 233, 'Morten Tyldum', D], '12 Years a Slave': [SEA, 188, 'Steve McQueen', D], 'Black Panther': [DIS, 1349, 'Ryan Coogler', A], 'Creed': [WB, 173, 'Ryan Coogler', D],
  'Rocky': [MGM, 225, 'John G. Avildsen', D], 'Predator': [FOX, 98, 'John McTiernan', A], 'The Terminator': [ORI, 78, 'James Cameron', S], 'Terminator 2: Judgment Day': [SON, 520, 'James Cameron', A],
  'Twins': [U, 216, 'Ivan Reitman', C], 'The Matrix': [WB, 467, 'The Wachowskis', S], 'John Wick': [LG, 88, 'Chad Stahelski', A], 'Speed': [FOX, 350, 'Jan de Bont', A],
  'Gravity': [WB, 723, 'Alfonso Cuarón', S], 'The Blind Side': [WB, 309, 'John Lee Hancock', D], 'Up in the Air': [P, 166, 'Jason Reitman', C], 'Pitch Perfect': [U, 115, 'Jason Moore', C],
  'Bridesmaids': [U, 289, 'Paul Feig', C], 'Spy': [FOX, 236, 'Paul Feig', C], 'Superbad': [SON, 170, 'Greg Mottola', C], 'Knocked Up': [U, 219, 'Judd Apatow', C],
  'Anchorman: The Legend of Ron Burgundy': [P, 90, 'Adam McKay', C], 'The 40-Year-Old Virgin': [U, 177, 'Judd Apatow', C], 'Elf': [WB, 223, 'Jon Favreau', C], 'Step Brothers': [SON, 128, 'Adam McKay', C],
  'Get Out': [U, 255, 'Jordan Peele', H], 'Us': [U, 256, 'Jordan Peele', H], 'Mad Max: Fury Road': [WB, 380, 'George Miller', A], 'The Revenant': [FOX, 533, 'Alejandro G. Iñárritu', D],
  'The Hunger Games': [LG, 694, 'Gary Ross', S], 'Silver Linings Playbook': [WEI, 236, 'David O. Russell', C], 'American Hustle': [SON, 251, 'David O. Russell', D], 'The Hangover': [WB, 469, 'Todd Phillips', C],
  'Goodfellas': [WB, 47, 'Martin Scorsese', D], 'The Godfather': [P, 250, 'Francis Ford Coppola', D], 'Heat': [WB, 187, 'Michael Mann', T], 'Scarface': [U, 66, 'Brian De Palma', D],
  'The Devil Wears Prada': [FOX, 327, 'David Frankel', C], 'Mamma Mia!': [U, 694, 'Phyllida Lloyd', C], 'Doubt': [MIR, 51, 'John Patrick Shanley', D], 'A Quiet Place': [P, 341, 'John Krasinski', H],
  'Sicario': [LG, 85, 'Denis Villeneuve', T], 'Logan': [FOX, 619, 'James Mangold', A], 'X-Men': [FOX, 296, 'Bryan Singer', A], 'The Lord of the Rings: The Fellowship of the Ring': [WB, 898, 'Peter Jackson', S],
  'Elizabeth': [U, 82, 'Shekhar Kapur', D], 'Blue Jasmine': [SON, 99, 'Woody Allen', D], 'Jurassic Park': [U, 1047, 'Steven Spielberg', S], 'Marriage Story': ['Netflix', 2, 'Noah Baumbach', D],
  'Ex Machina': ['A24', 37, 'Alex Garland', S], 'Poor Things': [SEA, 117, 'Yorgos Lanthimos', C], 'The Favourite': [SEA, 96, 'Yorgos Lanthimos', C], 'Die Hard': [FOX, 140, 'John McTiernan', A],
  'The Sixth Sense': [DIS, 673, 'M. Night Shyamalan', T], "Harry Potter and the Sorcerer's Stone": [WB, 1017, 'Chris Columbus', S],
};

export interface Entry extends Film, Facts {}
export const ENTRIES: Entry[] = FILMS.map((f) => {
  if (f.facts) return { ...f, ...f.facts };
  const r = RAW[f.title];
  if (!r) throw new Error(`facts missing for ${f.title}`);
  const genres = [...new Set([r[3], ...(f.more?.genres ?? [])])], directors = [...new Set([r[2], ...(f.more?.directors ?? [])])];
  return { ...f, studio: r[0], gross: r[1], director: r[2], genre: r[3], ...(genres.length > 1 ? { genres } : {}), ...(directors.length > 1 ? { directors } : {}) };
});
/** The famous end of ENTRIES (curated films first, then most-voted): used for secrets and Blackjack tables. */
export const POPULAR_ENTRIES: Entry[] = ENTRIES.slice(0, POPULAR_COUNT);
export const entryByTitle = (title: string) => ENTRIES.find((e) => e.title === title);
export const fmtGross = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${m}M`);

// Difficulty pools. Gross is the fame proxy: the biggest hits are the ones everybody has seen.
const byGross = [...POPULAR_ENTRIES].sort((a, b) => b.gross - a.gross || a.id - b.id);
/** The blockbusters: the top 40% of the popular list by gross (at least 40 films). */
export const STAR_ENTRIES: Entry[] = byGross.slice(0, Math.max(40, Math.ceil(byGross.length * 0.4)));
const starIds = new Set(STAR_ENTRIES.map((e) => e.id));
/** Deeper cuts: everything in the first 4,000 that is not a blockbuster. Falls back to all films when the list is tiny. */
export const DEEP_ENTRIES: Entry[] = (() => { const d = ENTRIES.slice(0, 4000).filter((e) => !starIds.has(e.id)); return d.length >= 30 ? d : ENTRIES; })();
export const poolFor = (level: Level): Entry[] => (level === 'easy' ? STAR_ENTRIES : level === 'cinephile' ? DEEP_ENTRIES : POPULAR_ENTRIES);
export const isStarFilm = (id: number): boolean => starIds.has(id);

// A film can have several genres and directors. Games accept any of them, not only the main one.
const WACH = ['Lana Wachowski', 'Lilly Wachowski'];
/** "Joel and Ethan Coen" is two people; "The Wachowskis" is two people. Lone names stay as they are. */
export function splitDirectors(name: string): string[] {
  if (/^the wachowskis$/i.test(name.trim())) return WACH;
  const parts = name.split(/\s+and\s+|\s*&\s*|\s*,\s*/).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return parts.length ? parts : [];
  const last = parts[parts.length - 1].split(/\s+/);
  return parts.map((x, i) => (i < parts.length - 1 && !x.includes(' ') && last.length > 1 ? `${x} ${last[last.length - 1]}` : x));
}
const dirCache = new WeakMap<Facts, string[]>();
/** Every director of a film, each as a separate name. */
export function directorsOf(e: Facts): string[] {
  let v = dirCache.get(e);
  if (!v) { v = [...new Set([e.director, ...(e.directors ?? [])].filter(Boolean).flatMap(splitDirectors))]; dirCache.set(e, v); }
  return v;
}
/** Every game genre of a film, main one first. */
export const genresOf = (e: Facts): Genre[] => [...new Set([e.genre, ...(e.genres ?? [])])];
const same = (a: string, b: string) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === b.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const hasGenre = (e: Facts, g: string): boolean => genresOf(e).includes(g as Genre);
export const hasDirector = (e: Facts, name: string): boolean => directorsOf(e).some((d) => same(d, name));
