import type { MetadataRoute } from 'next';

/** Crawlers (including Meta's) may read the privacy pages; everything else is private. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: ['/privacy', '/confidentialite'], disallow: '/' }] };
}
