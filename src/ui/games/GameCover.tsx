'use client';
import { useEffect, useState } from 'react';
import { imageUrl } from '../../lib/tmdb';

/** Films that play into each game's theme. Their posters fan out on the cover when TMDB is available. */
export const COVER_FILMS: Record<string, [string, string][]> = {
  sixdegrees: [['Footloose', '1984'], ['Apollo 13', '1995'], ['A Few Good Men', '1992']],
  guesswho: [['Clue', '1985'], ['The Usual Suspects', '1995'], ['Knives Out', '2019']],
  blackjack: [['Rain Man', '1988'], ['Casino', '1995'], ["Ocean's Eleven", '2001']],
  deepcut: [['Eraserhead', '1977'], ['Donnie Darko', '2001'], ['The Big Lebowski', '1998']],
  poster: [['Psycho', '1960'], ['Jaws', '1975'], ['Blade Runner', '1982']],
  writers: [['Adaptation.', '2002'], ['Barton Fink', '1991'], ['Sunset Boulevard', '1950']],
};

const cache = new Map<string, Promise<string | null>>();
function posterFor(title: string, year: string): Promise<string | null> {
  const k = `${title}|${year}`;
  let p = cache.get(k);
  if (!p) {
    p = fetch(`/api/games/poster?title=${encodeURIComponent(title)}&year=${year}`).then((r) => r.json()).then((b) => imageUrl((b.posterPath as string | null) ?? null, 'w500')).catch(() => null);
    cache.set(k, p);
  }
  return p;
}

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Original line art, one per game. */
function Art({ id }: { id: string }) {
  switch (id) {
    case 'sixdegrees': // a chain of actors and films
      return (<g {...S}>
        {[[30, 150], [90, 70], [150, 140], [210, 60], [270, 130]].map(([x, y], i, a) => (<g key={i}>
          {i > 0 && <path d={`M${a[i - 1][0]} ${a[i - 1][1]}L${x} ${y}`} strokeDasharray="2 7" />}
          {i % 2 === 0 ? <><circle cx={x} cy={y} r="17" /><circle cx={x} cy={y - 4} r="5" /><path d={`M${x - 9} ${y + 12}q9 -9 18 0`} /></> : <><rect x={x - 17} y={y - 13} width="34" height="26" rx="4" /><path d={`M${x - 17} ${y - 5}h34M${x - 17} ${y + 5}h34`} /></>}
        </g>))}
      </g>);
    case 'guesswho': // a silhouette with a question mark
      return (<g {...S}>
        <circle cx="150" cy="90" r="42" /><path d="M70 200q0 -55 80 -55t80 55" />
        <path d="M134 80q0 -18 17 -18t17 16q0 10 -17 18v8" /><circle cx="151" cy="112" r="1.5" />
        {[[40, 40], [250, 50], [260, 150], [40, 150]].map(([x, y], i) => <rect key={i} x={x - 20} y={y - 26} width="40" height="52" rx="6" strokeDasharray="3 6" opacity=".55" />)}
      </g>);
    case 'blackjack': // two cards and a chip
      return (<g {...S}>
        <g transform="rotate(-14 110 120)"><rect x="60" y="40" width="100" height="140" rx="10" /><text x="72" y="72" fontSize="26" fill="currentColor" stroke="none" fontFamily="serif">A</text><path d="M110 100c-18 -14 -22 -4 -22 4s10 12 22 8c12 4 22 0 22 -8s-4 -18 -22 -4zM110 112v20" /></g>
        <g transform="rotate(12 200 120)"><rect x="150" y="50" width="100" height="140" rx="10" /><text x="162" y="82" fontSize="26" fill="currentColor" stroke="none" fontFamily="serif">10</text><circle cx="200" cy="124" r="20" /><path d="M200 112v24M193 118h10a5 5 0 0 1 0 8h-8a5 5 0 0 0 0 8h12" /></g>
        <circle cx="258" cy="186" r="22" /><circle cx="258" cy="186" r="12" strokeDasharray="4 5" />
      </g>);
    case 'deepcut': // a gem on a film strip
      return (<g {...S}>
        <rect x="20" y="150" width="270" height="44" rx="5" />{Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${34 + i * 22} 156v6M${34 + i * 22} 182v6`} />)}
        <path d="M110 60h80l30 36-70 70-70-70zM80 96h140M130 60l-20 36 40 70M170 60l20 36-40 70" />
      </g>);
    case 'writers': // a typewriter with a page in it
      return (<g {...S}>
        <rect x="95" y="14" width="110" height="78" rx="2" /><path d="M110 36h80M110 52h64M110 68h72" />
        <path d="M60 96h180l26 70H34z" /><rect x="34" y="166" width="232" height="26" rx="6" />
        {Array.from({ length: 7 }, (_, i) => <circle key={i} cx={78 + i * 24} cy="124" r="7" />)}
        {Array.from({ length: 6 }, (_, i) => <circle key={i} cx={90 + i * 24} cy="148" r="7" />)}
        <path d="M84 96v-10h132v10" />
      </g>);
    default: // poster zoom: a magnifier over a poster
      return (<g {...S}>
        <rect x="70" y="20" width="110" height="165" rx="6" /><path d="M85 140h80M85 156h50" />
        <circle cx="190" cy="115" r="48" /><circle cx="190" cy="115" r="36" strokeDasharray="3 6" opacity=".6" /><path d="M224 150l44 44" strokeWidth="9" />
      </g>);
  }
}

/** The art area of a game tile: line art behind, a fan of real posters in front. */
export function GameCover({ id, onPosters }: { id: string; onPosters?: (has: boolean) => void }) {
  const [posters, setPosters] = useState<(string | null)[]>([null, null, null]);
  useEffect(() => {
    let live = true;
    (COVER_FILMS[id] ?? []).forEach(([t, y], i) => posterFor(t, y).then((u) => { if (live && u) setPosters((p) => p.map((x, j) => (j === i ? u : x))); }));
    return () => { live = false; };
  }, [id]);
  const ready = posters.filter(Boolean).length;
  useEffect(() => { onPosters?.(ready > 0); }, [ready, onPosters]);
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      <svg viewBox="0 0 300 210" className={`absolute right-3 top-5 w-[44%] transition-opacity duration-500 ${ready ? 'opacity-0' : 'opacity-60'}`}><Art id={id} /></svg>
      {ready > 0 && (
        <>
          <div className="absolute inset-0 flex animate-rise">
            {posters.map((u, i) => (
              <div key={i} className="flex-1 min-w-0 h-full bg-ink/50 border-l border-black/50 first:border-l-0 overflow-hidden">
                {u && <img src={u} alt="" loading="lazy" className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105" />}
              </div>
            ))}
          </div>
          {/* Keep the title and blurb readable over the posters. */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20" />
        </>
      )}
    </div>
  );
}
