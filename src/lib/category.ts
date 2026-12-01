// Genre grouping and a rough opening projection. Commissioners can override both.
// PLACEHOLDER: replace projectOpeningWw with a real tracking feed (studio/analyst projections) before launch.
import type { Category } from './types';

const GROUP_OF: Record<string, Category> = {
  action: 'Action & Adventure', adventure: 'Action & Adventure', war: 'Action & Adventure', western: 'Action & Adventure',
  comedy: 'Comedy', family: 'Comedy', animation: 'Comedy',
  drama: 'Drama', romance: 'Drama', history: 'Drama', period: 'Drama', crime: 'Drama', biography: 'Drama', documentary: 'Drama', music: 'Drama',
  horror: 'Horror & Thriller', thriller: 'Horror & Thriller', mystery: 'Horror & Thriller',
  'science fiction': 'Sci-Fi & Fantasy', 'sci-fi': 'Sci-Fi & Fantasy', fantasy: 'Sci-Fi & Fantasy', superhero: 'Sci-Fi & Fantasy',
};

/** First genre (in listed order) that maps to a group wins; unknown or missing genres are 'Other' (Flex only). */
export function genreGroup(genres: readonly string[]): Category {
  for (const g of genres) {
    const hit = GROUP_OF[g.trim().toLowerCase()];
    if (hit) return hit;
  }
  return 'Other';
}

export function classifyCategory(_budget: number | null, genres: readonly string[]): Category {
  return genreGroup(genres);
}

/** Rough opening-weekend worldwide projection as a multiple of budget. Placeholder only. */
export function projectOpeningWw(budget: number | null, category: Category): number {
  const b = budget && budget > 0 ? budget : 30_000_000;
  const factor: Record<Category, number> = {
    'Action & Adventure': 1.2, 'Sci-Fi & Fantasy': 1.2, Comedy: 0.8, 'Horror & Thriller': 0.9, Drama: 0.5, Other: 0.7,
  };
  return Math.max(3_000_000, Math.round(b * factor[category]));
}
