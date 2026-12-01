'use client';
import type { ClubMovie } from '../../lib/club';
import { Btn, Poster } from '../Atoms';
import type { WatchApi } from './useWatchlist';

const trailer = (m: ClubMovie) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${m.title} ${m.year} official trailer`)}`;

export function Watchlist({ watch, openLog, goDiscover }: { watch: WatchApi; openLog: (m: ClubMovie) => void; goDiscover: () => void }) {
  if (!watch.ready) return null;
  if (!watch.items.length) {
    return (
      <div className="card p-6 text-center">
        <p className="font-display font-semibold text-xl">Nothing on your watchlist yet</p>
        <p className="text-sm text-mute mt-1 max-w-md mx-auto">Add films from Discover or from search results in your diary, or tap “Want to see” on an upcoming film in the greenlight room or on your slate.</p>
        <div className="mt-3"><Btn kind="gold" onClick={goDiscover}>Find films in Discover</Btn></div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-mute">{watch.items.length} {watch.items.length === 1 ? 'film' : 'films'} to see. Logging one moves it into your diary.</p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {watch.items.map((m) => (
          <li key={m.key} className="card p-3 flex gap-3 min-w-0">
            <Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-[72px] sm:w-20 self-start" />
            <div className="min-w-0 flex-1 flex flex-col gap-1.5">
              <div><h3 className="font-display font-semibold leading-tight">{m.title}</h3><p className="text-xs text-mute num">{[m.year, m.director].filter(Boolean).join(' · ')}</p></div>
              {m.genres.length > 0 && <p className="text-xs text-mute">{m.genres.slice(0, 3).join(' · ')}</p>}
              <div className="mt-auto pt-1 flex flex-wrap items-center gap-2">
                <Btn small kind="gold" onClick={() => openLog(m)}>I watched it</Btn>
                <a href={trailer(m)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-mute hover:text-ink underline underline-offset-2">Trailer ↗</a>
                <button type="button" className="ml-auto text-xs text-mute hover:text-bad" onClick={() => watch.remove(m.key)}>Remove</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
