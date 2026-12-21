'use client';
import { useAuth } from './Auth';
import type { Route } from './Shell';
import { Wordmark } from './Shell';
import { useEffect, useRef, useState } from 'react';
import { Poster } from './Atoms';
import Magnet from './bits/Magnet';
import { gsap, reduced, useGSAP } from './motion/gsap';
import { RevealScope } from './motion/Reveal';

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

/** Opening titles: the copy fades in like credits; the reel of posters slides sideways as you scroll. */
function useTitles() {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    if (reduced()) return;
    gsap.from('[data-credit]', { autoAlpha: 0, filter: 'blur(4px)', duration: 1.4, ease: 'power2.out', stagger: 0.35, delay: 0.2 });
    gsap.to('[data-strip]', { xPercent: -18, ease: 'none', scrollTrigger: { trigger: '[data-reel]', start: 'top bottom', end: 'bottom top', scrub: 0.8 } });
  }, { scope: ref });
  return ref;
}

/** The week of a season, one frame each. Hover a frame and a sin surfaces in grease pencil. */
const WEEK = [
  ['MONDAY', 'GREED', 'The draft. Snake order, 2 to 10 studios, every release of the year on the table.', '#4a3a24'],
  ['WEDNESDAY', 'PRIDE', 'Set your screens. One film per genre, the rest wait on the backlot.', '#24403b'],
  ['FRIDAY', 'ENVY', 'Opening night. Your films hit theaters.', '#4a2420'],
  ['SUNDAY', 'WRATH', 'The numbers come in. Box office, critics, audiences.', '#2a3448'],
  ['THE LAST DAY', 'SLOTH', 'One studio left standing. Awards night crowns the Studio Head.', '#3d3a26'],
] as const;

const Primary = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="press bg-gold text-[color:var(--on-gold)] px-6 py-4 text-[12px] uppercase tracking-[.32em] hover:brightness-110 transition-[filter]">{children}</button>
);
const Secondary = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="press border border-[#6d6a62] px-6 py-[15px] text-[12px] uppercase tracking-[.32em] hover:border-ink transition-colors">{children}</button>
);
const GAMES = ['Six Degrees', 'Guess Who', 'Box Office Blackjack', 'Deep Cut', 'Poster Zoom'];
const NAV: [Route, string][] = [['hub', 'The League'], ['draft', 'Greenlight Room'], ['diary', 'Cinema Club'], ['matinee', 'Daily Matinee']];

/** Film damage over the title frame: grain, scratches that jump, dust for a frame, a hair in the gate, a slipping frame line. */
function Damage() {
  return (
    <>
      <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none opacity-[.2] mix-blend-screen"><filter id="herograin"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter><rect width="100%" height="100%" filter="url(#herograin)" /></svg>
      <svg aria-hidden="true" className="scr absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 600" preserveAspectRatio="none"><path d="M402 0 C404 120 399 260 403 380 S400 540 404 600" stroke="rgba(240,236,224,.55)" strokeWidth="1.2" fill="none" /><path d="M1011 0 C1009 90 1014 210 1010 330 C1008 400 1012 480 1011 600" stroke="rgba(240,236,224,.3)" strokeWidth="2" fill="none" /><path d="M713 140 C715 210 711 260 714 330" stroke="rgba(0,0,0,.6)" strokeWidth="1.5" fill="none" /></svg>
      <svg aria-hidden="true" className="dustA absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 600" preserveAspectRatio="none"><circle cx="212" cy="140" r="2.5" fill="#f2efe6" /><circle cx="1180" cy="420" r="1.8" fill="#000" /><path d="M860 90 q6 -4 9 3 q-3 6 -9 -3z" fill="#f2efe6" /><circle cx="530" cy="510" r="3.2" fill="#000" /></svg>
      <svg aria-hidden="true" className="dustB absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 600" preserveAspectRatio="none"><circle cx="1302" cy="96" r="2.2" fill="#f2efe6" /><circle cx="96" cy="388" r="3" fill="#000" /><path d="M640 460 q10 -14 22 -6 q8 8 -4 14" stroke="#f2efe6" strokeWidth="1.3" fill="none" /><circle cx="990" cy="250" r="1.6" fill="#f2efe6" /></svg>
      <svg aria-hidden="true" viewBox="0 0 120 120" className="absolute right-4 top-4 w-[110px] h-[110px] pointer-events-none opacity-55"><path d="M118 4 C70 10 90 40 52 46 S20 80 34 118" stroke="#050505" strokeWidth="1.6" fill="none" /></svg>
      <div aria-hidden="true" className="slip absolute inset-x-0 h-[34px] pointer-events-none z-[2]" style={{ background: 'linear-gradient(#000 0 26px, rgba(240,236,224,.25) 26px 28px, #000 28px)' }} />
    </>
  );
}

/** The landing page plays like the opening titles of a rain-soaked thriller, then the week, the reel and the club. */
export function Home({ go }: { go: (r: Route) => void }) {
  const auth = useAuth();
  const pp = useCoverPosters();
  const page = useTitles();
  const [box, setBox] = useState(false);
  const pick = COVER[new Date().getDate() % COVER.length];
  return (
    <div ref={page} className="min-h-screen overflow-x-clip">
      <header style={{ viewTransitionName: 'masthead' }} className="sticky top-0 z-30 bg-bg/90 backdrop-blur-md border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4">
          <Wordmark className="text-[16px] sm:text-[20px]" />
          <nav className="hidden md:flex items-center gap-1 text-[12px] uppercase tracking-[.26em]" aria-label="Sections">
            {NAV.map(([r, l]) => <button key={r} type="button" onClick={() => go(r)} className="px-3 py-2 uppercase hover:text-gold transition-colors">{l}</button>)}
          </nav>
          <div className="flex items-center gap-1">
            {auth.configured && auth.ready && (auth.user
              ? <button type="button" onClick={() => { auth.signOut(); }} className="px-3 py-2 text-[12px] uppercase tracking-[.26em] hover:text-gold">Sign out</button>
              : <button type="button" onClick={() => go('signin')} className="px-3 py-2 text-[12px] uppercase tracking-[.26em] hover:text-gold">Sign in</button>)}
          </div>
        </div>
      </header>

      <RevealScope as="main" className="pb-16 flex flex-col gap-20 sm:gap-28">
        <section className="gate relative overflow-hidden min-h-[520px] sm:min-h-0 sm:aspect-[2.39/1] grid place-items-center border-b border-line" aria-labelledby="home-h"
          style={{ background: 'radial-gradient(40% 60% at 74% 28%, rgba(211,155,82,.30), transparent 70%), radial-gradient(60% 80% at 18% 100%, rgba(60,118,108,.42), transparent 70%), radial-gradient(30% 40% at 95% 95%, rgba(138,44,34,.25), transparent 70%), #10110e' }}>
          <Damage />
          <div className="relative z-[1] flex flex-col items-center gap-7 text-center px-5">
            <p data-credit className="eyebrow">A fantasy league for people who stay through the credits</p>
            <div className="relative">
              <p aria-hidden="true" className="ghost titlecard absolute inset-0 m-0 text-[clamp(56px,9.2vw,140px)] !text-[rgba(184,50,42,.38)] mix-blend-screen !shadow-none" style={{ textShadow: 'none' }}>Studio Head</p>
              <h1 id="home-h" className="titlecard relative text-[clamp(56px,9.2vw,140px)]"><span className="jit">Studio</span> <span className="jit text-gold" style={{ animationDelay: '-.08s' }}>Head</span></h1>
            </div>
            <p data-credit className="standfirst text-[20px] sm:text-[26px] max-w-[30ch]">Draft the year’s pictures. Watch the numbers come in. Seven days a week, someone’s studio falls.</p>
            <div data-credit className="flex flex-wrap gap-4 justify-center">
              <Magnet magnetStrength={4} maxOffset={8}><Primary onClick={() => go('draft')}>Start drafting</Primary></Magnet>
              <Secondary onClick={() => go('matinee')}>Today’s matinee</Secondary>
            </div>
          </div>
          <p aria-hidden="true" className="absolute left-6 bottom-4 label !text-[#9a968c] z-[1]">▸ 07  Safety film  2026  ▸ 07A</p>
        </section>

        <section className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 flex flex-col gap-8" aria-labelledby="week-h">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="week-h" className="titlecard text-[clamp(36px,4vw,56px)]">The week</h2>
            <p className="label">Hover a frame to develop it. Look closely.</p>
          </div>
          <ol className="flex flex-wrap gap-4 px-4 py-7" style={{ background: 'repeating-linear-gradient(90deg, #0a0b09 0 14px, transparent 14px 30px) 0 8px / 100% 10px no-repeat, repeating-linear-gradient(90deg, #0a0b09 0 14px, transparent 14px 30px) 0 calc(100% - 8px) / 100% 10px no-repeat, #26271f' }}>
            {WEEK.map(([day, sin, what, tint], i) => (
              <li key={day} data-reveal className="group relative flex-[1_1_200px] min-h-[250px] p-5 flex flex-col justify-between saturate-50 brightness-[.8] hover:saturate-100 hover:brightness-100 hover:-translate-y-1.5 transition-[filter,transform] duration-300"
                style={{ background: `radial-gradient(70% 70% at 60% 30%, ${tint}, #121310)` }}>
                <span className="flex justify-between label !text-[10px]"><span>Frame 0{i + 1}</span><span className="!text-ember opacity-0 group-hover:opacity-100 transition-opacity">{sin}</span></span>
                <span className="flex flex-col gap-2.5">
                  <span className="titlecard text-[28px] !tracking-[.14em]">{day}</span>
                  <span className="text-[13px] leading-relaxed text-mute">{what}</span>
                </span>
                {day === 'FRIDAY' && <>
                  <span aria-hidden="true" className="absolute inset-2 border-[3px] border-[#b8322a] -rotate-[4deg] pointer-events-none" style={{ borderRadius: '46% 54% 50% 50% / 52% 48% 52% 48%' }} />
                  <span aria-hidden="true" className="marker absolute right-1.5 -top-7 text-[17px] text-ember rotate-[8deg]">opening night</span>
                </>}
              </li>
            ))}
          </ol>
        </section>

        <section data-reel className="overflow-hidden" aria-labelledby="reel-h">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 flex flex-wrap items-baseline justify-between gap-3 mb-6">
            <h2 id="reel-h" className="titlecard text-[clamp(36px,4vw,56px)]">On this reel</h2>
            <p className="label">Films opening this season</p>
          </div>
          <div className="py-7" style={{ background: 'repeating-linear-gradient(90deg, #050505 0 12px, transparent 12px 26px) 0 9px / 100% 9px repeat-x, repeating-linear-gradient(90deg, #050505 0 12px, transparent 12px 26px) 0 calc(100% - 9px) / 100% 9px repeat-x, #1a1b16' }}>
            <ul data-strip className="flex gap-4 w-max pl-4 sm:pl-8">
              {[...COVER, ...COVER.slice(0, 3)].map(([t, dir, d, y], i) => (
                <li key={`${t}-${i}`} className="group w-[150px] sm:w-[210px] shrink-0" aria-hidden={i >= COVER.length || undefined}>
                  <div className="grayscale-[.65] brightness-[.8] group-hover:grayscale-0 group-hover:brightness-100 transition-[filter] duration-300"><Poster title={t} year={y} posterPath={pp[t]} className="w-full" /></div>
                  <p className="mt-2 text-[12px] leading-snug"><span className="font-display font-semibold text-[17px] tracking-[.04em]">{t}</span><br /><span className="text-mute">{dir} · {d}</span></p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 flex flex-wrap gap-7" aria-label="Cinema club and Daily Matinee">
          <div className="band-cream relative flex-[1_1_480px] min-w-0 py-10 pr-8 pl-[76px] sm:pr-11 flex flex-col gap-4 -rotate-[.5deg] shadow-[0_30px_60px_-30px_#000]">
            <span aria-hidden="true" className="absolute -top-[18px] right-[60px] w-[18px] h-[52px] border-[3px] border-[#9b9a92] border-b-transparent rounded-[10px] rotate-[4deg]" />
            <p className="label">Cinema club</p>
            <h2 className="font-display font-semibold text-[clamp(34px,3.6vw,46px)] leading-[1.05]">Every film you’ve seen, written down.</h2>
            <p className="marker text-[19px] text-[#5a1a12]">diary · watchlist · top 10 · your year in film</p>
            <div className="flex flex-wrap gap-3"><button type="button" onClick={() => go('diary')} className="press bg-[#1d1b16] text-[#e6e1d1] px-6 py-4 text-[12px] uppercase tracking-[.3em]">Open the diary</button><button type="button" onClick={() => go('discover')} className="press border border-[#1d1b16] px-6 py-[15px] text-[12px] uppercase tracking-[.3em]">Discover</button></div>
            <svg aria-hidden="true" viewBox="0 0 60 80" className="absolute right-9 bottom-5 w-[54px] h-[72px] opacity-[.22] rotate-[18deg]"><g fill="none" stroke="#3a2a1e" strokeWidth="1.4"><ellipse cx="30" cy="40" rx="6" ry="9" /><ellipse cx="30" cy="40" rx="11" ry="16" /><ellipse cx="30" cy="41" rx="16" ry="23" /><ellipse cx="30" cy="42" rx="21" ry="30" /><ellipse cx="30" cy="43" rx="26" ry="36" /></g></svg>
          </div>
          <div className="band-night border relative flex-[1_1_480px] min-w-0 px-8 py-10 sm:px-11 flex flex-col gap-4">
            <p className="label">Daily Matinee</p>
            <h2 className="titlecard !normal-case !tracking-[.04em] text-[clamp(34px,3.6vw,46px)] !leading-[1.05]">Five games. A new print every morning.</h2>
            <p className="text-[13px] text-mute">{GAMES.join(', ')}. Easy, Medium or Cinephile.</p>
            <div><button type="button" onClick={() => go('matinee')} className="press border border-gold text-gold px-6 py-[15px] text-[12px] uppercase tracking-[.3em] hover:bg-gold hover:text-[color:var(--on-gold)] transition-colors">Play</button></div>
          </div>
        </section>

        <footer className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 flex flex-col items-center gap-3 text-center">
          <button type="button" onClick={() => setBox((b) => !b)} aria-expanded={box} className="press inline-flex items-center gap-3 border border-[#4a3a24] text-[#c9a878] px-5 py-3.5 text-[12px] uppercase tracking-[.3em]">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M3 8l9-4 9 4-9 4-9-4z" /><path d="M3 8v9l9 4 9-4V8" /><path d="M12 12v9" /></svg>What’s in the box?
          </button>
          {box && <p className="marker text-[19px] text-ember animate-rise">{pick[0]}, {pick[2]}. Draft it if you dare. <button type="button" onClick={() => go('draft')} className="underline">Open the draft</button></p>}
          <p className="titlecard text-[30px] !tracking-[.6em] text-mute mt-4">Fin</p>
          <p className="text-[11px] text-mute max-w-[70ch]">Film data from TMDB and Wikipedia. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </footer>
      </RevealScope>
    </div>
  );
}
