import assert from 'node:assert/strict';
import test from 'node:test';
import { ownedHits, serviceKeyFor } from '../src/lib/watch';
import { clearWatchCache, fetchWatch } from '../src/server/watch';

const reply = { results: { US: { link: 'https://www.themoviedb.org/movie/603/watch?locale=US', flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/n.jpg', display_priority: 1 }, { provider_id: 1899, provider_name: 'Max', display_priority: 2 }], rent: [{ provider_id: 2, provider_name: 'Apple TV', display_priority: 1 }], ads: [{ provider_id: 73, provider_name: 'Tubi TV' }] } } };
const fakeFetch = (body: unknown, ok = true, calls: string[] = []) => (async (url: string | URL | Request) => { calls.push(String(url)); return { ok, json: async () => body } as Response; }) as typeof fetch;

test('provider names map to the services people pick', () => {
  assert.equal(serviceKeyFor('Netflix'), 'netflix');
  assert.equal(serviceKeyFor('Amazon Prime Video'), 'prime');
  assert.equal(serviceKeyFor('Disney Plus'), 'disney');
  assert.equal(serviceKeyFor('Max'), 'max');
  assert.equal(serviceKeyFor('Apple TV Plus'), 'appletv');
  assert.equal(serviceKeyFor('Apple TV'), null); // rent/buy storefront, not the subscription
  assert.equal(serviceKeyFor('Netflix Kids'), null);
});

test('watch options are normalised, ordered, cached and matched to my services', async () => {
  clearWatchCache();
  const calls: string[] = [];
  const f = fakeFetch(reply, true, calls);
  const w = await fetchWatch(603, 'US', { tmdbToken: 't' }, f, 1000);
  assert.ok(w);
  assert.deepEqual(w.stream.map((p) => p.name), ['Netflix', 'Max']);
  assert.deepEqual(w.free.map((p) => p.name), ['Tubi TV']);
  assert.equal(w.rent[0].service, null);
  assert.ok(w.link?.includes('themoviedb.org'));
  assert.deepEqual(ownedHits(w, ['max', 'hulu']).map((p) => p.name), ['Max']);
  assert.deepEqual(ownedHits(w, ['tubi']).map((p) => p.name), ['Tubi TV']);
  await fetchWatch(603, 'US', { tmdbToken: 't' }, f, 2000);
  assert.equal(calls.length, 1, 'second call is served from cache');
});

test('watch lookups quietly give nothing without a token, a good id or region, or on failure', async () => {
  clearWatchCache();
  assert.equal(await fetchWatch(603, 'US', {}), null);
  assert.equal(await fetchWatch(-1, 'US', { tmdbToken: 't' }, fakeFetch(reply)), null);
  assert.equal(await fetchWatch(603, 'ZZ', { tmdbToken: 't' }, fakeFetch(reply)), null);
  assert.equal(await fetchWatch(603, 'US', { tmdbToken: 't' }, fakeFetch({}, false)), null);
  const none = await fetchWatch(1, 'GB', { tmdbToken: 't' }, fakeFetch(reply));
  assert.ok(none && none.stream.length === 0 && none.link === null);
});
