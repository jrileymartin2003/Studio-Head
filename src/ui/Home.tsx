'use client';
import { useAuth } from './Auth';
import type { Route } from './Shell';
import { Wordmark } from './Shell';
import { useEffect, useRef, useState } from 'react';
import { Poster } from './Atoms';
import Magnet from './bits/Magnet';
import { gsap, reduced, useGSAP } from './motion/gsap';
import { RevealScope, useSplitReveal } from './motion/Reveal';

/** This season's cover films, with caption facts from the demo release pool (Wikipedia, as of Dec 2026). */
const COVER = [
  ['Werwulf', 'Robert Eggers', 'Dec 25', '2026'],
  ['Dune: Part Three', 'Denis Villeneuve', 'Dec 18', '2026'],
  ['Behemoth!', 'Tony Gilroy', 'Dec 4', '2026'],
  ['Avengers: Doomsday', 'Anthony and Joe Russo', 'Dec 18', '2026'],
  ['Artificial', 'Luca Guadagnino', 'Dec 25', '2026'],
  ['The Debut', 'Jesse Eisenberg', 'Dec 11', '2026'],
  ['Jumanji: Open World', 'Jake Kasdan', 'Dec 25', '2026'],
  ['The Gallerist', 'Cathy Yan', 'Dec 4', '2026'],
] as const;

/** Real poster art through the app's TMDB route. Missing art falls back to the generated title poster. */
function useCoverPosters() {
  const [paths, setPaths] = useState<Record<string, string | null>>({});
  useEffect(() => {
    let live = true;
    COVER.forEach(([t, , , y]) => {
      fetch(`/api/games/poster?title=${encodeURIComponent(t)}&year=${y}`).then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (live && j?.posterPath) setPaths((p) => ({ ...p, [t]: j.posterPath })); }).catch(() => {});
    });
    return () => { live = false; };
  }, []);
  return paths;
}

/** The cover moves: the poster strip slides sideways as you scroll, the nameplate tightens, the headline lifts. */
function useCoverScroll() {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    if (reduced()) return;
    gsap.from('[data-plate] > span', { yPercent: 100, duration: 1.4, ease: 'expo.out', delay: 0.05 });
    gsap.from('[data-strip] > *', { clipPath: 'inset(100% 0 0 0)', duration: 1.3, ease: 'expo.out', stagger: 0.06, delay: 0.35 });
    gsap.to('[data-strip]', { xPercent: -22, ease: 'none', scrollTrigger: { trigger: '[data-cover]', start: 'top 80%', end: 'bottom top', scrub: 0.8 } });
    gsap.to('[data-plate] > span', { letterSpacing: '-0.055em', ease: 'none', scrollTrigger: { trigger: '[data-plate]', start: 'top top', end: 'bottom top', scrub: 0.6 } });
  }, { scope: ref });
  return ref;
}

const STEPS = [
  ['Draft the slate', 'Snake-draft upcoming films with your league, 2 to 10 players. Every release in the year is fair game.'],
  ['Opening weekends score', 'Box office, critics and audience scores turn into points. Your commissioner can tune every weight.'],
  ['Win the season', 'Weekly head-to-heads, a season race, and an awards night to crown the Studio Head.'],
] as const;
const GAMES = ['Six Degrees', 'Guess Who', 'Box Office Blackjack', 'Deep Cut', 'Poster Zoom'];

const Primary = ({ onClick, children, invert }: { onClick: () => void; children: React.ReactNode; invert?: boolean }) => (
  <button type="button" onClick={onClick}
    className={`press pill px-6 py-3 text-[15px] font-medium transition-colors ${invert ? 'bg-white text-[#2433ff] hover:bg-ink hover:text-white' : 'bg-ink text-bg hover:bg-gold'}`}>{children}</button>
);
const Secondary = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="press pill px-6 py-3 text-[15px] font-medium border border-current hover:bg-ink hover:text-bg hover:border-ink transition-colors">{children}</button>
);

/** The landing page is the cover of the current issue: nameplate, cover story over this season's films, then the contents. */
export function Home({ go }: { go: (r: Route) => void }) {
  const auth = useAuth();
  const pp = useCoverPosters();
  const page = useCoverScroll();
  const coverH = useSplitReveal<HTMLHeadingElement>('home', { delay: 0.3, stagger: 0.07 });
  const date = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const strip = [...COVER, ...COVER.slice(0, 3)];
  return (
    <div ref={page} className="min-h-screen overflow-x-clip">
      <header style={{ viewTransitionName: 'masthead' }} className="sticky top-0 z-30 bg-bg/90 backdrop-blur-md border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4">
          <span className="text-[13px] font-medium hidden sm:block">The {date} issue</span>
          <Wordmark className="text-[22px] sm:hidden" />
          <nav className="hidden md:flex items-center gap-1 text-[15px] font-medium" aria-label="Sections">
            {([['hub', 'The Studio'], ['diary', 'Cinema club'], ['matinee', 'Daily Matinee']] as [Route, string][]).map(([r, l]) => (
              <button key={r} type="button" onClick={() => go(r)} className="px-3 py-2 hover:text-gold transition-colors">{l}</button>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            {auth.configured && auth.ready && (auth.user
              ? <button type="button" onClick={() => { auth.signOut(); }} className="px-3 py-2 text-[15px] font-medium hover:text-gold">Sign out</button>
              : <button type="button" onClick={() => go('signin')} className="px-3 py-2 text-[15px] font-medium hover:text-gold">Sign in</button>)}
            <button type="button" onClick={() => go('draft')} className="press pill bg-ink text-bg px-4 py-2 text-sm font-medium hover:bg-gold transition-colors">Enter the lobby</button>
          </div>
        </div>
      </header>

      <RevealScope as="main" className="pb-16">
        <h1 data-plate className="hidden sm:block overflow-hidden max-w-[1360px] mx-auto px-8 pt-6" aria-label="Studio Head">
          <span className="hd block text-[clamp(80px,19.6vw,290px)] leading-[.8] tracking-[-.04em] whitespace-nowrap" aria-hidden="true">Studio Head</span>
        </h1>

        <section data-cover className="field mt-4 sm:mt-6 overflow-hidden" aria-labelledby="home-h">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
            <h2 ref={coverH} id="home-h" className="hd text-[clamp(56px,9.4vw,150px)]">Run your own studio.</h2>
            <div className="flex flex-col gap-6 lg:pb-3">
              <p className="standfirst text-[19px] sm:text-[22px]">A fantasy league for movie fans. Draft the year’s releases, chase opening weekends, keep a film diary and play the daily matinee.</p>
              <div className="flex flex-wrap gap-3">
                <Magnet magnetStrength={4} maxOffset={8}><Primary invert onClick={() => go('draft')}>Start drafting</Primary></Magnet>
                <Secondary onClick={() => go('matinee')}>Play today’s matinee</Secondary>
              </div>
            </div>
          </div>
          <div className="pb-8 sm:pb-12 pl-4 sm:pl-8" aria-label="Films on this season’s slate">
            <ul data-strip className="flex gap-3 sm:gap-5 w-max">
              {strip.map(([t, dir, d, y], i) => (
                <li key={`${t}-${i}`} className="w-[150px] sm:w-[230px] shrink-0" aria-hidden={i >= COVER.length || undefined}>
                  <Poster title={t} year={y} posterPath={pp[t]} className="w-full" />
                  <p className="mt-2 text-[13px] leading-snug"><span className="font-semibold">{t}</span><br /><span className="text-mute">{dir} · {d}</span></p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-16 sm:pt-24" aria-labelledby="how-h">
          <div className="border-t-[3px] border-ink pt-4 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <h2 id="how-h" className="hd text-[clamp(44px,6vw,88px)]">How a season runs</h2>
            <ol className="grid gap-x-6 gap-y-8 sm:grid-cols-3">
              {STEPS.map(([t, d], i) => (
                <li key={t} data-reveal className="border-t border-line pt-3">
                  <span className="num text-sm text-mute">{i + 1} of 3</span>
                  <h3 className="hd text-[32px] mt-3">{t}</h3>
                  <p className="text-[15px] text-mute mt-3 max-w-[34ch]">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="spread mt-16 sm:mt-24 overflow-hidden" aria-labelledby="club-h">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 sm:py-20 grid gap-10 lg:grid-cols-2 lg:items-end">
            <h2 id="club-h" className="hd text-[clamp(52px,8vw,128px)]">Every film you’ve seen.</h2>
            <div>
              <p className="standfirst text-[19px] sm:text-[22px] max-w-[30ch]">The Cinema club keeps your diary, watchlist and Top 10, finds what to watch next and shows your year in film.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button type="button" onClick={() => go('diary')} className="press pill bg-white text-[#0e0e0d] px-6 py-3 text-[15px] font-medium hover:bg-gold hover:text-white transition-colors">Open your diary</button>
                <button type="button" onClick={() => go('discover')} className="press pill border border-white/60 px-6 py-3 text-[15px] font-medium hover:border-white transition-colors">Discover</button>
              </div>
            </div>
          </div>
          <div className="border-t border-line py-4 overflow-hidden" aria-hidden="true">
            <div className="ticker">
              {[0, 1].map((k) => (
                <p key={k} className="hd text-[34px] sm:text-[44px] whitespace-nowrap pr-10 text-mute">{COVER.map(([t]) => t).join('  ·  ')}  ·  </p>
              ))}
            </div>
          </div>
        </section>

        <section className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-16 sm:pt-24" aria-labelledby="play-h">
          <div className="border-t-[3px] border-ink pt-4 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <h2 id="play-h" className="hd text-[clamp(44px,6vw,88px)]">The Daily Matinee</h2>
              <p className="standfirst text-[19px] mt-5 max-w-[30ch]">Five film games, new every day, each on Easy, Medium and Cinephile.</p>
              <div className="mt-7"><Primary onClick={() => go('matinee')}>Play now</Primary></div>
            </div>
            <ul className="border-t border-line">
              {GAMES.map((g) => (
                <li key={g} data-reveal className="border-b border-line">
                  <button type="button" onClick={() => go('matinee')} className="group w-full flex items-center justify-between gap-4 py-3 text-left">
                    <span className="hd text-[clamp(32px,4.4vw,60px)] transition-[color,transform] duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:text-gold group-hover:translate-x-2">{g}</span>
                    <svg viewBox="0 0 24 24" className="size-7 shrink-0 transition-transform duration-500 group-hover:translate-x-1 group-hover:text-gold" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <footer className="max-w-[1360px] mx-auto px-4 sm:px-8 mt-20"><div className="border-t border-line pt-5 flex flex-wrap items-baseline justify-between gap-4">
          <Wordmark className="text-[28px]" />
          <p className="text-xs text-mute max-w-[60ch]">Film data from TMDB and Wikipedia. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </div></footer>
      </RevealScope>
    </div>
  );
}
