// Poster Zoom: a tight crop of a poster that zooms out after every miss.
import { poolFor, type Entry } from './facts';
import { seedFor, type Level } from './level';
import { hash, rng } from './daily';

export const ZOOMS = [7, 4.5, 3, 1.9, 1]; // medium: scale for guess 1..5; the last guess shows the whole poster
const ZOOM_STEPS: Record<Level, number[]> = { easy: [5, 3.5, 2.5, 1.7, 1], medium: ZOOMS, cinephile: [10, 6.5, 4, 2.4, 1] };
export const zoomsFor = (level: Level = 'medium'): number[] => ZOOM_STEPS[level];
export const MAX_ZOOM_GUESSES = ZOOMS.length;
export interface ZoomRound { film: Entry; fx: number; fy: number }

/** The film, and the point on the poster the crop is centred on (kept away from the edges so it shows something). */
export function zoomRound(seed: string, level: Level = 'medium'): ZoomRound {
  const r = rng(hash(seedFor(`zoom:${seed}`, level)));
  const pool = poolFor(level);
  const film = pool[Math.floor(r() * pool.length)];
  return { film, fx: 25 + Math.round(r() * 50), fy: 20 + Math.round(r() * 55) };
}
export const dailyZoom = (key: string, level: Level = 'medium') => zoomRound(`daily:${key}`, level);
export const zoomShare = (won: boolean, guesses: number, key: string, tag = '') =>
  `Studio Head · Poster Zoom${tag} · ${key}\n${'🔍'.repeat(Math.max(0, won ? guesses - 1 : guesses))}${won ? '🎯' : '💥'} ${won ? `${guesses}/${MAX_ZOOM_GUESSES}` : `X/${MAX_ZOOM_GUESSES}`}`;
