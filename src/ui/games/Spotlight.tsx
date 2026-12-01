'use client';
import { useState } from 'react';
import { Avatar } from '../Avatar';
import { Btn, Poster } from '../Atoms';
import type { Route } from '../Shell';
import { useDiary } from '../club/useDiary';
import { useWatchlist } from '../club/useWatchlist';
import { useMovie } from './useMovie';
import { usePerson } from './usePerson';

export const DISCOVER_ACTOR_KEY = 'studiohead.discover.actor';

/** "Interested in <actor> movies?" Their best-known films with one-tap watchlist, plus a jump to Discover filtered to them. */
export function Spotlight({ actors, go }: { actors: string[]; go: (r: Route) => void }) {
  const [who, setWho] = useState(actors[actors.length - 1]);
  const { person, available, loading } = usePerson(who, true);
  const watch = useWatchlist();
  const diary = useDiary();
  const rated = diary.entries.filter((e) => e.rating > 0).length;
  const toDiscover = () => { try { sessionStorage.setItem(DISCOVER_ACTOR_KEY, who); } catch { /* the filter just starts empty */ } go('discover'); };
  return (
    <section className="card p-4 sm:p-5 flex flex-col gap-3" aria-label="Actor spotlight">
      {actors.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Actors in your chain">
          {actors.map((a) => <Tab key={a} name={a} on={a === who} pick={() => setWho(a)} />)}
        </div>
      )}
      <div className="flex items-center gap-3">
        <Avatar name={who} src={person?.photo} size={56} />
        <div className="min-w-0"><p className="label !text-gold">Spotlight</p><h3 className="font-display font-semibold text-xl leading-tight">Interested in {who} movies?</h3></div>
      </div>
      {loading && <p className="text-sm text-mute" role="status">Pulling their filmography…</p>}
      {!loading && person && person.films.length > 0 && (
        <ul className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1" aria-label={`${who} films`}>
          {person.films.map((m) => (
            <li key={m.key} className="w-[104px] shrink-0 flex flex-col gap-1.5">
              <Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-full" />
              <p className="text-xs font-semibold leading-tight clamp1">{m.title}</p><p className="text-[11px] text-mute num">{m.year}</p>
              <Btn small onClick={() => (watch.has(m.key) ? watch.remove(m.key) : watch.add(m))}>{watch.has(m.key) ? 'Saved ✓' : '+ Watchlist'}</Btn>
            </li>
          ))}
        </ul>
      )}
      {!loading && !available && <p className="text-sm text-mute">Add a TMDB token to .env.local and {who}&apos;s photo and best-known films show up here.</p>}
      {!loading && available && (!person || person.films.length === 0) && <p className="text-sm text-mute">Could not find a filmography for {who} right now.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Btn kind="gold" onClick={toDiscover}>Find {who.split(' ')[0]} films in Discover</Btn>
        {rated < 3 && <p className="text-xs text-mute">Discover unlocks after you rate 3 films in your diary.</p>}
      </div>
    </section>
  );
}

function Tab({ name, on, pick }: { name: string; on: boolean; pick: () => void }) {
  const { person } = usePerson(name);
  return (
    <button role="tab" aria-selected={on} onClick={pick} className={`flex items-center gap-1.5 rounded-full border pl-1 pr-2.5 py-1 text-xs font-semibold ${on ? 'border-gold text-gold bg-gold/10' : 'border-line text-mute hover:text-ink'}`}>
      <Avatar name={name} src={person?.photo} size={22} />{name}
    </button>
  );
}

const trailer = (title: string, year: string | number) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${year} official trailer`)}`;

/** The films from a round, with posters, one-tap watchlist and a trailer link. */
export function FilmShelf({ films, heading = 'Want to watch these?' }: { films: Array<{ title: string; year: number }>; heading?: string }) {
  const watch = useWatchlist();
  return (
    <section className="card p-4 sm:p-5 flex flex-col gap-3" aria-label="Films from this round">
      <div><p className="label !text-gold">On the marquee</p><h3 className="font-display font-semibold text-xl leading-tight">{heading}</h3></div>
      <ul className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
        {films.map((f) => <ShelfItem key={`${f.title}|${f.year}`} f={f} watch={watch} />)}
      </ul>
    </section>
  );
}
function ShelfItem({ f, watch }: { f: { title: string; year: number }; watch: ReturnType<typeof useWatchlist> }) {
  const { movie } = useMovie(f.title, f.year);
  return (
    <li className="w-[104px] shrink-0 flex flex-col gap-1.5">
      <Poster title={f.title} posterPath={movie?.posterPath} year={String(f.year)} className="w-full" />
      <p className="text-xs font-semibold leading-tight clamp1">{f.title}</p><p className="text-[11px] text-mute num">{f.year}</p>
      {movie ? <Btn small onClick={() => (watch.has(movie.key) ? watch.remove(movie.key) : watch.add(movie))}>{watch.has(movie.key) ? 'Saved ✓' : '+ Watchlist'}</Btn> : null}
      <a href={trailer(f.title, f.year)} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-mute hover:text-ink underline underline-offset-2">Trailer ↗</a>
    </li>
  );
}

/** Everything shown after a round: the films, then the actors. */
export function Extras({ films, actors, go, heading }: { films: Array<{ title: string; year: number }>; actors: string[]; go: (r: Route) => void; heading?: string }) {
  return <>{films.length > 0 && <FilmShelf films={films} heading={heading} />}{actors.length > 0 && <Spotlight actors={actors} go={go} />}</>;
}
