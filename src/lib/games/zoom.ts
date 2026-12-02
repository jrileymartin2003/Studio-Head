// Poster Zoom: a tight crop of a poster that zooms out after every miss.
import { POPULAR_ENTRIES, type Entry } from './facts';
import { hash, rng } from './daily';

export const ZOOMS = [7, 4.5, 3, 1.9, 1]; // scale for guess 1..5; the last guess shows the whole poster
export const MAX_ZOOM_GUESSES = ZOOMS.length;
export interface ZoomRound { film: Entry; fx: number; fy: number }

/** The film, and the point on the poster the crop is centred on (kept away from the edges so it shows something). */
export function zoomRound(seed: string): ZoomRound {
  const r = rng(hash(`zoom:${seed}`));
  const film = POPULAR_ENTRIES[Math.floor(r() * POPULAR_ENTRIES.length)];
  return { film, fx: 25 + Math.round(r() * 50), fy: 20 + Math.round(r() * 55) };
}
export const dailyZoom = (key: string) => zoomRound(`daily:${key}`);
export const zoomShare = (won: boolean, guesses: number, key: string) =>
  `Studio Head · Poster Zoom · ${key}\n${'🔍'.repeat(Math.max(0, won ? guesses - 1 : guesses))}${won ? '🎯' : '💥'} ${won ? `${guesses}/${MAX_ZOOM_GUESSES}` : `X/${MAX_ZOOM_GUESSES}`}`;
