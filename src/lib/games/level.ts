// Difficulty for the Daily Matinee. Medium is the default and keeps the original game ids and logs, so nothing already played is lost.
export type Level = 'easy' | 'medium' | 'cinephile';
export const LEVELS: ReadonlyArray<{ id: Level; name: string; blurb: string }> = [
  { id: 'easy', name: 'Easy', blurb: 'Big blockbusters and A-list stars. Short routes, generous guesses.' },
  { id: 'medium', name: 'Medium', blurb: 'Well-known actors and films. Two to three moves.' },
  { id: 'cinephile', name: 'Cinephile', blurb: 'Character actors, deep cuts and long routes. Fewer guesses.' },
];
export const isLevel = (x: unknown): x is Level => x === 'easy' || x === 'medium' || x === 'cinephile';
/** Each level keeps its own daily result and streak. Medium uses the plain game name. */
export const logName = (game: string, level: Level): string => (level === 'medium' ? game : `${game}-${level}`);
/** Seeds: medium keeps the original seed so existing dailies do not change. */
export const seedFor = (seed: string, level: Level): string => (level === 'medium' ? seed : `${seed}:${level}`);
export const levelName = (level: Level): string => LEVELS.find((l) => l.id === level)!.name;
/** Share-text suffix: nothing for medium. */
export const levelTag = (level: Level): string => (level === 'medium' ? '' : ` · ${levelName(level)}`);
