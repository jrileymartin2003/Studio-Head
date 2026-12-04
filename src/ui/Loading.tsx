/** Loading screen: a film reel rolls across the screen and leaves its strip of film behind. */
export function Loading({ label = 'Loading the league…' }: { label?: string }) {
  return (
    <main className="min-h-screen grid place-items-center px-4 overflow-hidden" role="status" aria-live="polite" aria-label={label}
      style={{ backgroundImage: 'radial-gradient(ellipse 60% 45% at 50% 50%, rgba(163,29,45,.28), transparent 70%)' }}>
      <div className="w-full max-w-[1400px]">
        <p className="eyebrow text-center">Now loading</p>
        <p className="hd text-5xl sm:text-7xl text-center mt-2">{label.replace(/…$/, '')}<span className="accent-gold">…</span></p>
        <div className="reel-track mt-14" aria-hidden="true">
          <div className="reel-film" />
          <div className="reel-wheel">
            <svg viewBox="0 0 100 100" className="size-full">
              <circle cx="50" cy="50" r="46" fill="#1a0a0d" stroke="#f2b134" strokeWidth="4" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="#f2b134" strokeOpacity=".35" strokeWidth="1.5" />
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <circle key={a} cx={50 + 24 * Math.cos((a * Math.PI) / 180)} cy={50 + 24 * Math.sin((a * Math.PI) / 180)} r="9" fill="#0a0204" stroke="#f2b134" strokeOpacity=".6" strokeWidth="1.5" />
              ))}
              <circle cx="50" cy="50" r="8" fill="#f2b134" />
              <circle cx="50" cy="50" r="3" fill="#1a0a0d" />
            </svg>
          </div>
        </div>
      </div>
    </main>
  );
}
