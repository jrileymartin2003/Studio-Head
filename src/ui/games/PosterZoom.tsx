'use client';
import { useEffect, useMemo, useState } from 'react';
import { imageUrl } from '../../lib/tmdb';
import { dateKey, streak } from '../../lib/games/daily';
import { levelTag, logName, type Level } from '../../lib/games/level';

import type { Film } from '../../lib/games/films';
import { sameFilm } from '../../lib/games/guess';
import { MAX_ZOOM_GUESSES, dailyZoom, zoomRound, zoomShare, zoomsFor } from '../../lib/games/zoom';
import { Btn } from '../Atoms';
import type { Route } from '../Shell';
import { FilmInput } from './FilmInput';
import { Result } from './Result';
import { Extras } from './Spotlight';
import { useGameLog } from './useGameLog';

export function PosterZoom({ go, level = 'medium' }: { go: (r: Route) => void; level?: Level }) {
  const today = dateKey();
  const [practice, setPractice] = useState<string | null>(null);
  return <Zoom level={level} go={go} key={practice ?? today} seed={practice} today={today} onPractice={() => setPractice(String(Date.now()))} onDaily={() => setPractice(null)} />;
}

function Zoom({ level: lv, seed, today, onPractice, onDaily, go }: { level: Level; go: (r: Route) => void; seed: string | null; today: string; onPractice: () => void; onDaily: () => void }) {
  const { log, ready, record } = useGameLog(logName('posterzoom', lv));
  const ZOOMS = zoomsFor(lv);
  const daily = !seed;
  const round = useMemo(() => (seed ? zoomRound(`practice:${seed}`, lv) : dailyZoom(today, lv)), [seed, today, lv]);
  const [poster, setPoster] = useState<string | null | undefined>(undefined); // undefined = loading
  const [misses, setMisses] = useState<string[]>([]);
  const [won, setWon] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/games/poster?title=${encodeURIComponent(round.film.title)}&year=${round.film.year}`).then((r) => r.json())
      .then((b) => live && setPoster(b.posterPath ?? null)).catch(() => live && setPoster(null));
    return () => { live = false; };
  }, [round]);
  const saved = daily && ready ? log[today] : undefined;
  const over = won || misses.length >= MAX_ZOOM_GUESSES || !!saved;
  const shownWon = saved ? saved.won : won;
  const level = over ? ZOOMS.length - 1 : Math.min(misses.length, ZOOMS.length - 1);
  const url = imageUrl(poster ?? null, 'w780');
  const guess = (f: Film) => {
    const title = f.title;
    if (misses.includes(title)) return;
    if (sameFilm(f, round.film)) { setWon(true); if (daily) record(today, { won: true, score: misses.length + 1, par: 3, hints: 0 }); return; }
    const next = [...misses, title]; setMisses(next);
    if (next.length >= MAX_ZOOM_GUESSES && daily) record(today, { won: false, score: next.length, par: 3, hints: 0 });
  };
  const st = streak(log, today);
  const guesses = saved ? saved.score : won ? misses.length + 1 : misses.length;
  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="label">{daily ? `Today's poster · ${today}` : 'Practice poster'}</p>
          <p className="label">{Math.min(misses.length + (over ? 0 : 1), MAX_ZOOM_GUESSES)} of {MAX_ZOOM_GUESSES}{daily && ready ? ` · streak ${st.current} (best ${st.best})` : ''}</p></div>
        <p className="mt-2 text-sm text-mute">Name the film from a close-up of its poster. Each wrong guess zooms out.</p>
      </div>
      <div className="mx-auto w-full max-w-[320px] aspect-[2/3] overflow-hidden rounded-md border border-line bg-panel2 relative" role="img" aria-label={over ? `Poster of ${round.film.title}` : `Zoomed-in movie poster, zoom level ${level + 1} of ${ZOOMS.length}`}>
        {poster === undefined && <p className="absolute inset-0 grid place-items-center text-sm text-mute">Loading poster…</p>}
        {poster === null && <p className="absolute inset-0 grid place-items-center text-center text-sm text-mute px-6">Poster Zoom needs the TMDB token in .env.local to fetch posters. Add it and restart the app.</p>}
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover select-none transition-transform duration-500 ease-out"
            style={{ transform: `scale(${ZOOMS[level]})`, transformOrigin: `${round.fx}% ${round.fy}%` }} />
        )}
      </div>
      {!over && poster !== null && <div className="card p-4"><FilmInput live label="Your guess" onPick={guess} /></div>}
      {misses.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="Wrong guesses">{misses.map((m) => <li key={m} className="rounded-full border border-bad/50 text-bad px-2.5 py-1 text-xs font-semibold">✕ {m}</li>)}</ul>}
      {over && (
        <Result won={shownWon} daily={daily} onPractice={onPractice} onDaily={onDaily}
          headline={round.film.title} sub={shownWon ? `Spotted in ${guesses} of ${MAX_ZOOM_GUESSES}.` : 'The poster got away.'}
          stats={[['Year', String(round.film.year)], ['Guesses', `${guesses}/${MAX_ZOOM_GUESSES}`]]}
          shareText={zoomShare(shownWon, guesses, today, levelTag(lv))}>
          <p className="text-sm text-mute">Starring {round.film.cast.slice(0, 4).join(', ')}.</p>
        </Result>
      )}
      {over && <Extras go={go} films={[{ title: round.film.title, year: round.film.year }]} heading="Want to watch it?" actors={round.film.cast.slice(0, 4)} />}
      {!daily && !over && <div><Btn small onClick={onDaily}>Back to today</Btn></div>}
    </div>
  );
}
