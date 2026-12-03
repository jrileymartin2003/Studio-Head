'use client';
import { useMemo, useState } from 'react';
import { ACTORS, MAX_FILMS, castMatches, checkFilmObject, dailyPuzzle, fold, grade, practicePuzzle, shareText, shortest, type Step } from '../../lib/games/connect';
import { dateKey, streak } from '../../lib/games/daily';
import { levelTag, logName, type Level } from '../../lib/games/level';

import { FILMS, type Film } from '../../lib/games/films';
import { Avatar } from '../Avatar';
import { Btn } from '../Atoms';
import type { Route } from '../Shell';
import { FilmInput } from './FilmInput';
import { withFullCast } from './filmLookup';
import { Result } from './Result';
import { Extras } from './Spotlight';
import { usePerson } from './usePerson';
import { useGameLog } from './useGameLog';

const HEAD = { perfect: 'Right on par', great: 'One over par', 'made-it': 'The long way round', lost: 'Out of film' } as const;
const SUB = { perfect: 'You found the shortest route. Roll credits.', great: 'One film over par. Nicely done.', 'made-it': 'You got there, just not the short way.', lost: 'You ran out of films before reaching the target.' } as const;

function Face({ name, size = 40 }: { name: string; size?: number }) {
  const { person } = usePerson(name);
  return <Avatar name={name} src={person?.photo} size={size} />;
}

export function SixDegrees({ go, level = 'medium' }: { go: (r: Route) => void; level?: Level }) {
  const today = dateKey();
  const { log, ready, record } = useGameLog(logName('sixdegrees', level));
  const [practice, setPractice] = useState<string | null>(null);
  const puzzle = useMemo(() => (practice ? practicePuzzle(practice, undefined, level) : dailyPuzzle(today, level)), [practice, today, level]);
  return <Board key={practice ?? today} level={level} puzzle={puzzle} daily={!practice} today={today} log={log} ready={ready} record={record} go={go}
    onPractice={() => setPractice(String(Date.now()))} onDaily={() => setPractice(null)} />;
}

function Board({ level, puzzle, daily, today, log, ready, record, onPractice, onDaily, go }: {
  level: Level; puzzle: ReturnType<typeof dailyPuzzle>; daily: boolean; today: string; log: ReturnType<typeof useGameLog>['log']; ready: boolean;
  record: ReturnType<typeof useGameLog>['record']; onPractice: () => void; onDaily: () => void; go: (r: Route) => void;
}) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [pending, setPending] = useState<Extract<ReturnType<typeof checkFilmObject>, { ok: true }> | null>(null);
  const [looking, setLooking] = useState(false);
  const [actorText, setActorText] = useState('');
  const [error, setError] = useState('');
  const [hints, setHints] = useState(0);
  const [hintFilm, setHintFilm] = useState<string | null>(null);

  const current = steps.length ? steps[steps.length - 1].actor : puzzle.from;
  const saved = daily && ready ? log[today] : undefined;
  const won = steps.length > 0 && steps[steps.length - 1].actor === puzzle.to;
  const lost = !won && steps.length >= MAX_FILMS;
  const over = won || lost || !!saved;
  const used = new Set([puzzle.from, ...steps.map((s) => s.actor)].map(fold));
  const HINT_LIMIT = 1;
  const solution = useMemo(() => shortest(puzzle.from, puzzle.to)!, [puzzle]);

  const finish = (nextSteps: Step[], didWin: boolean) => { if (daily) record(today, { won: didWin, score: nextSteps.length, par: puzzle.par, hints }); };
  const submit = async (picked: Film) => {
    setError(''); setLooking(true);
    const film = await withFullCast(picked); // any film works: the full cast comes from TMDB when it is available
    setLooking(false);
    const r = checkFilmObject(current, film, puzzle.to);
    if (!r.ok) { setError(r.reason); return; }
    if (steps.some((s) => fold(s.film.title) === fold(r.film.title) && s.film.year === r.film.year)) { setError('You already used that film.'); return; }
    setHintFilm(null); setActorText('');
    if (r.done) { const next = [...steps, { film: r.film, actor: puzzle.to }]; setSteps(next); finish(next, true); return; }
    setPending(r);
  };
  const choose = (actor: string) => {
    if (!pending) return;
    const next = [...steps, { film: pending.film, actor }];
    setSteps(next); setPending(null); setActorText('');
    if (next.length >= MAX_FILMS) finish(next, false);
  };
  const hint = () => {
    if (hints >= HINT_LIMIT) return;
    const route = shortest(current, puzzle.to); // only knows the built-in list, so it can be empty from an off-list actor
    if (!route) { setHintFilm('none'); return; }
    setHints((h) => h + 1); setHintFilm(route.path[0].film.title);
  };

  const shownWon = saved ? saved.won : won;
  const shownFilms = saved ? saved.score : steps.length;
  const g = grade(shownFilms, puzzle.par, shownWon);
  const st = streak(log, today);
  const chain = steps.length ? steps : saved ? solution.path : [];
  const chainActors = [puzzle.from, ...chain.map((s) => s.actor)].filter((a, i, all) => all.indexOf(a) === i);

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="label">{daily ? `Today's reel · ${today}` : 'Practice reel'}</p>
          <p className="label">Par {puzzle.par} · up to {MAX_FILMS} films{daily && ready ? ` · streak ${st.current} (best ${st.best})` : ''}</p></div>
        <div className="mt-3 flex items-center gap-3 sm:gap-4">
          <div className="flex flex-col items-center gap-1 w-20 text-center"><Face name={puzzle.from} size={64} /><span className="text-xs font-semibold leading-tight">{puzzle.from}</span></div>
          <span aria-hidden="true" className="text-gold text-2xl">➜</span>
          <div className="flex flex-col items-center gap-1 w-20 text-center"><Face name={puzzle.to} size={64} /><span className="text-xs font-semibold leading-tight text-gold">{puzzle.to}</span></div>
        </div>
        <p className="sr-only">Connect {puzzle.from} to {puzzle.to}</p>
        <p className="mt-3 text-sm text-mute">Name any film {current} was in, then pick or type a co-star from it. Reach {puzzle.to} in the fewest films. You get one hint per game.</p>
      </div>

      {chain.length > 0 && (
        <ol className="flex flex-col gap-1.5" aria-label={saved && !steps.length ? 'A par route' : 'Your chain'}>
          <li className="card px-3 py-2 flex items-center gap-3"><Face name={puzzle.from} /><span className="font-semibold">{puzzle.from}</span><span className="label ml-auto">Start</span></li>
          {chain.map((s, i) => (
            <li key={s.film.id} className="card px-3 py-2 flex items-center gap-3">
              <Face name={s.actor} /><div className="min-w-0"><p className={`font-semibold leading-tight ${s.actor === puzzle.to ? 'text-gold' : ''}`}>{s.actor}</p><p className="text-xs text-mute clamp1">🎬 {s.film.title} ({s.film.year})</p></div>
              <span className="label ml-auto shrink-0">Film {i + 1}</span>
            </li>
          ))}
        </ol>
      )}
      {saved && !steps.length && <p className="text-xs text-mute -mt-2">You already played today. Above is a par route.</p>}

      {!over && (
        <div className="card p-4 flex flex-col gap-3">
          {pending ? (
            <>
              <p className="text-sm">Nice, <span className="font-semibold">{pending.film.title}</span> ({pending.film.year}). Pick a co-star to continue from, or type a name:</p>
              <div className="flex flex-wrap gap-2">{pending.film.cast.filter((a) => !used.has(fold(a))).map((a, i) => <button key={a} type="button" onClick={() => choose(a)} className="flex items-center gap-2 rounded-md border border-line px-2 py-1.5 hover:border-gold text-sm font-semibold">{i < 8 && <Face name={a} size={28} />}{a}</button>)}</div>
              <div className="flex flex-col gap-1">
                <label className="label" htmlFor="actor-input">Type a co-star</label>
                <input id="actor-input" value={actorText} onChange={(e) => { setActorText(e.target.value); setError(''); }} autoComplete="off" placeholder={`Anyone in the cast of ${pending.film.title}`}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || !actorText.trim()) return;
                    const hit = castMatches(pending.film.cast, actorText, [...used])[0];
                    if (hit) choose(hit); else setError(`${actorText.trim()} is not in the billed cast of ${pending.film.title}, or you already used them.`);
                  }}
                  className="w-full rounded-md bg-panel2 border border-line px-3 py-2 text-base focus:outline-none focus:border-gold" />
                {castMatches(pending.film.cast, actorText, [...used]).length > 0 && (
                  <ul className="flex flex-col rounded-md border border-line overflow-hidden" aria-label="Matching co-stars">
                    {castMatches(pending.film.cast, actorText, [...used]).slice(0, 6).map((a) => <li key={a}><button type="button" onClick={() => choose(a)} className="w-full text-left px-3 py-2 hover:bg-panel2">{a}</button></li>)}
                  </ul>
                )}
              </div>
              <div><Btn small onClick={() => setPending(null)}>Pick a different film</Btn></div>
            </>
          ) : (
            <>
              <FilmInput live label={`A film with ${current}`} onPick={(f) => { void submit(f); }} disabled={looking} />
              {looking && <p className="text-sm text-mute" role="status">Looking up the cast…</p>}
              <div className="flex flex-wrap items-center gap-3"><Btn small onClick={hint} disabled={steps.length >= MAX_FILMS || hints >= HINT_LIMIT}>{hints >= HINT_LIMIT ? 'Hint used' : 'Hint (1 per game)'}</Btn>
                {hintFilm && <p className="text-sm text-gold">{hintFilm === 'none' ? 'No hint from here: that actor is outside the Matinee list. Your hint is still available.' : `Try: ${hintFilm}`}</p>}
                {steps.length > 0 && <Btn small onClick={() => { setSteps(steps.slice(0, -1)); setHintFilm(null); setError(''); }}>Undo last</Btn>}</div>
            </>
          )}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        </div>
      )}

      {over && (
        <>
          <Result won={shownWon} daily={daily} onPractice={onPractice} onDaily={onDaily} headline={HEAD[g]} sub={SUB[g]}
            stats={[['Films', shownWon ? String(shownFilms) : '–'], ['Par', String(puzzle.par)], ['Hints', String(saved?.hints ?? hints)], ['Streak', daily ? String(st.current) : '–']]}
            shareText={shareText(puzzle, shownFilms, shownWon, saved?.hints ?? hints, today, levelTag(level))}>
            {!(shownWon && g === 'perfect') && (
              <p className="text-sm text-mute"><span className="font-semibold text-ink">Par route:</span> {puzzle.from}{solution.path.map((p) => ` → ${p.film.title} → ${p.actor}`).join('')}</p>
            )}
          </Result>
          <Extras go={go} heading="Films on your route" films={chain.map((c) => ({ title: c.film.title, year: c.film.year }))} actors={chainActors.length > 1 ? chainActors : [puzzle.from, puzzle.to]} />
        </>
      )}
      {!over && !daily && <div><Btn small onClick={onDaily}>Back to today&apos;s reel</Btn></div>}
      <p className="text-xs text-mute">{ACTORS.length} actors and {FILMS.length} films in the Matinee list, and any other film works when you type it.</p>
    </div>
  );
}
