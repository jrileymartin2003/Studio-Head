'use client';
import { useAuth } from './Auth';
import type { Route } from './Shell';

const PILL = 'pill px-5 py-2.5 font-semibold text-sm transition-[filter] hover:brightness-110';
const Go = ({ to, go, kind = 'gold', children }: { to: Route; go: (r: Route) => void; kind?: 'gold' | 'ember' | 'ghost'; children: React.ReactNode }) => (
  <button type="button" onClick={() => go(to)}
    className={`${PILL} ${kind === 'gold' ? 'bg-gold text-[color:var(--on-gold)]' : kind === 'ember' ? 'bg-ember text-[#2a0f03]' : 'border border-current'}`}>{children}</button>
);

const STEPS = [
  ['01', 'Draft the slate', 'Snake-draft upcoming films with your league, 2 to 10 players. Every release in the year is fair game.'],
  ['02', 'Opening weekends score', 'Box office, critics and audience scores turn into points. Your commissioner can tune every weight.'],
  ['03', 'Win the season', 'Weekly head-to-heads, a season race, and an awards night to crown the Studio Head.'],
] as const;

/** Landing page: a full-bleed IMAX screen, then banded sections for each side of the app. */
export function Home({ go }: { go: (r: Route) => void }) {
  const auth = useAuth();
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between gap-4 px-[max(16px,env(safe-area-inset-left))] sm:px-8 pt-[max(16px,env(safe-area-inset-top))] pb-3 max-w-[1280px] mx-auto">
        <span className="hd text-3xl glow">Studio <span className="accent-gold">Head</span></span>
        <nav className="hidden sm:flex gap-1 text-sm font-semibold" aria-label="Sections">
          {([['hub', 'The Studio'], ['diary', 'Cinema club'], ['matinee', 'Daily Matinee']] as [Route, string][]).map(([r, l]) => (
            <button key={r} type="button" onClick={() => go(r)} className="pill px-4 py-1.5 text-mute hover:text-ink hover:bg-panel2">{l}</button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {auth.configured && auth.ready && (auth.user
            ? <button type="button" onClick={() => { auth.signOut(); }} className="pill px-4 py-2 text-sm font-semibold text-mute hover:text-ink hover:bg-panel2">Sign out</button>
            : <button type="button" onClick={() => go('signin')} className="pill px-4 py-2 text-sm font-semibold text-mute hover:text-ink hover:bg-panel2">Sign in</button>)}
          <Go to="draft" go={go}>Enter the lobby</Go>
        </div>
      </header>

      <main className="px-[max(16px,env(safe-area-inset-left))] sm:px-8 max-w-[1280px] mx-auto flex flex-col gap-5 pb-10">
        <section className="screen px-6 py-14 sm:px-14 sm:py-24" aria-labelledby="home-h">
          <p className="eyebrow">Now showing</p>
          <h1 id="home-h" className="hd text-[56px] sm:text-8xl lg:text-[132px] mt-3 max-w-5xl">Run your own <span className="accent-ember">studio.</span> <span className="accent-imax">Big screen</span> <span className="accent-gold">rules.</span></h1>
          <p className="mt-6 max-w-xl text-base sm:text-lg text-cream/85">A fantasy league for movie fans. Draft the year’s releases, chase opening weekends, keep a film diary and play the daily matinee games.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Go to="draft" go={go}>Start drafting</Go>
            <Go to="matinee" go={go} kind="ghost">Play today’s matinee</Go>
          </div>
        </section>

        <section className="band band-curtain px-6 py-10 sm:px-12 sm:py-14" aria-labelledby="how-h">
          <p className="eyebrow">How it works</p>
          <h2 id="how-h" className="hd text-5xl sm:text-7xl mt-2">Three reels. <span className="accent-gold">One champion.</span></h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map(([n, t, d]) => (
              <li key={n} className="rounded-xl bg-black/25 border border-cream/15 p-5">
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
            <h2 id="club-h" className="hd text-5xl sm:text-6xl mt-2">Every film you’ve <span className="accent-ember !text-[#c2410c]">seen.</span></h2>
            <p className="mt-4 text-sm max-w-md">Log a diary, keep a watchlist and a Top 10, get discovery picks, see your year in film and compare tastes with friends.</p>
            <div className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={() => go('diary')} className={`${PILL} bg-[#2a1810] text-cream`}>Open your diary</button><button type="button" onClick={() => go('discover')} className={`${PILL} border border-[#2a1810]`}>Discover</button></div>
          </section>
          <section className="band px-6 py-10 sm:px-10 bg-[#0b1c26] border border-imax/30" aria-labelledby="play-h">
            <p className="eyebrow !text-imax">Daily Matinee</p>
            <h2 id="play-h" className="hd text-5xl sm:text-6xl mt-2">Five games. <span className="accent-imax">New every day.</span></h2>
            <p className="mt-4 text-sm max-w-md text-cream/80">Six Degrees, Guess Who, Box Office Blackjack, Deep Cut and Poster Zoom, each on Easy, Medium and Cinephile.</p>
            <div className="mt-6 flex flex-wrap gap-3"><Go to="matinee" go={go} kind="ember">Play now</Go></div>
          </section>
        </div>

        <footer className="site-foot px-6 sm:px-10 py-8 flex flex-wrap items-center gap-x-10 gap-y-4">
          <span className="grid place-items-center size-14 rounded-full bg-gold text-[color:var(--on-gold)] hd text-3xl" aria-hidden="true">S.</span>
          <div><p className="hd text-3xl">Studio Head</p><p className="text-sm text-cream/80">Draft the slate. Log the films. Play the matinee.</p></div>
          <p className="text-xs text-cream/70 sm:ml-auto max-w-sm">Film data from TMDB and Wikipedia. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </footer>
      </main>
    </div>
  );
}
