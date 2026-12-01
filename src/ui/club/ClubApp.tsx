'use client';
import { useState } from 'react';
import type { ClubMovie } from '../../lib/club';
import { Shell } from '../Shell';
import type { Route } from '../Shell';
import { Compare } from './Compare';
import { Diary } from './Diary';
import { Discover } from './Discover';
import { LogDialog } from './LogDialog';
import { Stats } from './Stats';
import { Top10 } from './Top10';
import { useDiary } from './useDiary';
import { useTop10 } from './useTop10';
import { useWatchlist } from './useWatchlist';
import { Watchlist } from './Watchlist';

export type ClubRoute = 'diary' | 'watchlist' | 'top10' | 'discover' | 'stats' | 'compare';
const TITLES: Record<ClubRoute, string> = { diary: 'Your film diary', watchlist: 'Your watchlist', top10: 'Your Top 10', discover: 'Films you might love', stats: 'Your year in film', compare: 'Compare with a friend' };

export function ClubApp({ route, go }: { route: ClubRoute; go: (r: Route) => void }) {
  const diary = useDiary();
  const top = useTop10();
  const watch = useWatchlist();
  const [target, setTarget] = useState<ClubMovie | null>(null);
  const existing = target ? diary.entries.find((e) => e.key === target.key) : undefined;
  return (
    <Shell route={route} go={go} title={TITLES[route]}
      sidebarBottom={<p className="text-[11px] text-mute">Saved in this browser. {diary.entries.length} {diary.entries.length === 1 ? 'film' : 'films'} logged · {watch.items.length} on your watchlist.</p>}
      footer={<footer className="text-xs text-mute leading-relaxed border-t border-line pt-3 max-w-3xl">
        Film search and similar-film data come from TMDB when a token is set; otherwise a small built-in list is used. This product uses the TMDB API but is not endorsed or certified by TMDB. Your diary, watchlist and Top 10 are stored only in this browser.
      </footer>}>
      {route === 'diary' && <Diary diary={diary} watch={watch} openLog={setTarget} />}
      {route === 'watchlist' && <Watchlist watch={watch} openLog={setTarget} goDiscover={() => go('discover')} />}
      {route === 'top10' && <Top10 top={top} entries={diary.entries} />}
      {route === 'discover' && <Discover entries={diary.entries} ready={diary.ready} watch={watch} openLog={setTarget} goDiary={() => go('diary')} />}
      {route === 'stats' && <Stats entries={diary.entries} ready={diary.ready} goDiary={() => go('diary')} />}
      {route === 'compare' && <Compare entries={diary.entries} watch={watch} />}
      {target && <LogDialog key={target.key} movie={existing ?? target} existing={existing}
        onSave={(d) => { diary.save(existing ?? target, d); watch.remove(target.key); }}
        onRemove={existing ? () => diary.remove(target.key) : undefined} onClose={() => setTarget(null)} />}
    </Shell>
  );
}
