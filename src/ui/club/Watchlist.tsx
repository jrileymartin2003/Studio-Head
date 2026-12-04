'use client';
import type { ClubMovie } from '../../lib/club';
import { Btn, Poster } from '../Atoms';
import type { WatchApi } from './useWatchlist';
import { useState } from 'react';
import { Credit, ServicePicker, WhereToWatch, useServices, useWatchOptions } from './WhereToWatch';
import { ownedHits } from '../../lib/watch';

const trailer = (m: ClubMovie) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${m.title} ${m.year} official trailer`)}`;

export function Watchlist({ watch, openLog, goDiscover }: { watch: WatchApi; openLog: (m: ClubMovie) => void; goDiscover: () => void }) {
  const svc = useServices();
  const [only, setOnly] = useState(false);
  const opts = useWatchOptions(watch.items.map((m) => m.tmdbId).filter((n): n is number => !!n), svc.region);
  if (!watch.ready) return null;
  if (!watch.items.length) {
    return (
      <div className="card p-6 text-center">
        <p className="hd text-3xl">Nothing on your watchlist yet</p>
        <p className="text-sm text-mute mt-1 max-w-md mx-auto">Add films from Discover or from search results in your diary, or tap “Want to see” on an upcoming film in the greenlight room or on your slate.</p>
        <div className="mt-3"><Btn kind="gold" onClick={goDiscover}>Find films in Discover</Btn></div>
      </div>
    );
  }
  const shown = only && svc.services.length ? watch.items.filter((m) => { const w = opts.get(m.tmdbId); return !!w && ownedHits(w, svc.services).length > 0; }) : watch.items;
  return (
    <div className="flex flex-col gap-4">
      <ServicePicker services={svc.services} region={svc.region} toggle={svc.toggle} setRegion={svc.setRegion} only={only} setOnly={setOnly} />
      <p className="text-sm text-mute">{shown.length} {shown.length === 1 ? 'film' : 'films'} to see{only && shown.length !== watch.items.length ? ` (${watch.items.length} on your list)` : ''}. Logging one moves it into your diary.</p>
      {only && shown.length === 0 && <p className="card p-5 text-sm text-mute">None of your watchlist is streaming on your services yet{opts.available ? ', or we are still checking' : ''}. Turn the filter off to see everything.</p>}
      <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {shown.map((m) => (
          <li key={m.key} className="card p-3 flex gap-3 min-w-0">
            <Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-[72px] sm:w-20 self-start" />
            <div className="min-w-0 flex-1 flex flex-col gap-1.5">
              <div><h3 className="font-display font-semibold leading-tight">{m.title}</h3><p className="text-xs text-mute num">{[m.year, m.director].filter(Boolean).join(' · ')}</p></div>
              {m.genres.length > 0 && <p className="text-xs text-mute">{m.genres.slice(0, 3).join(' · ')}</p>}
              {m.tmdbId ? <WhereToWatch w={opts.get(m.tmdbId)} mine={svc.services} available={opts.available} title={m.title} /> : null}
              <div className="mt-auto pt-1 flex flex-wrap items-center gap-2">
                <Btn small kind="gold" onClick={() => openLog(m)}>I watched it</Btn>
                <a href={trailer(m)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-mute hover:text-ink underline underline-offset-2">Trailer ↗</a>
                <button type="button" className="ml-auto text-xs text-mute hover:text-bad" onClick={() => watch.remove(m.key)}>Remove</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {opts.available && <Credit />}
    </div>
  );
}
