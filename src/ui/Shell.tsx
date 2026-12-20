'use client';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { useAuth } from './Auth';
import { useProfile } from './useProfile';
import { RevealScope, useSplitReveal } from './motion/Reveal';

export type Route = 'signin' | 'home' | 'hub' | 'draft' | 'slate' | 'commish' | 'profile' | 'diary' | 'watchlist' | 'top10' | 'discover' | 'stats' | 'compare' | 'matinee';
export type NavItem = { id: Route; label: string; d: string };

export const STUDIO_NAV: NavItem[] = [
  { id: 'hub', label: 'League', d: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { id: 'draft', label: 'Greenlight room', d: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z' },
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
const MENU_D = 'M4 7h16M4 12h16M4 17h16';

export function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}


const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'in', 'on', 'to', 'for', 'at', 'by', '&']);
const titleCase = (t: string) => t.trim().split(' ').map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');

/** A top-bar dropdown. Opens on click, closes on outside click, Escape or choosing an item. */
function Dropdown({ label, active, items, route, go, off, align = 'left', panel, children }: {
  label: string; active: boolean; items?: NavItem[]; route?: Route; go?: (r: Route) => void; off?: (r: Route) => boolean; align?: 'left' | 'right'; panel?: boolean; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hover = (on: boolean) => { // mouse only; touch keeps click-to-toggle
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
        className={`pill px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${active ? 'nav-on' : 'text-ink/85 hover:text-ink hover:bg-white/[.06]'} ${open && !active ? 'bg-white/[.06]' : ''}`}>
        {label}<svg viewBox="0 0 12 12" className={`size-3 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
      </button>
      {open && (
        <div className={`absolute top-full pt-3 z-40 animate-pop ${align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'}`}>
        <div data-lenis-prevent className={`island-card ${panel ? 'p-4' : 'p-2 min-w-[230px]'}`}>
          {panel ? children : (items ?? []).map((n) => (
            <button key={n.id} type="button" disabled={off?.(n.id)} onClick={() => { setOpen(false); go?.(n.id); }} aria-current={route === n.id ? 'page' : undefined}
              className={`w-full flex items-center gap-3 rounded-full px-4 py-2 text-left text-sm font-semibold disabled:opacity-35 disabled:cursor-not-allowed ${route === n.id ? 'nav-on' : 'text-ink hover:bg-white/[.06]'}`}><Icon d={n.d} />{n.label}</button>
          ))}
        </div>
        </div>
      )}
    </div>
  );
}

/** One top bar for the whole app: The Studio (fantasy league) and Cinema club. On phones: a bottom bar for the current side plus a Menu sheet with everything. */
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
  const profileBtn = (cls: string, size: number) => (
    <button type="button" onClick={() => go('profile')} aria-current={route === 'profile' ? 'page' : undefined} aria-label={profile ? `Your profile, @${profile.username}` : 'Create your profile'}
      className={`flex items-center gap-2.5 text-left transition-colors ${cls} ${route === 'profile' ? 'border-gold' : 'hover:border-mute'}`}>
      <Avatar name={who.name} src={who.src} size={size} /><span className="min-w-0"><span className="block font-semibold text-sm leading-tight clamp1">{who.name}</span><span className="block text-[11px] text-mute clamp1">{who.sub}</span></span>
    </button>
  );
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);
  const off = (id: Route) => disabled.includes(id);
  const words = titleCase(title).split(' ');
  const tail = words.length > 1 ? ` ${words[words.length - 1]}` : '';
  const head = words.length > 1 ? words.slice(0, -1).join(' ') : title;
  const bar = (isStudio(route) ? STUDIO_NAV : route === 'matinee' ? GAMES_NAV : CLUB_NAV.filter((n) => ['diary', 'top10', 'discover'].includes(n.id)));
  const inBar = bar.some((n) => n.id === route);
  const titleRef = useSplitReveal<HTMLHeadingElement>(title);
  return (
    <div className="min-h-screen">
      <header className="hidden lg:block sticky top-3 z-30 px-8 pt-3" aria-label="Primary">
        <div className="max-w-[1216px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="island h-14 px-5 flex items-center justify-self-start">
            <h1 className="hd text-2xl glow shrink-0"><button type="button" onClick={() => go('home')} aria-label="Studio Head home">Studio <span className="accent-gold">Head</span></button></h1>
          </div>
          <nav className="island h-14 px-2 flex items-center gap-1" aria-label="Sections">
            <Dropdown label="The Studio" active={isStudio(route)} items={STUDIO_NAV} route={route} go={go} off={off} />
            <Dropdown label="Cinema club" active={CLUB_NAV.some((n) => n.id === route)} items={CLUB_NAV} route={route} go={go} off={off} />
            <button type="button" onClick={() => go('matinee')} aria-current={route === 'matinee' ? 'page' : undefined}
              className={`pill px-4 py-2 text-sm font-semibold transition-colors ${route === 'matinee' ? 'nav-on' : 'text-ink/85 hover:text-ink hover:bg-white/[.06]'}`}>Daily Matinee</button>
          </nav>
          <div className="island h-14 pl-2 pr-2 flex items-center gap-1 justify-self-end">
            {(sidebarTop || sidebarBottom) && (
              <Dropdown label={sidebarTop ? 'Season' : 'About'} active={false} align="right" panel>
                <div className="flex flex-col gap-4 w-[280px]">{sidebarTop}{sidebarBottom}</div>
              </Dropdown>
            )}
            {accountBtn('pill px-4 py-2 text-sm font-semibold text-ink/85 hover:text-ink hover:bg-white/[.06]')}
            {profileBtn('pill pl-1 pr-4 py-1 hover:bg-white/[.06]', 34)}
          </div>
        </div>
      </header>

      <div className="min-w-0 flex flex-col">
        <header className="lg:hidden sticky z-30 top-[max(10px,env(safe-area-inset-top))] mx-3 mt-[max(10px,env(safe-area-inset-top))] island h-14 pl-5 pr-2 flex items-center justify-between gap-3">
          <h1 className="hd text-xl glow whitespace-nowrap"><button type="button" onClick={() => go('home')} aria-label="Studio Head home">Studio <span className="text-gold">Head</span></button></h1>
          <div className="flex items-center gap-3">{mobileInfo ?? <p className="label">{route === 'profile' ? 'Profile' : isStudio(route) ? 'The Studio' : route === 'matinee' ? 'Games' : 'Cinema club'}</p>}<button type="button" onClick={() => go('profile')} aria-label={profile ? `Your profile, @${profile.username}` : 'Create your profile'} className="rounded-full"><Avatar name={who.name} src={who.src} size={30} /></button></div>
        </header>
        <RevealScope as="main" className="flex-1 px-[max(16px,env(safe-area-inset-left))] sm:px-6 py-5 lg:pt-8 pb-32 lg:pb-12 lg:px-8 max-w-[1280px] w-full mx-auto flex flex-col gap-4">
          <section className="screen px-5 py-6 sm:px-9 sm:py-9" aria-label="Page title">
            <h2 key={title} ref={titleRef} className="hd text-[40px] sm:text-5xl lg:text-6xl mt-2 max-w-4xl">{head}<span className="accent-gold">{tail}</span></h2>
          </section>
          {children}
          {footer}
        </RevealScope>
      </div>

      <nav style={{ gridTemplateColumns: `repeat(${bar.length + 1}, minmax(0, 1fr))` }} className="lg:hidden fixed z-40 inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] island !rounded-[26px] grid gap-1 p-1.5" aria-label="Views">
        {bar.map((n) => (
          <button key={n.id} onClick={() => go(n.id)} aria-current={route === n.id ? 'page' : undefined} disabled={off(n.id)}
            className={`flex flex-col items-center gap-0.5 py-2 rounded-[20px] text-[11px] font-semibold transition-colors disabled:opacity-35 ${route === n.id ? 'nav-on' : 'text-mute'}`}><Icon d={n.d} /><span className="clamp1 max-w-full px-1">{n.label}</span></button>
        ))}
        <button onClick={() => setMenu(true)} aria-haspopup="dialog" className={`flex flex-col items-center gap-0.5 py-2 rounded-[20px] text-[11px] font-semibold ${inBar ? 'text-mute' : 'nav-on'}`}><Icon d={MENU_D} />Menu</button>
      </nav>

      {menu && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end pb-[env(safe-area-inset-bottom)]" onClick={() => setMenu(false)}>
          <div data-lenis-prevent role="dialog" aria-modal="true" aria-label="All sections" onClick={(e) => e.stopPropagation()} className="island-card m-3 w-full max-h-[85vh] overflow-y-auto p-4 animate-rise">
            <div className="flex items-center justify-between"><h3 className="font-display font-semibold text-xl">All sections</h3><button type="button" aria-label="Close" className="text-mute" onClick={() => setMenu(false)}>✕</button></div>
            <div className="mt-3" onClick={() => setMenu(false)}>{profileBtn('w-full rounded-md border border-line bg-panel2 px-2.5 py-2', 36)}</div>
            {auth.configured && <div className="mt-2" onClick={() => setMenu(false)}>{accountBtn('w-full rounded-full border border-line px-4 py-2.5 text-left font-semibold hover:bg-panel2/60')}</div>}
            {[['The Studio', STUDIO_NAV], ['Cinema club', CLUB_NAV], ['Games', GAMES_NAV]].map(([label, items]) => (
              <div key={label as string} className="mt-3 flex flex-col gap-0.5"><p className="label px-3 mb-1">{label as string}</p>
                {(items as NavItem[]).map((n) => (
                  <button key={n.id} disabled={off(n.id)} onClick={() => { setMenu(false); go(n.id); }} aria-current={route === n.id ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-left font-semibold disabled:opacity-35 ${route === n.id ? 'bg-panel2 text-gold' : 'text-ink hover:bg-panel2/60'}`}><Icon d={n.d} />{n.label}</button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
