'use client';
import { useEffect, useState } from 'react';
import { dateKey, streak } from '../../lib/games/daily';
import { Shell } from '../Shell';
import type { Route } from '../Shell';
import { LEVELS, isLevel, logName, type Level } from '../../lib/games/level';
import { Blackjack } from './Blackjack';
import { DeepCut } from './DeepCut';
import { GameCover } from './GameCover';
import { GuessWho } from './GuessWho';
import { PosterZoom } from './PosterZoom';
import { SixDegrees } from './SixDegrees';
import { useGameLog } from './useGameLog';
import { WritersRoom } from './WritersRoom';

const GAMES = [
  { id: 'sixdegrees', name: 'Six Degrees', blurb: 'Link two actors through the films they share.' },
  { id: 'guesswho', name: 'Guess Who', blurb: 'Guess the film. Year, studio, gross, director, genre and cast tell you how close you are.' },
  { id: 'blackjack', name: 'Box Office Blackjack', blurb: 'Pick 3 to 5 films that come closest to the box office limit without busting.' },
  { id: 'deepcut', name: 'Deep Cut', blurb: 'Name a film for each prompt. The rarer your pick, the more points.' },
  { id: 'poster', name: 'Poster Zoom', blurb: 'Name the film from a close-up of its poster. Every miss zooms out.' },
  { id: 'writers', name: 'Writers Room', blurb: 'Build a film from today’s cards under the budget cap. Find the perfect cut.' },
] as const;
type Id = (typeof GAMES)[number]['id'];
const TONE = ['band-curtain', 'band-cream', 'band-night', 'band-curtain', 'band-night', 'band-cream'] as const;
const LEVEL_KEY = 'studiohead.games.level.v1';
const LOG: Record<Id, string> = { sixdegrees: 'sixdegrees', guesswho: 'guesswho', blackjack: 'blackjack', poster: 'posterzoom', deepcut: 'deepcut', writers: 'writers.v2' };

function Tile({ g, level, onOpen, i }: { g: (typeof GAMES)[number]; level: Level; onOpen: () => void; i: number }) {
  const { log, ready } = useGameLog(logName(LOG[g.id], level));
  const [lit, setLit] = useState(false); // posters behind the text: switch to light text
  const today = dateKey();
  const done = ready && log[today];
  const st = streak(log, today);
  return (
    <button type="button" onClick={onOpen} className={`group band ${TONE[i]} ${lit ? 'lit' : ''} card-hover relative overflow-hidden text-left flex flex-col gap-2 min-h-[260px] p-6 border border-ink/15`}>
      <GameCover id={g.id} onPosters={setLit} />
      <span className="relative flex items-center justify-between gap-2"><span className={`label ${done ? '!text-good' : '!text-gold'}`}>{done ? (done.won ? 'Won today' : 'Played today') : 'Today’s reel is ready'}</span>
        {ready && st.current > 0 && <span className="label num">Streak {st.current}</span>}</span>
      <span className={`hd text-4xl xl:text-5xl mt-auto relative max-w-[56%]`}>{g.name}</span>
      <span className="text-sm opacity-80 max-w-[54%] relative">{g.blurb}</span>
    </button>
  );
}

export function GamesApp({ go }: { go: (r: Route) => void }) {
  const [game, setGame] = useState<Id | null>(null);
  const [level, setLevel] = useState<Level>('medium');
  useEffect(() => { try { const v = localStorage.getItem(LEVEL_KEY); if (isLevel(v)) setLevel(v); } catch { /* default */ } }, []);
  const choose = (l: Level) => { setLevel(l); try { localStorage.setItem(LEVEL_KEY, l); } catch { /* not saved */ } };
  return (
    <Shell route="matinee" go={go} title={game ? GAMES.find((g) => g.id === game)!.name : 'Daily Matinee'}
      footer={<footer className="text-xs text-mute leading-relaxed border-t border-line pt-3 max-w-3xl">Daily puzzles are the same for everyone on the same date. Results and streaks are stored only in this browser, and nothing here affects your league standings. Grosses are approximate. Actor photos and posters come from TMDB when a token is set. This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3" role="group" aria-label="Difficulty">
        <span className="label">Difficulty</span>
        <div className="inline-flex rounded-full border border-line overflow-hidden">
          {LEVELS.map((l) => (
            <button key={l.id} type="button" onClick={() => choose(l.id)} aria-pressed={level === l.id}
              className={`px-3 py-1.5 text-sm font-semibold ${level === l.id ? 'bg-gold text-bg' : 'bg-panel2 text-mute hover:text-ink'}`}>{l.name}</button>
          ))}
        </div>
        <span className="text-xs text-mute">{LEVELS.find((l) => l.id === level)!.blurb} Each level has its own daily puzzle and streak.</span>
      </div>
      {game ? (
        <div className="band bg-panel/70 border border-line flex flex-col gap-4 sm:p-7">
          <div><button type="button" className="pill border border-line px-4 py-1.5 text-sm font-semibold text-mute hover:text-ink" onClick={() => setGame(null)}>← All games</button></div>
          {game === 'sixdegrees' && <SixDegrees key={level} level={level} go={go} />}
          {game === 'guesswho' && <GuessWho key={level} level={level} go={go} />}
          {game === 'blackjack' && <Blackjack key={level} level={level} go={go} />}
          {game === 'deepcut' && <DeepCut key={level} level={level} go={go} />}
          {game === 'poster' && <PosterZoom key={level} level={level} go={go} />}
          {game === 'writers' && <WritersRoom key={level} level={level} go={go} />}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Games">{GAMES.map((g, i) => <Tile key={g.id} i={i} g={g} level={level} onOpen={() => setGame(g.id)} />)}</div>
      )}
    </Shell>
  );
}
