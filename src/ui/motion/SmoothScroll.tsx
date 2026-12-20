'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { gsap, reduced, ScrollTrigger } from './gsap';

const Ctx = createContext<Lenis | null>(null);
/** The page's Lenis instance, or null (reduced motion, or before mount). */
export const useLenis = () => useContext(Ctx);

let current: Lenis | null = null;
/** Jump to the top on a route change. Goes through Lenis so its internal position doesn't snap back. */
export function scrollToTop() {
  if (current) current.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}

/**
 * Lenis smooth scrolling for the whole app, driven by GSAP's ticker so ScrollTrigger and Lenis share one clock.
 * Touch keeps native scrolling (Lenis default). Off entirely under prefers-reduced-motion.
 * Scrollable panels inside the page keep working (allowNestedScroll); modal sheets also carry data-lenis-prevent.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const [lenis, setLenis] = useState<Lenis | null>(null);
  useEffect(() => {
    if (reduced()) return;
    const l = new Lenis({ lerp: 0.11, wheelMultiplier: 1, allowNestedScroll: true, autoRaf: false });
    current = l;
    l.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => l.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    setLenis(l);
    return () => { gsap.ticker.remove(tick); l.destroy(); current = null; setLenis(null); };
  }, []);
  return <Ctx.Provider value={lenis}>{children}</Ctx.Provider>;
}
