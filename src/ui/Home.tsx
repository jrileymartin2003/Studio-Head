'use client';
import { useAuth } from './Auth';
import type { Route } from './Shell';
import { useEffect, useState } from 'react';
import { Poster } from './Atoms';

const HERO = [['Dune: Part Three', '2026'], ['Avengers: Doomsday', '2026'], ['Werwulf', '2026']] as const;
/** Real poster art for the hero collage, looked up through the app's TMDB route. Falls back to generated art. */
function useHeroPosters() {
  const [paths, setPaths] = useState<Record<string, string | null>>({});
  useEffect(() => {
    let live = true;
    HERO.forEach(([t, y]) => {
      fetch(`/api/games/poster?title=${encodeURIComponent(t)}&year=${y}`).then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (live && j?.posterPath) setPaths((p) => ({ ...p, [t]: j.posterPath })); }).catch(() => {});
    });
    return () => { live = false; };
  }, []);
  return paths;
}

const PILL = 'pill px-5 py-2.5 font-semibold text-sm transition-[filter] hover:brightness-110';
const Go = ({ to, go, kind = 'gold', children }: { to: Route; go: (r: Route) => void; kind?: 'gold' | 'ember' | 'ghost'; children: React.ReactNode }) => (
  <button type="button" onClick={() => go(to)}
    className={`${PILL} ${kind === 'gold' ? 'bg-gold text-[color:var(--on-gold)]' : kind === 'ember' ? 'bg-ember text-[#1a1208]' : 'border border-current'}`}>{children}</button>
);

const STEPS = [
  ['01', 'Draft the slate', 'Snake-draft upcoming films with your league, 2 to 10 players. Every release in the year is fair game.'],
  ['02', 'Opening weekends score', 'Box office, critics and audience scores turn into points. Your commissioner can tune every weight.'],
  ['03', 'Win the season', 'Weekly head-to-heads, a season race, and an awards night to crown the Studio Head.'],
] as const;

/** Landing page: a full-bleed IMAX screen, then banded sections for each side of the app. */
export function Home({ go }: { go: (r: Route) => void }) {
  const auth = useAuth();
  const pp = useHeroPosters();
  return (
    <div className="min-h-screen">
      <header className="sticky top-[max(10px,env(safe-area-inset-top))] z-30 px-3 sm:px-8 pt-[max(10px,env(safe-area-inset-top))] max-w-[1280px] mx-auto grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="island h-14 px-4 sm:px-5 flex items-center justify-self-start"><span className="hd text-xl sm:text-2xl glow whitespace-nowrap">Studio <span className="accent-gold">Head</span></span></div>
        <nav className="island h-14 px-2 hidden md:flex items-center gap-1 text-sm font-semibold" aria-label="Sections">
          {([['hub', 'The Studio'], ['diary', 'Cinema club'], ['matinee', 'Daily Matinee']] as [Route, string][]).map(([r, l]) => (
            <button key={r} type="button" onClick={() => go(r)} className="pill px-4 py-2 text-ink/85 hover:text-ink hover:bg-white/[.06] transition-colors">{l}</button>
          ))}
        </nav>
        <div className="island h-14 px-2 flex items-center gap-1 justify-self-end">
          {auth.configured && auth.ready && (auth.user
            ? <button type="button" onClick={() => { auth.signOut(); }} className="pill px-4 py-2 text-sm font-semibold text-ink/85 hover:text-ink hover:bg-white/[.06]">Sign out</button>
            : <button type="button" onClick={() => go('signin')} className="pill px-4 py-2 text-sm font-semibold text-ink/85 hover:text-ink hover:bg-white/[.06]">Sign in</button>)}
          <Go to="draft" go={go}>Enter the lobby</Go>
        </div>
      </header>

      <main className="px-[max(16px,env(safe-area-inset-left))] sm:px-8 pt-6 max-w-[1280px] mx-auto flex flex-col gap-6 pb-10">
        <section className="screen px-6 py-12 sm:px-14 sm:py-20 grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)] items-center" aria-labelledby="home-h">
          <div>
            <p className="eyebrow">Now showing</p>
            <h1 id="home-h" className="hd text-[52px] sm:text-7xl lg:text-[78px] mt-3">Run your own <span className="accent-ember">studio.</span> <span className="accent-imax">Big screen</span> <span className="accent-gold">rules.</span></h1>
            <p className="mt-6 max-w-xl text-base sm:text-lg text-cream/85">A fantasy league for movie fans. Draft the year’s releases, chase opening weekends, keep a film diary and play the daily matinee games.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Go to="draft" go={go}>Start drafting</Go>
              <Go to="matinee" go={go} kind="ghost">Play today’s matinee</Go>
            </div>
          </div>
          <div className="relative h-[340px] sm:h-[420px] hidden sm:block" aria-hidden="true">
            <div className="absolute left-[4%] top-[14%] w-[34%] -rotate-[8deg] float-b drop-shadow-[0_30px_40px_rgba(0,0,0,.7)]"><Poster title="Werwulf" year="2026" posterPath={pp.Werwulf} className="w-full rounded-xl" /></div>
            <div className="absolute right-[2%] top-[6%] w-[34%] rotate-[7deg] float-c drop-shadow-[0_30px_40px_rgba(0,0,0,.7)]"><Poster title="Avengers: Doomsday" year="2026" posterPath={pp['Avengers: Doomsday']} className="w-full rounded-xl" /></div>
            <div className="absolute left-[30%] top-[2%] w-[40%] float-a drop-shadow-[0_40px_50px_rgba(0,0,0,.8)]"><Poster title="Dune: Part Three" year="2026" posterPath={pp['Dune: Part Three']} className="w-full rounded-xl ring-1 ring-white/15" /></div>
            <div className="absolute left-0 bottom-[10%] island !rounded-2xl px-4 py-3 float-c">
              <p className="text-[11px] text-mute">Your pick · round 1</p>
              <p className="font-semibold text-sm">Dune: Part Three</p>
            </div>
            <div className="absolute right-0 bottom-[2%] island !rounded-2xl px-4 py-3 float-b">
              <p className="text-[11px] text-mute">Matchweek 3</p>
              <p className="font-semibold text-sm"><span className="text-[color:var(--up)]">Win · +3</span> <span className="num text-mute">48.6–41.2</span></p>
            </div>
          </div>
        </section>

        <section className="band band-curtain px-6 py-10 sm:px-12 sm:py-14" aria-labelledby="how-h">
          <p className="eyebrow">How it works</p>
          <h2 id="how-h" className="hd text-5xl sm:text-7xl mt-2">Three reels. <span className="accent-gold">One champion.</span></h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map(([n, t, d]) => (
              <li key={n} className="rounded-xl bg-black/25 border border-white/10 p-5">
                <span className="hd text-5xl accent-ember">{n}</span>
                <h3 className="hd text-3xl mt-2">{t}</h3>
                <p className="text-sm text-cream/80 mt-2">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="band band-cream px-6 py-10 sm:px-10" aria-labelledby="club-h">
            <p className="eyebrow">Cinema club</p>
            <h2 id="club-h" className="hd text-5xl sm:text-6xl mt-2">Every film you’ve <span className="accent-ember !text-[#8a5a1f]">seen.</span></h2>
            <p className="mt-4 text-sm max-w-md">Log a diary, keep a watchlist and a Top 10, get discovery picks, see your year in film and compare tastes with friends.</p>
            <div className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={() => go('diary')} className={`${PILL} bg-[#17141a] text-cream`}>Open your diary</button><button type="button" onClick={() => go('discover')} className={`${PILL} border border-[#17141a]`}>Discover</button></div>
          </section>
          <section className="band px-6 py-10 sm:px-10 band-night border" aria-labelledby="play-h">
            <p className="eyebrow !text-imax">Daily Matinee</p>
            <h2 id="play-h" className="hd text-5xl sm:text-6xl mt-2">Five games. <span className="accent-imax">New every day.</span></h2>
            <p className="mt-4 text-sm max-w-md text-cream/80">Six Degrees, Guess Who, Box Office Blackjack, Deep Cut and Poster Zoom, each on Easy, Medium and Cinephile.</p>
            <div className="mt-6 flex flex-wrap gap-3"><Go to="matinee" go={go} kind="ember">Play now</Go></div>
          </section>
        </div>

        <p className="text-xs text-mute text-center py-6">Film data from TMDB and Wikipedia. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </main>
    </div>
  );
}
