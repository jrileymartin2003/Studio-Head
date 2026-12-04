// GET-through for TMDB "watch providers" (JustWatch data), cached for half a day.
import { TMDB_API_BASE } from '../lib/tmdb';
import { isRegion, serviceKeyFor } from '../lib/watch';
import type { Provider, WatchOptions } from '../lib/watch';
import type { ClubEnv } from './club';
import { clubEnv } from './club';

type FetchLike = typeof fetch;
interface RawProvider { provider_id: number; provider_name: string; logo_path?: string | null; display_priority?: number }
interface RawRegion { link?: string; flatrate?: RawProvider[]; free?: RawProvider[]; ads?: RawProvider[]; rent?: RawProvider[]; buy?: RawProvider[] }

const cache = new Map<string, { at: number; v: WatchOptions }>();
const TTL = 12 * 3600_000;
export const clearWatchCache = () => cache.clear();

const norm = (list: RawProvider[] | undefined): Provider[] =>
  (list ?? []).slice().sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))
    .map((p) => ({ id: p.provider_id, name: p.provider_name, logo: p.logo_path ?? null, service: serviceKeyFor(p.provider_name) }));

/** Where a film can be watched in one region. Null when TMDB has nothing or the lookup fails. */
export async function fetchWatch(id: number, region: string, env: ClubEnv = clubEnv(), f: FetchLike = fetch, now = Date.now()): Promise<WatchOptions | null> {
  if (!env.tmdbToken || !Number.isInteger(id) || id <= 0 || !isRegion(region)) return null;
  const k = `${id}|${region}`;
  const hit = cache.get(k);
  if (hit && now - hit.at < TTL) return hit.v;
  try {
    const res = await f(`${TMDB_API_BASE}/movie/${id}/watch/providers`, { headers: { Authorization: `Bearer ${env.tmdbToken}`, accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const raw = ((await res.json()) as { results?: Record<string, RawRegion> }).results?.[region];
    const v: WatchOptions = { region, link: raw?.link ?? null, stream: norm(raw?.flatrate), free: norm([...(raw?.free ?? []), ...(raw?.ads ?? [])]), rent: norm(raw?.rent), buy: norm(raw?.buy) };
    if (cache.size > 4000) cache.clear();
    cache.set(k, { at: now, v });
    return v;
  } catch { return null; }
}
