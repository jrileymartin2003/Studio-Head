'use client';
import { useState } from 'react';
import { dateKey, streak } from '../../lib/games/daily';
import { Shell } from '../Shell';
import type { Route } from '../Shell';
import { Blackjack } from './Blackjack';
import { GuessWho } from './GuessWho';
import { PosterZoom } from './PosterZoom';
import { SixDegrees } from './SixDegrees';
import { useGameLog } from './useGameLog';

const GAMES = [
  { id: 'sixdegrees', name: 'Six Degrees', blurb: 'Link two actors through the films they share.' },
  { id: 'guesswho', name: 'Guess Who', blurb: 'Guess the film. Year, studio, gross, director, genre and cast tell you how close you are.' },
  { id: 'blackjack', name: 'Box Office Blackjack', blurb: 'Pick 3 to 5 films that come closest to the box office limit without busting.' },
  { id: 'poster', name: 'Poster Zoom', blurb: 'Name the film from a close-up of its poster. Every miss zooms out.' },
] as const;
type Id = (typeof GAMES)[number]['id'];
const LOG: Record<Id, string> = { sixdegrees: 'sixdegrees', guesswho: 'guesswho', blackjack: 'blackjack', poster: 'posterzoom' };

function Tile({ g, onOpen }: { g: (typeof GAMES)[number]; onOpen: () => void }) {
  const { log, ready } = useGameLog(LOG[g.id]);
  const today = dateKey();
  const done = ready && log[today];
  const st = streak(log, today);
  return (
    <button type="button" onClick={onOpen} className="card card-hover text-left p-4 flex flex-col gap-1.5">
      <span className="flex items-center justify-between gap-2"><span className={`label ${done ? '!text-good' : '!text-gold'}`}>{done ? (done.won ? 'Played today ✓' : 'Played today') : 'Today’s reel is ready'}</span>
        {ready && st.current > 0 && <span className="label">🔥 {st.current}</span>}</span>
      <span className="font-display font-semibold text-xl">{g.name}</span>
      <span className="text-sm text-mute">{g.blurb}</span>
    </button>
  );
}

export function GamesApp({ go }: { go: (r: Route) => void }) {
  const [game, setGame] = useState<Id | null>(null);
  return (
    <Shell route="matinee" go={go} title={game ? GAMES.find((g) => g.id === game)!.name : 'Daily Matinee'}
      footer={<footer className="text-xs text-mute leading-relaxed border-t border-line pt-3 max-w-3xl">Daily puzzles are the same for everyone on the same date. Results and streaks are stored only in this browser, and nothing here affects your league standings. Grosses are approximate. Actor photos and posters come from TMDB when a token is set. This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>}>
      {game ? (
        <div className="flex flex-col gap-3">
          <div><button type="button" className="text-sm text-mute hover:text-ink" onClick={() => setGame(null)}>← All games</button></div>
          {game === 'sixdegrees' && <SixDegrees go={go} />}
          {game === 'guesswho' && <GuessWho go={go} />}
          {game === 'blackjack' && <Blackjack go={go} />}
          {game === 'poster' && <PosterZoom go={go} />}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Games">{GAMES.map((g) => <Tile key={g.id} g={g} onOpen={() => setGame(g.id)} />)}</div>
      )}
    </Shell>
  );
}
