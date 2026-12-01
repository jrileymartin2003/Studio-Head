'use client';
import { useState } from 'react';

const STAR = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z';
function Glyph({ fill }: { fill: number }) {
  const svg = (cls: string, filled: boolean) => (
    <svg viewBox="0 0 24 24" className={`size-full ${cls}`} aria-hidden="true"><path d={STAR} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
  );
  return (
    <span className="absolute inset-0 pointer-events-none">
      <span className="absolute inset-0 text-line">{svg('', false)}</span>
      <span className="absolute inset-y-0 left-0 overflow-hidden text-gold" style={{ width: `${fill * 100}%` }}><span className="block size-9 sm:size-8">{svg('', true)}</span></span>
    </span>
  );
}

/** Half-star rating input: 10 radio buttons laid over five stars. Click the current value again to clear it. */
export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div role="radiogroup" aria-label="Your rating" className="inline-flex" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="relative inline-block size-9 sm:size-8">
          <Glyph fill={Math.max(0, Math.min(1, shown - (i - 1)))} />
          {[0.5, 1].map((h) => {
            const v = i - 1 + h;
            return <button key={h} type="button" role="radio" aria-checked={value === v} aria-label={`${v} stars`}
              onMouseEnter={() => setHover(v)} onFocus={() => setHover(v)} onBlur={() => setHover(0)} onClick={() => onChange(value === v ? 0 : v)}
              className={`absolute top-0 h-full w-1/2 ${h === 0.5 ? 'left-0' : 'right-0'} focus-visible:outline-none`} />;
          })}
        </span>
      ))}
    </div>
  );
}

export function StarText({ rating, className = '' }: { rating: number; className?: string }) {
  return <span className={`text-gold tracking-tight ${className}`} aria-label={`${rating} out of 5 stars`}>{'★'.repeat(Math.floor(rating))}{rating % 1 ? '½' : ''}</span>;
}
