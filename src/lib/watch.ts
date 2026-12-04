// "Where to watch": streaming services people can pick, and matching of TMDB provider names to them.
// Provider data is supplied by JustWatch through TMDB and must be credited.
export const JUSTWATCH_CREDIT = 'Streaming data from JustWatch, via TMDB.';

export interface ServiceDef { key: string; label: string; match: RegExp }
/** The services shown in the picker. Matching is by name because TMDB provider ids differ by region and change over time. */
export const SERVICES: ServiceDef[] = [
  { key: 'netflix', label: 'Netflix', match: /^netflix(?! kids)/i },
  { key: 'prime', label: 'Prime Video', match: /^amazon prime video|^prime video/i },
  { key: 'disney', label: 'Disney+', match: /^disney (plus|\+)/i },
  { key: 'max', label: 'Max', match: /^(hbo )?max$|^hbo max/i },
  { key: 'hulu', label: 'Hulu', match: /^hulu/i },
  { key: 'appletv', label: 'Apple TV+', match: /^apple tv (plus|\+)/i },
  { key: 'paramount', label: 'Paramount+', match: /^paramount (plus|\+)/i },
  { key: 'peacock', label: 'Peacock', match: /^peacock/i },
  { key: 'amc', label: 'AMC+', match: /^amc (plus|\+)/i },
  { key: 'starz', label: 'Starz', match: /^starz/i },
  { key: 'mgm', label: 'MGM+', match: /^mgm (plus|\+)/i },
  { key: 'criterion', label: 'Criterion Channel', match: /^criterion/i },
  { key: 'mubi', label: 'MUBI', match: /^mubi/i },
  { key: 'shudder', label: 'Shudder', match: /^shudder/i },
  { key: 'tubi', label: 'Tubi', match: /^tubi/i },
  { key: 'pluto', label: 'Pluto TV', match: /^pluto tv/i },
];

export const REGIONS: [string, string][] = [['US', 'United States'], ['CA', 'Canada'], ['GB', 'United Kingdom'], ['AU', 'Australia'], ['IE', 'Ireland'], ['DE', 'Germany'], ['FR', 'France'], ['ES', 'Spain'], ['IT', 'Italy'], ['MX', 'Mexico'], ['BR', 'Brazil'], ['JP', 'Japan'], ['IN', 'India']];
export const isRegion = (r: unknown): r is string => typeof r === 'string' && REGIONS.some(([c]) => c === r);

/** The picker service a TMDB provider name belongs to, if any. */
export const serviceKeyFor = (providerName: string): string | null => SERVICES.find((s) => s.match.test(providerName.trim()))?.key ?? null;

export interface Provider { id: number; name: string; logo: string | null; service: string | null }
export interface WatchOptions { region: string; link: string | null; stream: Provider[]; free: Provider[]; rent: Provider[]; buy: Provider[] }

/** Which of the viewer's chosen services carry the film for streaming (subscription or free). */
export const ownedHits = (w: WatchOptions, mine: string[]): Provider[] => [...w.stream, ...w.free].filter((p) => p.service && mine.includes(p.service));
