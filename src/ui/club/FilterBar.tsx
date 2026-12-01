'use client';
import { useId, useMemo } from 'react';
import type { ClubMovie } from '../../lib/club';
import { facets, hasFilters, NO_FILTERS, type Filters } from '../../lib/clubFilters';

const box = 'rounded-md border border-line bg-panel2 px-2.5 py-1.5 text-sm min-w-0 w-full focus:border-gold outline-none';

/** Genre dropdown plus type-ahead boxes for actor, director and studio. Choices come from the films being filtered. */
export function FilterBar({ items, value, onChange, shown, noun, lookingUp }: { items: ClubMovie[]; value: Filters; onChange: (f: Filters) => void; shown: number; noun: string; lookingUp?: boolean }) {
  const id = useId();
  const f = useMemo(() => facets(items), [items]);
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const anyCredits = f.withCredits > 0;
  const field = (k: 'actor' | 'director' | 'studio', label: string, list: string[], ph: string) => (
    <label className="flex flex-col gap-1 min-w-0"><span className="label">{label}</span>
      <input list={`${id}-${k}`} value={value[k]} onChange={set(k)} placeholder={ph} autoComplete="off" className={box} />
      <datalist id={`${id}-${k}`}>{list.slice(0, 80).map((v) => <option key={v} value={v} />)}</datalist></label>
  );
  return (
    <section className="card p-3 flex flex-col gap-2.5" aria-label={`Filter ${noun}`}>
      <div className="grid gap-2.5 grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 min-w-0"><span className="label">Genre</span>
          <select value={value.genre} onChange={set('genre')} className={box}><option value="">All genres</option>{f.genres.map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
        {field('actor', 'Actor', f.actors, 'Any actor')}
        {field('director', 'Director', f.directors, 'Any director')}
        {field('studio', 'Studio', f.studios, 'Any studio')}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mute">
        <span className="num"><span className="text-ink font-semibold">{shown}</span> of {items.length} {noun}</span>
        {hasFilters(value) && <button type="button" onClick={() => onChange(NO_FILTERS)} className="font-semibold text-gold underline underline-offset-2">Clear filters</button>}
        {lookingUp && <span role="status">Looking up cast and studios…</span>}
        {!lookingUp && !anyCredits && items.length > 0 && <span>Actor and studio filters need TMDB credits. Add a TMDB token to .env.local and they fill in automatically.</span>}
        {!lookingUp && anyCredits && f.withCredits < items.length && <span>Cast and studio known for {f.withCredits} of {items.length}; the rest fill in as they are looked up.</span>}
      </div>
    </section>
  );
}
