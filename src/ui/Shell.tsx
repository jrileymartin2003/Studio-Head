'use client';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { useAuth } from './Auth';
import { useProfile } from './useProfile';
import { RevealScope, useSplitReveal } from './motion/Reveal';
import { SiteFooter } from './SiteFooter';

export type Route = 'signin' | 'home' | 'hub' | 'draft' | 'pickup' | 'slate' | 'commish' | 'profile' | 'diary' | 'watchlist' | 'top10' | 'discover' | 'stats' | 'compare' | 'matinee';
export type NavItem = { id: Route; label: string; d: string };

export const STUDIO_NAV: NavItem[] = [
  { id: 'hub', label: 'League', d: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { id: 'draft', label: 'Greenlight room', d: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z' },
  { id: 'pickup', label: 'The pickup', d: 'M3 8l9-4 9 4-9 4-9-4zM3 8v9l9 4 9-4V8M12 12v9' },
  { id: 'slate', label: 'My slate', d: 'M4 5h16v14H4zM4 9h16M8 5v4m4-4v4m4-4v4' },
];
export const CLUB_NAV: NavItem[] = [
  { id: 'diary', label: 'Diary', d: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4zM9 8h6M9 12h6' },
  { id: 'watchlist', label: 'Watchlist', d: 'M6 3h12v18l-6-4-6 4V3z' },
  { id: 'top10', label: 'Top 10', d: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3' },
  { id: 'discover', label: 'Discover', d: 'M12 3l2.4 5.6L20 9.3l-4.2 3.9 1.2 5.8L12 16l-5 3 1.2-5.8L4 9.3l5.6-.7z' },
  { id: 'stats', label: 'Year in film', d: 'M4 20h16M7 20V11m5 9V5m5 15v-6' },
  { id: 'compare', label: 'Compare', d: 'M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 15h2a4 4 0 0 1 4 4v2' },
];
export const GAMES_NAV: NavItem[] = [
  { id: 'matinee', label: 'Daily Matinee', d: 'M4 4h16v4H4zM4 8l2-4m4 4l2-4m4 4l2-4M5 8v12h14V8M10 12l5 3-5 3z' },
];
// 'commish' is no longer in the menu (settings live on the league page), but old links to it still land on the studio side.
export const isStudio = (r: Route) => r === 'commish' || STUDIO_NAV.some((n) => n.id === r);
const MENU_D = 'M4 7h16M4 12h16M4 17h10';

export function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}


const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'in', 'on', 'to', 'for', 'at', 'by', '&']);
const titleCase = (t: string) => t.trim().split(' ').map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');

const sectionOf = (r: Route) => (r === 'signin' ? 'Your account' : r === 'profile' ? 'Profile' : isStudio(r) ? 'The Studio' : r === 'matinee' ? 'Daily Matinee' : 'Cinema club');
const today = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** The wordmark: set in the display face, tight. One mark everywhere (masthead, home cover, mobile bar). */
export function Wordmark({ className = '' }: { className?: string }) {
  return <span className={`font-display font-semibold uppercase tracking-[.42em] whitespace-nowrap hal ${className}`}>Studio <span className="text-gold">Head</span></span>;
}

/** A masthead dropdown: a sheet of links under a text label. Opens on hover (mouse) or click/tap, closes on outside click, Escape or choosing an item. */
function Dropdown({ label, active, items, route, go, off, align = 'left', panel, children }: {
  label: string; active: boolean; items?: NavItem[]; route?: Route; go?: (r: Route) => void; off?: (r: Route) => boolean; align?: 'left' | 'right'; panel?: boolean; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hover = (on: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    if (on) setOpen(true); else timer.current = setTimeout(() => setOpen(false), 160);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc); window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); window.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={ref} className="relative" onPointerEnter={(e) => e.pointerType === 'mouse' && hover(true)} onPointerLeave={(e) => e.pointerType === 'mouse' && hover(false)}>
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={(e) => { const mouse = (e.nativeEvent as PointerEvent).pointerType === 'mouse'; setOpen((o) => (mouse ? true : !o)); }}
        className={`px-3 py-2 font-cond text-[15px] font-semibold uppercase tracking-[.16em] inline-flex items-center gap-1.5 transition-colors ${active ? 'nav-on' : 'text-ink hover:text-gold'}`}>
        {label}<svg viewBox="0 0 12 12" className={`size-3 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
      </button>
      {open && (
        <div className={`absolute top-full pt-2 z-40 animate-pop ${align === 'right' ? 'right-0' : 'left-0'}`}>
          <div data-lenis-prevent className={`island-card drop ${panel ? 'p-5' : 'py-2 min-w-[260px]'}`}>
            {panel ? children : (items ?? []).map((n) => (
              <button key={n.id} type="button" disabled={off?.(n.id)} onClick={() => { setOpen(false); go?.(n.id); }} aria-current={route === n.id ? 'page' : undefined}
                className={`group w-full flex items-center gap-3 px-5 py-2.5 text-left font-display text-[22px] tracking-[.06em] font-semibold disabled:opacity-35 disabled:cursor-not-allowed transition-colors ${route === n.id ? 'text-gold' : 'text-ink hover:text-gold'}`}>
                <span className="transition-transform duration-300 group-hover:translate-x-1">{n.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** The magazine around every screen: a running masthead, the page headline on a heavy rule, then the article.
 *  Phones get a slim masthead, a bottom bar for the current section and a full-page contents sheet. */
export function Shell({ route, go, disabled = [], title, mobileInfo, sidebarTop, sidebarBottom, footer, children }: {
  route: Route; go: (r: Route) => void; disabled?: Route[]; title: string; mobileInfo?: React.ReactNode;
  sidebarTop?: React.ReactNode; sidebarBottom?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const { profile } = useProfile();
  const auth = useAuth();
  const accountBtn = (cls: string) => auth.configured && (auth.ready || !!auth.user) && (auth.user
    ? <button type="button" onClick={() => { auth.signOut(); }} className={cls}>Sign out</button>
    : <button type="button" onClick={() => go('signin')} aria-current={route === 'signin' ? 'page' : undefined} className={cls}>Sign in</button>);
  const who = profile ? { name: profile.displayName, sub: `@${profile.username}`, src: profile.photo } : { name: 'Create your profile', sub: 'Username and photo', src: null };
  const off = (id: Route) => disabled.includes(id);
  const bar = (isStudio(route) ? STUDIO_NAV : route === 'matinee' ? GAMES_NAV : CLUB_NAV.filter((n) => ['diary', 'top10', 'discover'].includes(n.id)));
  const inBar = bar.some((n) => n.id === route);
  const heading = titleCase(title);
  const titleRef = useSplitReveal<HTMLHeadingElement>(title);
  // Every view names itself in the browser tab, so tabs, history and bookmarks can be told apart.
  useEffect(() => { document.title = `${heading} · Studio Head`; }, [heading]);
  // The full opening credit is for the front doors (the league, the matinee); task pages get a shorter title so the work starts on the first screen.
  const big = route === 'hub' || route === 'matinee';
  return (
    <div className="min-h-screen overflow-x-clip">
      <header style={{ viewTransitionName: 'masthead' }} className="hidden lg:block sticky top-0 z-30 bg-bg/90 backdrop-blur-md border-b border-line" aria-label="Primary">
        <div className="max-w-[1360px] mx-auto px-8 h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-6">
          <h1 className="justify-self-start"><button type="button" onClick={() => go('home')} aria-label="Studio Head home" className="hover:text-gold transition-colors"><Wordmark className="text-[20px]" /></button></h1>
          <nav className="flex items-center gap-1" aria-label="Sections">
            <Dropdown label="The Studio" active={isStudio(route)} items={STUDIO_NAV} route={route} go={go} off={off} />
            <Dropdown label="Cinema club" active={CLUB_NAV.some((n) => n.id === route)} items={CLUB_NAV} route={route} go={go} off={off} />
            <button type="button" onClick={() => go('matinee')} aria-current={route === 'matinee' ? 'page' : undefined}
              className={`px-3 py-2 font-cond text-[15px] font-semibold uppercase tracking-[.16em] transition-colors ${route === 'matinee' ? 'nav-on' : 'text-ink hover:text-gold'}`}>Daily Matinee</button>
          </nav>
          <div className="flex items-center gap-1 justify-self-end">
            {(sidebarTop || sidebarBottom) && (
              <Dropdown label={sidebarTop ? 'Season' : 'About'} active={false} align="right" panel>
                <div className="flex flex-col gap-4 w-[300px]">{sidebarTop}{sidebarBottom}</div>
              </Dropdown>
            )}
            {accountBtn('px-3 py-2 font-cond text-[15px] font-semibold uppercase tracking-[.16em] text-ink hover:text-gold transition-colors')}
            <button type="button" onClick={() => go('profile')} aria-current={route === 'profile' ? 'page' : undefined} aria-label={profile ? `Your profile, @${profile.username}` : 'Create your profile'}
              className="ml-2 flex items-center gap-2.5 pl-1 pr-1 py-1 group">
              <span className="text-right hidden xl:block"><span className="block text-sm font-medium leading-tight clamp1 group-hover:text-gold transition-colors">{who.name}</span><span className="block text-[11px] text-mute clamp1">{who.sub}</span></span>
              <Avatar name={who.name} src={who.src} size={36} />
            </button>
          </div>
        </div>
      </header>

      <header style={{ viewTransitionName: 'masthead' }} className="lg:hidden sticky top-0 z-30 bg-bg/90 backdrop-blur-md border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <h1><button type="button" onClick={() => go('home')} aria-label="Studio Head home"><Wordmark className="text-[16px]" /></button></h1>
          <div className="flex items-center gap-3">{mobileInfo}<button type="button" onClick={() => go('profile')} aria-label={profile ? `Your profile, @${profile.username}` : 'Create your profile'} className="rounded-full size-11 grid place-items-center -mr-1.5"><Avatar name={who.name} src={who.src} size={34} /></button></div>
        </div>
      </header>

      <RevealScope as="main" className="px-[max(16px,env(safe-area-inset-left))] sm:px-6 lg:px-8 pt-4 lg:pt-6 pb-32 lg:pb-20 max-w-[1360px] w-full mx-auto flex flex-col gap-12 sm:gap-16">
        {/* The page title is an opening credit on the page itself, under one soft lamp: no frame. */}
        <section className={`relative ${big ? 'pt-4 sm:pt-8 pb-2 sm:pb-4' : 'pt-2 sm:pt-4'}`} aria-label="Page title">
          <span aria-hidden="true" className="absolute -inset-x-24 -top-24 h-[340px] pointer-events-none" style={{ background: 'radial-gradient(45% 60% at 22% 45%, rgba(211,155,82,.16), transparent 70%)' }} />
          <h2 key={title} ref={titleRef} className={`relative titlecard ${big ? 'text-[clamp(44px,7vw,108px)]' : 'text-[clamp(36px,4.6vw,64px)]'}`}><span className="jit">{heading}</span></h2>
          <p className="relative aside mt-2 sm:mt-3">{sectionOf(route)} · {today()}</p>
        </section>
        {children}
        {footer}
        <SiteFooter />
      </RevealScope>

      <nav style={{ gridTemplateColumns: `repeat(${bar.length + 1}, minmax(0, 1fr))` }} className="lg:hidden fixed z-40 inset-x-0 bottom-0 bg-bg/95 backdrop-blur-md border-t border-line grid pb-[env(safe-area-inset-bottom)]" aria-label="Views">
        {bar.map((n) => (
          <button key={n.id} onClick={() => go(n.id)} aria-current={route === n.id ? 'page' : undefined} disabled={off(n.id)}
            className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors disabled:opacity-35 ${route === n.id ? 'text-ink' : 'text-mute'}`}>
            {route === n.id && <span className="absolute top-0 inset-x-3 h-[3px] bg-gold" aria-hidden="true" />}
            <Icon d={n.d} /><span className="clamp1 max-w-full px-1">{n.label}</span>
          </button>
        ))}
        <button onClick={() => setMenu(true)} aria-haspopup="dialog" className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium ${inBar ? 'text-mute' : 'text-ink'}`}>
          {!inBar && <span className="absolute top-0 inset-x-3 h-[3px] bg-gold" aria-hidden="true" />}<Icon d={MENU_D} />Contents
        </button>
      </nav>

      {menu && <ContentsSheet route={route} go={go} off={off} onClose={() => setMenu(false)} className="lg:hidden" />}
    </div>
  );
}

/** The phone contents sheet: every section, set in display type on the black spread. Shared by the app shell and the home cover. */
export function ContentsSheet({ route, go, off = () => false, onClose, className = '' }: {
  route: Route; go: (r: Route) => void; off?: (r: Route) => boolean; onClose: () => void; className?: string;
}) {
  const { profile } = useProfile();
  const auth = useAuth();
  const closeRef = useRef<HTMLButtonElement>(null);
  const who = profile ? { name: profile.displayName, sub: `@${profile.username}`, src: profile.photo } : { name: 'Create your profile', sub: 'Username and photo', src: null };
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeFn.current();
    window.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { window.removeEventListener('keydown', onKey); document.documentElement.style.overflow = ''; opener?.focus?.(); };
  }, []);
  const pick = (r: Route) => { onClose(); go(r); };
  return (
    <div data-lenis-prevent role="dialog" aria-modal="true" aria-label="All sections" className={`fixed inset-0 z-50 band-curtain overflow-y-auto animate-rise pt-[env(safe-area-inset-top)] pb-[max(24px,env(safe-area-inset-bottom))] ${className}`}>
      <div className="h-14 px-4 flex items-center justify-between border-b border-line">
        <button type="button" onClick={() => pick('home')} aria-label="Studio Head home"><Wordmark className="text-[16px]" /></button>
        <button ref={closeRef} type="button" aria-label="Close" className="size-11 grid place-items-center -mr-2" onClick={onClose}><svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
      </div>
      <div className="px-4">
        {([['The Studio', STUDIO_NAV], ['Cinema club', CLUB_NAV], ['Daily Matinee', GAMES_NAV]] as [string, NavItem[]][]).map(([label, items]) => (
          <div key={label} className="mt-7">
            <p className="text-[13px] text-mute border-b border-line pb-2 mb-1">{label}</p>
            {items.map((n) => (
              <button key={n.id} type="button" disabled={off(n.id)} onClick={() => pick(n.id)} aria-current={route === n.id ? 'page' : undefined}
                className={`block w-full text-left font-display font-semibold uppercase tracking-[.08em] text-[32px] py-1.5 disabled:opacity-35 ${route === n.id ? 'text-gold' : 'text-ink'}`}>{n.label}</button>
            ))}
          </div>
        ))}
        <div className="mt-9 border-t border-line pt-4 flex items-center justify-between gap-3">
          <button type="button" onClick={() => pick('profile')} className="flex items-center gap-3 text-left min-w-0"><Avatar name={who.name} src={who.src} size={40} /><span className="min-w-0"><span className="block font-medium clamp1">{who.name}</span><span className="block text-xs text-mute clamp1">{who.sub}</span></span></button>
          {auth.configured && (auth.ready || !!auth.user) && (auth.user
            ? <button type="button" onClick={() => { auth.signOut(); }} className="shrink-0 pill border border-ink px-4 py-2 text-sm font-medium">Sign out</button>
            : <button type="button" onClick={() => pick('signin')} className="shrink-0 pill border border-ink px-4 py-2 text-sm font-medium">Sign in</button>)}
        </div>
        <nav aria-label="Legal" className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-mute">
          <a href="/terms" className="underline underline-offset-4">Terms</a><a href="/privacy" className="underline underline-offset-4">Privacy</a><a href="/credits" className="underline underline-offset-4">Credits</a><a href="/contact" className="underline underline-offset-4">Contact</a>
        </nav>
      </div>
    </div>
  );
}
