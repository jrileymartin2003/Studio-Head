// Wires production dependencies from environment variables. Swap the providers here when a licensed feed exists.
import { createTmdbClient, type TmdbClient } from '../lib/tmdb';
import { ManualBoxOfficeProvider, ManualReviewProvider, type BoxOfficeProvider, type ReviewProvider } from '../lib/providers';
import { supabaseUserResolver, type UserResolver } from './auth';
import type { Repo } from './repo';
import { createSupabaseRepo } from './supabaseRepo';
import { devDeps, isDevMode } from './dev';

export interface Deps {
  repo: Repo;
  tmdb: TmdbClient;
  boxOffice: BoxOfficeProvider;
  reviews: ReviewProvider;
  authUser: UserResolver;
}

let cached: Deps | null = null;

/** Production deps from env vars. With no SUPABASE_URL the app runs in local demo mode (see dev.ts). */
export async function getDeps(): Promise<Deps> {
  if (isDevMode()) return devDeps();
  if (cached) return cached;
  const repo = createSupabaseRepo();
  cached = {
    repo,
    tmdb: createTmdbClient(),
    // PLUG-IN POINT: replace with a licensed box-office / review feed implementation.
    boxOffice: new ManualBoxOfficeProvider(repo),
    reviews: new ManualReviewProvider(repo),
    authUser: supabaseUserResolver(),
  };
  return cached;
}
