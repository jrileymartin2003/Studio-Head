'use client';
import type { Movie } from '../lib/types';
import { imageUrl } from '../lib/tmdb';
import { catLabel } from './format';

function hue(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 360;
}

/** 2:3 poster. Real artwork when we have it; otherwise typographic art generated from the title. `className` sets the width. */
export function Poster({ title, posterPath, year, className = 'w-8' }: { title: string; posterPath?: string | null; year?: string; className?: string }) {
  const url = imageUrl(posterPath ?? null, 'w342');
  const h = hue(title);
  return (
    <div className={`poster-in shrink-0 relative overflow-hidden aspect-[2/3] [container-type:inline-size] bg-panel2 ${className}`} aria-hidden="true"
      style={url ? undefined : { background: `hsl(${h} 30% 28%)` }}>
      {url ? <img src={url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : (
        <>
          {year && <span className="absolute top-[6%] left-[8%] num text-white/70" style={{ fontSize: '8cqw' }}>{year}</span>}
          <span className="absolute left-[8%] right-[8%] bottom-[7%] hd text-white break-words" style={{ fontSize: '17cqw', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{title}</span>
        </>
      )}
    </div>
  );
}

// Genres are captions, not colour codes: one printed treatment, a hairline box.
const CAT_CLS: Record<string, string> = { Other: 'border border-line !text-ink' };
export function Chip({ cat }: { cat: string }) {
  return <span className={`inline-block px-1.5 py-px label whitespace-nowrap ${CAT_CLS[cat] ?? CAT_CLS.Other}`}>{catLabel(cat)}</span>;
}

const FLAG_TEXT: Record<string, string> = { postponed: 'IR · postponed', tbd: 'IR · date TBD', cancelled: 'IR · cancelled', out_of_season: 'IR · after season' };
export const isFlagged = (m: Pick<Movie, 'releaseStatus'> | null | undefined) => !!m && m.releaseStatus in FLAG_TEXT;
export function IrBadge({ movie }: { movie: Pick<Movie, 'releaseStatus'> | null | undefined }) {
  if (!movie || !isFlagged(movie)) return null;
  return <span className="inline-block px-1.5 py-px label whitespace-nowrap bg-bad !text-white">{FLAG_TEXT[movie.releaseStatus]}</span>;
}

export function Btn({ kind, small, full, disabled, onClick, children }: { kind?: 'gold'; small?: boolean; full?: boolean; disabled?: boolean; onClick?: () => void; children: React.ReactNode }) {
  const base = 'press rounded-full px-4 py-1.5 font-cond font-semibold uppercase tracking-[.1em] text-[15px] border disabled:opacity-40 disabled:cursor-not-allowed ';
  const cls = kind === 'gold' ? 'bg-gold text-[color:var(--on-gold)] border-gold hover:bg-ink hover:border-ink hover:text-bg' : 'bg-transparent border-ink/30 text-ink hover:border-ink';
  return <button type="button" className={base + cls + (small ? ' !py-1 !px-3 !text-[13px]' : '') + (full ? ' w-full' : '')} disabled={disabled} onClick={onClick}>{children}</button>;
}

export const leadOf = (m: Movie | null) => m?.cast.find((c) => c.character !== 'Director')?.name ?? '';
export const directorOf = (m: Movie | null) => m?.cast.find((c) => c.character === 'Director')?.name ?? '';

/** A drawn close/remove mark, same stroke as the rest of the icon set. */
export function XMark({ className = 'size-4' }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
}
