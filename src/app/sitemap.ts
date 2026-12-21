import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://studio-head.onrender.com';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/terms', '/privacy', '/credits', '/contact'].map((p) => ({ url: `${SITE}${p}`, changeFrequency: p ? 'yearly' : 'weekly', priority: p ? 0.3 : 1 }));
}
