'use client';
import { useMemo, useState } from 'react';
import { dateKey, streak } from '../../lib/games/daily';
import { levelTag, logName, type Level } from '../../lib/games/level';

import { ENTRIES, fmtGross, type Entry } from '../../lib/games/facts';
import { compare, maxGuesses, dailyFilm, guessShare, practiceFilm, type Cell } from '../../lib/games/guess';
import { Btn } from '../Atoms';
import type { Route } from '../Shell';
import type { Film } from '../../lib/games/films';
import { FilmInput } from './FilmInput';
import { withFacts } from './filmLookup';
import { Result } from './Result';
import { Extras } from './Spotlight';
import { useGameLog } from './useGameLog';

const TONE = { right: 'bg-[#2f6f3a]/55 border-[#6fbf6f]', close: 'bg-[#a8801f]/45 border-[#e0b441]', wrong: 'bg-panel2 border-line' } as const;
const WORD = { right: 'Right', close: 'Close', wrong: 'Wrong' } as const;

export function GuessWho({ go, level = 'medium' }: { go: (r: Route) => void; level?: Level }) {
  const today = dateKey();
  const [practice, setPractice] = useState<string | null>(null);
  return <Round level={level} go={go} key={practice ?? today} seed={practice} today={today} onPractice={() => setPractice(String(Date.now()))} onDaily={() => setPractice(null)} />;
}

function Round({ level, seed, today, onPractice, onDaily, go }: { level: Level; go: (r: Route) => void; seed: string | null; today: string; onPractice: () => void; onDaily: () => void }) {
  const { log, ready, record } = useGameLog(logName('guesswho', level));
  const MAX_GUESSES = maxGuesses(level);
  const secret = useMemo(() => (seed ? practiceFilm(seed, level) : dailyFilm(today, level)), [seed, today, level]);
  const [rows, setRows] = useState<Array<{ title: string; cells: Cell[]; correct: boolean }>>([]);
  const [looking, setLooking] = useState(false);
  const [note, setNote] = useState('');
  const daily = !seed;
  const won = rows.length > 0 && rows[rows.length - 1].correct;
  const saved = daily && ready ? log[today] : undefined;
  const over = won || rows.length >= MAX_GUESSES || !!saved;
  const shownWon = saved ? saved.won : won;
  const guess = async (picked: Film) => {
    setNote('');
    let g: Entry | undefined = ENTRIES.find((e) => e.id === picked.id);
    if (!g) { // a film from the live search: fetch its facts first
      setLooking(true);
      g = (await withFacts(picked)) ?? undefined;
      setLooking(false);
      if (!g) { setNote(`${picked.title} is missing a gross or director in TMDB, so it can't be compared. Try another film.`); return; }
    }
    if (rows.some((r) => r.title === g!.title)) { setNote('You already guessed that one.'); return; }
    const { cells, correct } = compare(g, secret);
    const next = [...rows, { title: g.title, cells, correct }];
    setRows(next);
    if (daily && (correct || next.length >= MAX_GUESSES)) record(today, { won: correct, score: next.length, par: 4, hints: 0 });
  };
  const st = streak(log, today);
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="label">{daily ? `Today's mystery film · ${today}` : 'Practice film'}</p>
          <p className="label">{rows.length} of {MAX_GUESSES} guesses{daily && ready ? ` · streak ${st.current} (best ${st.best})` : ''}</p></div>
        <p className="mt-2 text-sm text-mute">Guess the film. Each clue tells you if your guess has the <span className="text-ink">right</span>, a <span className="text-gold">close</span> or a wrong year, studio, gross, director, genre and cast. Arrows point toward the answer. Grosses are approximate worldwide totals.</p>
      </div>
      {!over && <div className="card p-4"><FilmInput live label="Your guess" disabled={looking} onPick={(f) => { void guess(f); }} exclude={ENTRIES.filter((e) => rows.some((r) => r.title === e.title)).map((e) => e.id)} /></div>}
      {looking && <p className="text-sm text-mute" role="status">Looking up that film…</p>}
      {note && <p role="alert" className="text-sm text-bad">{note}</p>}
      {rows.length > 0 && (
        <ol className="flex flex-col gap-3" aria-label="Your guesses">
          {rows.map((r, i) => (
            <li key={r.title} className="card p-3 animate-rise">
              <p className="font-semibold text-sm mb-2"><span className="label mr-2">#{i + 1}</span>{r.title}</p>
              <ul className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {r.cells.map((c) => (
                  <li key={c.label} className={`rounded-md border px-2 py-1.5 min-w-0 ${TONE[c.verdict]}`} aria-label={`${c.label}: ${c.value}, ${WORD[c.verdict]}${c.dir ? `, answer is ${c.dir === 'up' ? 'higher' : 'lower'}` : ''}`}>
                    <p className="label !text-[10px]">{c.label}</p>
                    <p className="text-[13px] font-semibold leading-tight break-words">{c.value}{c.dir && <span aria-hidden="true" className="ml-1">{c.dir === 'up' ? '▲' : '▼'}</span>}</p>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {over && (
        <Result won={shownWon} daily={daily} onPractice={onPractice} onDaily={onDaily}
          headline={shownWon ? `It was ${secret.title}` : `The film was ${secret.title}`}
          sub={shownWon ? `Solved in ${saved ? saved.score : rows.length} of ${MAX_GUESSES}.` : 'Out of guesses.'}
          stats={[['Year', String(secret.year)], ['Studio', secret.studio], ['Gross', fmtGross(secret.gross)], ['Director', secret.director]]}
          shareText={guessShare(rows.map((r) => r.cells), shownWon, today, level, levelTag(level))}>
          <p className="text-sm text-mute">Starring {secret.cast.slice(0, 4).join(', ')}.</p>
        </Result>
      )}
      {over && <Extras go={go} films={[{ title: secret.title, year: secret.year }]} heading="Want to watch it?" actors={secret.cast.slice(0, 4)} />}
      {!daily && !over && <div><Btn small onClick={onDaily}>Back to today</Btn></div>}
    </div>
  );
}
