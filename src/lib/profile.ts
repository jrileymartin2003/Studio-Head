// Profiles: pure helpers for validation, initials and share links. No network, fully testable.
import type { ClubMovie, DiaryEntry } from './club';

export interface Profile {
  username: string; // lowercase handle, 3-20 chars
  displayName: string;
  bio: string;
  photo: string | null; // small JPEG data URL, or null for initials
  createdAt: number;
  updatedAt: number;
}

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
export const RESERVED = new Set(['admin', 'studiohead', 'studio_head', 'commissioner', 'support', 'moderator', 'staff']);
export const BIO_MAX = 160;
export const NAME_MAX = 40;
export const PHOTO_MAX_CHARS = 90_000; // stored photo, as a data URL
export const SHARE_PHOTO_MAX_CHARS = 6_000; // tiny avatar embedded in a share link

export function normalizeUsername(u: string): string {
  return u.trim().replace(/^@+/, '').toLowerCase();
}
/** Returns an error message, or null when the handle is fine. */
export function usernameError(u: string): string | null {
  const n = normalizeUsername(u);
  if (n.length < 3) return 'Use at least 3 characters.';
  if (n.length > 20) return 'Use 20 characters or fewer.';
  if (!USERNAME_RE.test(n)) return 'Letters, numbers, dots and underscores only.';
  if (/^[._]|[._]$/.test(n)) return 'Cannot start or end with a dot or underscore.';
  if (RESERVED.has(n)) return 'That name is reserved.';
  return null;
}
export const isDataImage = (s: unknown, max: number): s is string => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= max;

export function sanitizeProfile(raw: unknown): Profile | null {
  const r = raw as Partial<Profile> | null;
  if (!r || typeof r.username !== 'string' || usernameError(r.username)) return null;
  const now = Date.now();
  return {
    username: normalizeUsername(r.username),
    displayName: (typeof r.displayName === 'string' ? r.displayName.trim() : '').slice(0, NAME_MAX) || normalizeUsername(r.username),
    bio: (typeof r.bio === 'string' ? r.bio.trim() : '').slice(0, BIO_MAX),
    photo: isDataImage(r.photo, PHOTO_MAX_CHARS) ? r.photo : null,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : now,
  };
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
export function hueOf(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

// ---------- Share links ----------
export interface SharedProfile {
  v: 1;
  u: string; // username
  n: string; // display name
  b: string; // bio
  ph?: string; // tiny avatar
  top: Array<{ t: string; y: string }>; // Top 10 titles in order
  films: number; // diary count
  avg: number | null; // average rating
  genres: string[]; // top genres
  at: number;
}

export function buildShare(p: Profile, entries: DiaryEntry[], top: ClubMovie[], tinyPhoto: string | null = null): SharedProfile {
  const rated = entries.filter((e) => e.rating > 0);
  const tally = new Map<string, number>();
  for (const e of entries) for (const g of e.genres) tally.set(g, (tally.get(g) ?? 0) + 1);
  const out: SharedProfile = {
    v: 1, u: p.username, n: p.displayName, b: p.bio,
    top: top.slice(0, 10).map((m) => ({ t: m.title, y: m.year })),
    films: entries.length,
    avg: rated.length ? Math.round((rated.reduce((s, e) => s + e.rating, 0) / rated.length) * 10) / 10 : null,
    genres: [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([g]) => g),
    at: Date.now(),
  };
  if (isDataImage(tinyPhoto, SHARE_PHOTO_MAX_CHARS)) out.ph = tinyPhoto;
  return out;
}

const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};
export const encodeShare = (s: SharedProfile): string => b64(JSON.stringify(s));

/** Reads and validates a share payload from a link. Anything malformed or oversized returns null. */
export function decodeShare(payload: string): SharedProfile | null {
  try {
    if (!payload || payload.length > 12_000) return null;
    const r = JSON.parse(unb64(payload)) as Partial<SharedProfile>;
    if (r.v !== 1 || typeof r.u !== 'string' || usernameError(r.u)) return null;
    const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
    return {
      v: 1, u: normalizeUsername(r.u), n: str(r.n, NAME_MAX) || normalizeUsername(r.u), b: str(r.b, BIO_MAX),
      ph: isDataImage(r.ph, SHARE_PHOTO_MAX_CHARS) ? r.ph : undefined,
      top: Array.isArray(r.top) ? r.top.slice(0, 10).map((x) => ({ t: str(x?.t, 120), y: str(x?.y, 4) })).filter((x) => x.t) : [],
      films: Number.isFinite(r.films) ? Math.max(0, Math.min(100000, Math.round(r.films as number))) : 0,
      avg: typeof r.avg === 'number' && r.avg >= 0 && r.avg <= 5 ? r.avg : null,
      genres: Array.isArray(r.genres) ? r.genres.slice(0, 3).map((g) => str(g, 30)).filter(Boolean) : [],
      at: typeof r.at === 'number' ? r.at : 0,
    };
  } catch {
    return null;
  }
}
