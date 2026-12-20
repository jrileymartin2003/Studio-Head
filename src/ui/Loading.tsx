/** Loading screen: a film reel rolls across the screen and leaves its strip of film behind. */
export function Loading({ label = 'Loading the league…' }: { label?: string }) {
  return (
    <main className="min-h-screen grid place-items-center px-4 overflow-hidden" role="status" aria-live="polite" aria-label={label}>
      <div className="w-full max-w-[1400px]">
        <p className="hd text-[clamp(44px,8vw,112px)] text-center">{label.replace(/…$/, '')}<span className="accent-gold">…</span></p>
        <div className="reel-track mt-14" aria-hidden="true">
          <div className="reel-film" />
          <div className="reel-wheel">
            <svg viewBox="0 0 100 100" className="size-full">
              <circle cx="50" cy="50" r="46" fill="var(--bg)" stroke="currentColor" strokeWidth="4" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.5" />
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <circle key={a} cx={50 + 24 * Math.cos((a * Math.PI) / 180)} cy={50 + 24 * Math.sin((a * Math.PI) / 180)} r="9" fill="var(--bg)" stroke="currentColor" strokeOpacity=".6" strokeWidth="1.5" />
              ))}
              <circle cx="50" cy="50" r="8" fill="currentColor" />
              <circle cx="50" cy="50" r="3" fill="var(--bg)" />
            </svg>
          </div>
        </div>
      </div>
    </main>
  );
}
