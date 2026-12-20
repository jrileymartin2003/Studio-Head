'use client';
import { useEffect, useRef } from 'react';
import { EASE, gsap, reduced, SplitText } from './gsap';

const SELECTOR = '.card, .band, .ticket, [data-reveal]';

/**
 * Wraps a page and lifts its cards and bands into place as they scroll into view (GSAP tweens, IntersectionObserver
 * triggers so late-loading data and layout shifts can't strand a card hidden). Cards mounted later, e.g. after
 * switching tabs, get the same entrance. Nested cards ride with their parent. Each element animates once.
 */
export function RevealScope({ as: Tag = 'div', className, children, ...rest }: { as?: 'div' | 'main'; className?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || reduced()) return;
    const seen = new WeakSet<Element>();
    let queue: Element[] = [];
    let flush = 0;
    const play = () => {
      flush = 0;
      const batch = queue; queue = [];
      gsap.fromTo(batch, { autoAlpha: 0, y: 28, scale: 0.985 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.9, ease: EASE, stagger: 0.07, clearProps: 'opacity,visibility,transform' });
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        queue.push(e.target);
      });
      if (queue.length && !flush) flush = requestAnimationFrame(play);
    }, { rootMargin: '0px 0px -8% 0px' });
    const scan = () => {
      root.querySelectorAll(SELECTOR).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        const parent = el.parentElement?.closest(SELECTOR);
        if (parent && root.contains(parent) && !el.hasAttribute('data-reveal')) return; // the parent's entrance carries it; [data-reveal] children cascade after it
        gsap.set(el, { autoAlpha: 0 });
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    return () => { mo.disconnect(); io.disconnect(); if (flush) cancelAnimationFrame(flush); };
  }, []);
  return <Tag ref={ref as React.Ref<never>} className={className} {...rest}>{children}</Tag>;
}

/**
 * Masked word-by-word rise for a heading that has coloured spans inside it (React Bits' SplitText takes plain
 * strings only). Re-runs when `text` changes, e.g. a new page title.
 */
export function useSplitReveal<T extends HTMLElement>(text: string, opts: { delay?: number; stagger?: number } = {}) {
  const ref = useRef<T>(null);
  const { delay = 0.05, stagger = 0.06 } = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let split: SplitText | null = null;
    let tween: gsap.core.Tween | null = null;
    let live = true;
    const go = () => {
      if (!live) return;
      split = new SplitText(el, { type: 'words', mask: 'words', wordsClass: 'split-word' });
      tween = gsap.from(split.words, { yPercent: 110, duration: 1, ease: EASE, stagger, delay, onComplete: () => split?.revert() });
    };
    (document.fonts?.ready ?? Promise.resolve()).then(go);
    return () => { live = false; tween?.kill(); split?.revert(); };
  }, [text, delay, stagger]);
  return ref;
}
