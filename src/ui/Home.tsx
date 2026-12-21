'use client';
import { SiteFooter } from './SiteFooter';
import { useAuth } from './Auth';
import type { Route } from './Shell';
import { ContentsSheet, Wordmark } from './Shell';
import { useEffect, useRef, useState } from 'react';
import { Poster } from './Atoms';
import Magnet from './bits/Magnet';
import { gsap, reduced, useGSAP } from './motion/gsap';
import { RevealScope } from './motion/Reveal';

/** This season's cover films (2027), with caption facts from the demo release pool (Wikipedia, as of Dec 14, 2026). */
const COVER = [
  ['The Exorcist: Martyrs', 'Mike Flanagan', 'Mar 12', '2027'],
  ['Star Wars: Starfighter', 'Shawn Levy', 'May 28', '2027'],
  ['A Quiet Place Part III', 'John Krasinski', 'Jul 30', '2027'],
  ['Avengers: Secret Wars', 'Anthony and Joe Russo', 'Dec 17', '2027'],
  ['The Legend of Zelda', 'Wes Ball', 'Apr 30', '2027'],
  ['Man of Tomorrow', 'James Gunn', 'Jul 9', '2027'],
  ['Spider-Man: Beyond the Spider-Verse', 'Bob Persichetti and Justin K. Thompson', 'Jun 18', '2027'],
  ['The Mummy: Book of the Dead', 'Matt Bettinelli-Olpin and Tyler Gillett', 'Oct 15', '2027'],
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

/** A season, one frame each. Each frame is an undeveloped print: hover it (or scroll it to the middle of a phone screen)
 *  and the picture draws itself in, the colour comes up and a sin surfaces in grease pencil. */
const WEEK = [
  ['DRAFT DAY', 'GREED', 'The draft. Snake order, three to five tentpoles each. Tentpoles score extra all season.', '#4a3a24', 'var(--gold)',
    'M18 50h84v48H18zM18 50l78-22 4 11-78 22M34 45l9 13M52 40l9 13M70 35l9 13M88 30l7 11M30 70h40M30 82h28'],
  ['THURSDAY', 'PRIDE', 'The wire closes. Blind bids on films opening soon lock at 6 PM Eastern, then every bid comes out.', '#24403b', 'var(--imax)',
    'M16 34h88v56H16zM16 34l44 32 44-32M16 90l32-26M104 90L72 64M60 58a9 9 0 1 0 0 18 9 9 0 1 0 0-18'],
  ['FRIDAY', 'ENVY', 'Opening night. Your films hit theaters.', '#4a2420', 'var(--ember)',
    'M16 40h88v12a8 8 0 0 0 0 16v12H16V68a8 8 0 0 0 0-16zM74 40v40M28 54h34M28 66h24'],
  ['SUNDAY', 'WRATH', 'The numbers come in. Every studio is ranked on its weekend, and first place earns the most.', '#2a3448', 'var(--cream)',
    'M14 98h92M28 98V78M46 98V62M64 98V72M82 98V46M22 70l22-18 18 10 32-32M84 30h10v10'],
  ['THE LAST DAY', 'SLOTH', 'Awards night. The highest total at the end of the season is crowned Studio Head.', '#3d3a26', 'var(--gold)',
    'M40 24h40v22a20 20 0 0 1-40 0zM40 30H28v6a12 12 0 0 0 12 12M80 30h12v6a12 12 0 0 1-12 12M60 66v14M46 80h28v8H46zM40 88h40v10H40zM60 30l3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1z'],
] as const;

/** Develop each frame once: on hover with a mouse, or as it crosses the middle of the screen on touch. Reduced motion shows every print developed. */
function useDevelop(count: number) {
  const [dev, setDev] = useState<boolean[]>(() => Array(count).fill(false));
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  const mark = (i: number) => setDev((d) => (d[i] ? d : d.map((v, j) => v || j === i)));
  useEffect(() => {
    if (reduced()) { setDev(Array(count).fill(true)); return; }
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) mark(Number((e.target as HTMLElement).dataset.i)); }), { rootMargin: '-38% 0px -38% 0px' });
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [count]);
  return { dev, refs, mark };
}

const Primary = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="press bg-gold text-[color:var(--on-gold)] px-6 py-4 font-cond text-[13px] font-semibold uppercase tracking-[.14em] hover:brightness-110 transition-[filter]">{children}</button>
);
const Secondary = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="press border border-[#6d6a62] px-6 py-[15px] font-cond text-[13px] font-semibold uppercase tracking-[.14em] hover:border-ink transition-colors">{children}</button>
);
const GAMES = ['Six Degrees', 'Guess Who', 'Box Office Blackjack', 'Deep Cut', 'Poster Zoom', 'Writers Room'];
/** Same names as the masthead inside the app. */
const NAV: [Route, string][] = [['hub', 'The Studio'], ['diary', 'Cinema club'], ['matinee', 'Daily Matinee']];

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
  const [menu, setMenu] = useState(false);
  const { dev, refs, mark } = useDevelop(WEEK.length);
  const pick = COVER[new Date().getDate() % COVER.length];
  return (
    <div ref={page} className="min-h-screen overflow-x-clip">
      <header style={{ viewTransitionName: 'masthead' }} className="sticky top-0 z-30 bg-bg/90 backdrop-blur-md border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4">
          <a href="/" aria-label="Studio Head home" className="hover:text-gold transition-colors"><Wordmark className="text-[16px] sm:text-[20px]" /></a>
          <nav className="hidden md:flex items-center gap-1 font-cond text-[13px] font-semibold uppercase tracking-[.14em]" aria-label="Sections">
            {NAV.map(([r, l]) => <button key={r} type="button" onClick={() => go(r)} className="px-3 py-2 uppercase hover:text-gold transition-colors">{l}</button>)}
          </nav>
          <div className="flex items-center gap-1">
            {auth.configured && auth.ready && (auth.user
              ? <button type="button" onClick={() => { auth.signOut(); }} className="px-3 py-2 font-cond text-[13px] font-semibold uppercase tracking-[.14em] hover:text-gold">Sign out</button>
              : <button type="button" onClick={() => go('signin')} className="px-3 py-2 font-cond text-[13px] font-semibold uppercase tracking-[.14em] hover:text-gold">Sign in</button>)}
            <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-expanded={menu} className="md:hidden -mr-2 h-11 px-2 inline-flex items-center gap-2 font-cond text-[13px] font-semibold uppercase tracking-[.14em] hover:text-gold">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" /></svg>Menu
            </button>
          </div>
        </div>
      </header>
      {menu && <ContentsSheet route="home" go={go} onClose={() => setMenu(false)} className="md:hidden" />}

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
            <p data-credit className="standfirst text-[20px] sm:text-[26px] max-w-[30ch]">Draft the year’s pictures. Bid on a new one every week. Every Sunday, the numbers come in.</p>
            <div data-credit className="flex flex-wrap gap-4 justify-center">
              <Magnet magnetStrength={4} maxOffset={8}><Primary onClick={() => go('draft')}>Start drafting</Primary></Magnet>
              <Secondary onClick={() => go('matinee')}>Today’s matinee</Secondary>
            </div>
            <p data-credit className="aside !text-[15px] -mt-1">Free to play. Try a practice draft against bots, no sign-up needed.</p>
          </div>
          <p aria-hidden="true" className="absolute left-6 bottom-4 label !text-[#9a968c] z-[1]">▸ 07  Safety film  2027  ▸ 07A</p>
        </section>

        <section className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 flex flex-col gap-8" aria-labelledby="week-h">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="week-h" className="titlecard text-[clamp(36px,4vw,56px)]">The season</h2>
            <p className="label">
              <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">Hover a frame to develop it. Look closely.</span>
              <span className="[@media(hover:hover)_and_(pointer:fine)]:hidden">Scroll slowly. Each frame develops. Look closely.</span>
            </p>
          </div>
          <ol className="flex flex-wrap gap-4 px-4 py-7" style={{ background: 'repeating-linear-gradient(90deg, #0a0b09 0 14px, transparent 14px 30px) 0 8px / 100% 10px no-repeat, repeating-linear-gradient(90deg, #0a0b09 0 14px, transparent 14px 30px) 0 calc(100% - 8px) / 100% 10px no-repeat, #26271f' }}>
            {WEEK.map(([day, sin, what, tint, ink, art], i) => {
              const last = i === WEEK.length - 1;
              return (
              <li key={day} ref={(el) => { refs.current[i] = el; }} data-i={i} data-reveal data-dev={dev[i] || undefined} onPointerEnter={(e) => e.pointerType === 'mouse' && mark(i)}
                className={`frame relative p-5 flex flex-col justify-between ${last ? 'flex-[1_1_100%] min-h-[230px] sm:min-h-[260px]' : 'flex-[1_1_200px] min-h-[250px]'}`}>
                <span aria-hidden="true" className="still absolute inset-0" style={{ background: `radial-gradient(70% 70% at 60% 30%, ${tint}, #121310)` }} />
                <svg aria-hidden="true" viewBox="0 0 120 120" className={`art absolute pointer-events-none ${last ? 'right-[6%] top-1/2 -translate-y-1/2 w-[min(42%,220px)]' : 'right-3 top-9 w-[92px]'}`} fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={art} className="latent" />
                  <path d={art} pathLength={1} className="draw" />
                </svg>
                <span className="relative flex justify-between label !text-[10px]"><span>Frame 0{i + 1}</span><span className="sin !text-ember">{sin}</span></span>
                <span className={`relative flex flex-col gap-2.5 ${last ? 'max-w-[46ch] sm:max-w-[52%]' : ''}`}>
                  <span className="titlecard text-[28px] !tracking-[.14em]">{day}</span>
                  <span className="text-[13px] leading-relaxed text-mute">{what}</span>
                </span>
                {day === 'FRIDAY' && <>
                  <span aria-hidden="true" className="absolute inset-2 border-[3px] border-[#b8322a] -rotate-[4deg] pointer-events-none" style={{ borderRadius: '46% 54% 50% 50% / 52% 48% 52% 48%' }} />
                  <span aria-hidden="true" className="marker absolute right-1.5 -top-7 text-[17px] text-ember rotate-[8deg]">opening night</span>
                </>}
              </li>
              );
            })}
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
            <div className="flex flex-wrap gap-3"><button type="button" onClick={() => go('diary')} className="press bg-[#1d1b16] text-[#e6e1d1] px-6 py-4 font-cond text-[13px] font-semibold uppercase tracking-[.14em]">Open the diary</button><button type="button" onClick={() => go('discover')} className="press border border-[#1d1b16] px-6 py-[15px] font-cond text-[13px] font-semibold uppercase tracking-[.14em]">Discover</button></div>
            <svg aria-hidden="true" viewBox="0 0 60 80" className="absolute right-9 bottom-5 w-[54px] h-[72px] opacity-[.22] rotate-[18deg]"><g fill="none" stroke="#3a2a1e" strokeWidth="1.4"><ellipse cx="30" cy="40" rx="6" ry="9" /><ellipse cx="30" cy="40" rx="11" ry="16" /><ellipse cx="30" cy="41" rx="16" ry="23" /><ellipse cx="30" cy="42" rx="21" ry="30" /><ellipse cx="30" cy="43" rx="26" ry="36" /></g></svg>
          </div>
          <div className="band-night border relative flex-[1_1_480px] min-w-0 px-8 py-10 sm:px-11 flex flex-col gap-4">
            <p className="label">Daily Matinee</p>
            <h2 className="titlecard !normal-case !tracking-[.04em] text-[clamp(34px,3.6vw,46px)] !leading-[1.05]">Six games. A new print every morning.</h2>
            <p className="text-[13px] text-mute">{GAMES.join(', ')}. Easy, Medium or Cinephile.</p>
            <div><button type="button" onClick={() => go('matinee')} className="press border border-gold text-gold px-6 py-[15px] font-cond text-[13px] font-semibold uppercase tracking-[.14em] hover:bg-gold hover:text-[color:var(--on-gold)] transition-colors">Play</button></div>
          </div>
        </section>

        <footer className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 flex flex-col items-center gap-3 text-center">
          <button type="button" onClick={() => setBox((b) => !b)} aria-expanded={box} className="press inline-flex items-center gap-3 border border-[#4a3a24] text-[#c9a878] px-5 py-3.5 font-cond text-[13px] font-semibold uppercase tracking-[.14em]">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M3 8l9-4 9 4-9 4-9-4z" /><path d="M3 8v9l9 4 9-4V8" /><path d="M12 12v9" /></svg>What’s in the box?
          </button>
          {box && <p className="marker text-[19px] text-ember animate-rise">{pick[0]}, {pick[2]}. Draft it if you dare. <button type="button" onClick={() => go('draft')} className="underline">Open the draft</button></p>}
          <p className="titlecard text-[30px] !tracking-[.6em] text-mute mt-4">Fin</p>
        </footer>
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-8"><SiteFooter /></div>
      </RevealScope>
    </div>
  );
}
