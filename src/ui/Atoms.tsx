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
    <div className={`shrink-0 relative overflow-hidden rounded-[4px] aspect-[2/3] [container-type:inline-size] ${className}`} aria-hidden="true"
      style={url ? undefined : { background: `linear-gradient(165deg, hsl(${h} 38% 26%) 0%, hsl(${(h + 40) % 360} 42% 11%) 100%)` }}>
      {url ? <img src={url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : (
        <>
          <div className="absolute inset-[5%] rounded-[2px] border border-white/10" />
          {year && <span className="absolute top-[7%] right-[10%] num text-white/45" style={{ fontSize: '8cqw' }}>{year}</span>}
          <span className="absolute left-[10%] right-[10%] bottom-[9%] font-display font-semibold text-white/95 leading-[1.02] break-words" style={{ fontSize: '15cqw', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{title}</span>
        </>
      )}
    </div>
  );
}

const CAT_CLS: Record<string, string> = {
  'Action & Adventure': 'text-gold bg-gold/10', Comedy: 'text-[#F2A07B] bg-[#F2A07B]/10', Drama: 'text-[#9cc9d9] bg-[#9cc9d9]/10',
  'Horror & Thriller': 'text-[#C79BE0] bg-[#C79BE0]/10', 'Sci-Fi & Fantasy': 'text-[#7FB8F5] bg-[#7FB8F5]/10', Other: 'text-mute bg-white/5',
};
export function Chip({ cat }: { cat: string }) {
  return <span className={`inline-block rounded-[4px] px-1.5 label whitespace-nowrap ${CAT_CLS[cat] ?? CAT_CLS.Other}`}>{catLabel(cat)}</span>;
}

const FLAG_TEXT: Record<string, string> = { postponed: 'IR · postponed', tbd: 'IR · date TBD', cancelled: 'IR · cancelled', out_of_season: 'IR · after season' };
export const isFlagged = (m: Pick<Movie, 'releaseStatus'> | null | undefined) => !!m && m.releaseStatus in FLAG_TEXT;
export function IrBadge({ movie }: { movie: Pick<Movie, 'releaseStatus'> | null | undefined }) {
  if (!movie || !isFlagged(movie)) return null;
  return <span className="inline-block rounded-[4px] px-1.5 label whitespace-nowrap bg-bad/15 !text-bad">{FLAG_TEXT[movie.releaseStatus]}</span>;
}

export function Btn({ kind, small, full, disabled, onClick, children }: { kind?: 'gold'; small?: boolean; full?: boolean; disabled?: boolean; onClick?: () => void; children: React.ReactNode }) {
  const base = 'rounded-md px-3 py-1.5 font-semibold text-sm border transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ';
  const cls = kind === 'gold' ? 'bg-gold text-[color:var(--on-gold)] border-gold hover:brightness-110' : 'bg-transparent border-line text-ink hover:border-mute';
  return <button type="button" className={base + cls + (small ? ' !py-1 !px-2.5 !text-xs' : '') + (full ? ' w-full' : '')} disabled={disabled} onClick={onClick}>{children}</button>;
}

export const leadOf = (m: Movie | null) => m?.cast.find((c) => c.character !== 'Director')?.name ?? '';
export const directorOf = (m: Movie | null) => m?.cast.find((c) => c.character === 'Director')?.name ?? '';
