'use client';
import { useEffect, useRef } from 'react';
import { gsap, reduced } from './gsap';

/**
 * Numbers that roll to their value: on first view from zero, then from the old value whenever it changes
 * (a simulated weekend lands, a lineup is saved). Same idea as React Bits' CountUp, built on GSAP so the app
 * doesn't need a second animation library. Text is always the final value for screen readers.
 */
export function CountUp({ value, format, className, duration = 1.1 }: { value: number; format: (n: number) => string; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const fmt = useRef(format);
  fmt.current = format;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const write = (n: number) => { el.textContent = fmt.current(n); };
    if (reduced() || !Number.isFinite(value)) { shown.current = value; write(value); return; }
    const state = { n: shown.current ?? 0 };
    let tween: gsap.core.Tween | null = null;
    const run = () => { tween = gsap.to(state, { n: value, duration, ease: 'power3.out', onUpdate: () => write(state.n), onComplete: () => { shown.current = value; write(value); } }); };
    if (shown.current === null) {
      write(0);
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run(); } });
      io.observe(el);
      return () => { io.disconnect(); tween?.kill(); };
    }
    run();
    return () => { tween?.kill(); shown.current = state.n; };
  }, [value, duration]);
  return <span className={className}><span ref={ref} aria-hidden="true">{format(value)}</span><span className="sr-only">{format(value)}</span></span>;
}
