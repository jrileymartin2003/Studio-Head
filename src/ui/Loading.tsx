'use client';
import { useEffect, useState } from 'react';

/** Loading screen: an old film leader counting down in black and white, a sweep going round once a second. */
export function Loading({ label = 'Loading the league…' }: { label?: string }) {
  const [n, setN] = useState(8);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(3); return; }
    const t = setInterval(() => setN((x) => (x <= 3 ? 8 : x - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <main className="min-h-screen grid place-items-center px-4 overflow-hidden relative bg-[#050505]" role="status" aria-live="polite" aria-label={label}>
      <div aria-hidden="true" className="absolute inset-y-0 left-0 w-[34px] sm:w-[46px] border-r border-[#1d1c1a]" style={{ background: 'repeating-linear-gradient(#050505 0 18px, #2b2a26 18px 40px) 50% 0 / 20px 100% no-repeat, #0d0d0c' }} />
      <div aria-hidden="true" className="absolute inset-y-0 right-0 w-[34px] sm:w-[46px] border-l border-[#1d1c1a]" style={{ background: 'repeating-linear-gradient(#050505 0 18px, #2b2a26 18px 40px) 50% 0 / 20px 100% no-repeat, #0d0d0c' }} />
      <div className="flex flex-col items-center gap-7">
        <div className="leader size-[200px] sm:size-[240px]" aria-hidden="true">
          <div className="leader-sweep" />
          <div className="absolute inset-x-0 top-1/2 h-[2px] -mt-px bg-[#111]" />
          <div className="absolute inset-y-0 left-1/2 w-[2px] -ml-px bg-[#111]" />
          <div className="absolute inset-[18px] rounded-full border-[3px] border-[#f2efe6]" />
          <div className="absolute inset-[36px] rounded-full border-2 border-[#f2efe6] bg-[#c9c5ba]" />
          <div className="absolute inset-0 grid place-items-center"><span className="font-display font-semibold text-[120px] sm:text-[140px] leading-none text-[#0a0a0a]">{n}</span></div>
        </div>
        <p className="label !text-[#8d8a82] text-center">{label.replace(/…$/, '')}</p>
      </div>
    </main>
  );
}
