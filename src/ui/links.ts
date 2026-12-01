import type { Movie } from '../lib/types';

export interface MovieLink { label: string; href: string; note?: string }

/**
 * Outbound links for a film. With TMDB data we can link straight to the trailer and the TMDB page.
 * Without it (demo pool) we link to searches, because guessing an IMDb or YouTube id would send people to the wrong film.
 */
export function movieLinks(m: Movie, isDemo: boolean): MovieLink[] {
  const year = m.releaseDate?.slice(0, 4) ?? '';
  const enc = encodeURIComponent;
  const links: MovieLink[] = [];
  links.push(m.trailerKey
    ? { label: 'Watch trailer', href: `https://www.youtube.com/watch?v=${enc(m.trailerKey)}`, note: 'YouTube' }
    : { label: 'Find trailer', href: `https://www.youtube.com/results?search_query=${enc(`${m.title} ${year} official trailer`)}`, note: 'YouTube search' });
  links.push({ label: 'IMDb', href: `https://www.imdb.com/find/?q=${enc(`${m.title} ${year}`.trim())}&s=tt&ttype=ft`, note: 'search' });
  links.push({ label: 'Wikipedia', href: `https://en.wikipedia.org/w/index.php?search=${enc(`${m.title} ${year} film`)}`, note: 'search' });
  if (!isDemo) links.push({ label: 'TMDB', href: `https://www.themoviedb.org/movie/${m.tmdbId}`, note: 'cast and photos' });
  return links;
}
