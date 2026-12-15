import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import {
  SEO_ROUTES,
  SITE_ORIGIN,
  SITEMAP_LASTMOD,
  type SeoRouteConfig,
  generateRobotsTxt,
  getSitemapChangefreq,
  getSitemapPriority,
} from '../src/lib/seoRoutes.ts';

export type SitemapSegmentKey = 'cities' | 'diaspora' | 'communities' | 'guides' | 'master';

export interface SitemapSegmentMeta {
  key: SitemapSegmentKey;
  path: string;
  legacyPath?: string;
  label: string;
  includeRoot: boolean;
}

const CITY_PATHS = new Set<string>([
  '/nairobi-dating',
  '/mombasa-dating',
  '/kisumu-dating',
  '/nakuru-dating',
  '/eldoret-dating',
  '/thika-dating',
  '/diani-dating',
  '/naivasha-dating',
  '/nanyuki-dating',
  '/nyeri-dating',
  '/machakos-dating',
  '/swahili-coast-lamu-malindi-dating',
  '/westlands-kilimani-karen-dating',
  '/western-kenya-kakamega-bungoma-dating',
]);

const DIASPORA_PATHS = new Set<string>([
  '/kenyan-diaspora',
  '/diaspora-uk-usa-kenyans',
]);

const GUIDE_PATHS = new Set<string>([
  '/free-dating-kenya',
  '/tinder-bumble-alternative-kenya',
  '/dating-safety-kenya',
  '/kenya-dating-statistics',
  '/online-dating-tips-kenya',
  '/whatsapp-dating-groups-kenya-alternative',
  '/alika-rafiki',
  '/sw',
]);

export const SITEMAP_SEGMENTS: SitemapSegmentMeta[] = [
  {
    key: 'cities',
    path: '/sitemaps/cities.xml',
    legacyPath: '/sitemap-cities.xml',
    label: 'Kenyan Cities & Regional Dating Hubs',
    includeRoot: true,
  },
  {
    key: 'diaspora',
    path: '/sitemaps/diaspora.xml',
    legacyPath: '/sitemap-diaspora.xml',
    label: 'Kenyan Global Diaspora Dating Hubs',
    includeRoot: false,
  },
  {
    key: 'communities',
    path: '/sitemaps/communities.xml',
    legacyPath: '/sitemap-communities.xml',
    label: 'Kenyan Vibe Circles, Campus & Faith Communities',
    includeRoot: false,
  },
  {
    key: 'guides',
    path: '/sitemaps/guides.xml',
    legacyPath: '/sitemap-guides.xml',
    label: 'Kenyan Dating Safety, Reports & Guides',
    includeRoot: false,
  },
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function resolveDynamicLastmod(explicitLastmod?: string): string {
  if (explicitLastmod && /^\d{4}-\d{2}-\d{2}$/.test(explicitLastmod)) {
    return explicitLastmod;
  }
  const todayIso = new Date().toISOString().split('T')[0];
  return todayIso >= SITEMAP_LASTMOD ? todayIso : SITEMAP_LASTMOD;
}

export function getRoutesForSegment(segment: SitemapSegmentKey): {
  routes: SeoRouteConfig[];
  includeRoot: boolean;
} {
  switch (segment) {
    case 'cities':
      return {
        routes: SEO_ROUTES.filter((r) => CITY_PATHS.has(r.path)),
        includeRoot: true,
      };
    case 'diaspora':
      return {
        routes: SEO_ROUTES.filter((r) => DIASPORA_PATHS.has(r.path)),
        includeRoot: false,
      };
    case 'guides':
      return {
        routes: SEO_ROUTES.filter((r) => GUIDE_PATHS.has(r.path)),
        includeRoot: false,
      };
    case 'communities':
      return {
        routes: SEO_ROUTES.filter(
          (r) => !CITY_PATHS.has(r.path) && !DIASPORA_PATHS.has(r.path) && !GUIDE_PATHS.has(r.path)
        ),
        includeRoot: false,
      };
    case 'master':
    default:
      return {
        routes: SEO_ROUTES,
        includeRoot: true,
      };
  }
}

export function normalizeOrigin(origin?: string): string {
  if (!origin) return SITE_ORIGIN;
  return origin.replace(/\/+$/, '');
}

export function buildUrlSetXml(
  routes: SeoRouteConfig[],
  includeRoot: boolean,
  lastmod?: string,
  origin: string = SITE_ORIGIN
): string {
  const safeOrigin = normalizeOrigin(origin);
  const safeLastmod = resolveDynamicLastmod(lastmod);

  const rootEntry = includeRoot
    ? `  <url>
    <loc>${escapeXml(`${safeOrigin}/`)}</loc>
    <lastmod>${safeLastmod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.00</priority>
  </url>\n`
    : '';

  const sortedRoutes = [...routes].sort(
    (a, b) => Number.parseFloat(getSitemapPriority(b)) - Number.parseFloat(getSitemapPriority(a))
  );

  const entries = sortedRoutes
    .map((route) => {
      const url = `${safeOrigin}${route.path}`;
      return `  <url>
    <loc>${escapeXml(url)}</loc>
    <lastmod>${safeLastmod}</lastmod>
    <changefreq>${getSitemapChangefreq(route)}</changefreq>
    <priority>${getSitemapPriority(route)}</priority>
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rootEntry}${entries}
</urlset>
`;
}

export function generateDynamicSitemapIndexXml(
  lastmod?: string,
  origin: string = SITE_ORIGIN
): string {
  const safeOrigin = normalizeOrigin(origin);
  const safeLastmod = resolveDynamicLastmod(lastmod);

  const entries = SITEMAP_SEGMENTS.map(
    (seg) => `  <sitemap>
    <loc>${escapeXml(`${safeOrigin}${seg.path}`)}</loc>
    <lastmod>${safeLastmod}</lastmod>
  </sitemap>`
  ).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</sitemapindex>
`;
}

export function generateDynamicSegmentSitemapXml(
  rawSegment: string,
  lastmod?: string,
  origin: string = SITE_ORIGIN
): string | null {
  const normalized = rawSegment
    .toLowerCase()
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.xml$/i, '');

  const validSegments: SitemapSegmentKey[] = ['cities', 'diaspora', 'communities', 'guides', 'master'];
  if (!validSegments.includes(normalized as SitemapSegmentKey)) {
    return null;
  }

  const { routes, includeRoot } = getRoutesForSegment(normalized as SitemapSegmentKey);
  return buildUrlSetXml(routes, includeRoot, lastmod, origin);
}

export function getSitemapHealthSnapshot(origin: string = SITE_ORIGIN) {
  const lastmod = resolveDynamicLastmod();
  const indexXml = generateDynamicSitemapIndexXml(lastmod, origin);
  const masterXml = generateDynamicSegmentSitemapXml('master', lastmod, origin) || '';

  const segments = SITEMAP_SEGMENTS.map((seg) => {
    const xml = generateDynamicSegmentSitemapXml(seg.key, lastmod, origin) || '';
    const { routes, includeRoot } = getRoutesForSegment(seg.key);
    return {
      key: seg.key,
      label: seg.label,
      url: `${normalizeOrigin(origin)}${seg.path}`,
      legacyAliasUrl: seg.legacyPath ? `${normalizeOrigin(origin)}${seg.legacyPath}` : undefined,
      urlCount: routes.length + (includeRoot ? 1 : 0),
      bytes: Buffer.byteLength(xml, 'utf8'),
      lastmod,
    };
  });

  return {
    status: 'ok',
    generatedAt: new Date().toISOString(),
    lastmod,
    indexUrl: `${normalizeOrigin(origin)}/sitemap_index.xml`,
    indexBytes: Buffer.byteLength(indexXml, 'utf8'),
    masterUrl: `${normalizeOrigin(origin)}/sitemap.xml`,
    masterUrlCount: SEO_ROUTES.length + 1,
    masterBytes: Buffer.byteLength(masterXml, 'utf8'),
    segments,
  };
}

function sendXmlResponse(res: Response, xml: string): void {
  const byteLength = Buffer.byteLength(xml, 'utf8');
  const etag = `W/"${crypto.createHash('sha1').update(xml).digest('hex').slice(0, 16)}"`;

  res.status(200);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Content-Length', String(byteLength));
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('ETag', etag);
  res.send(xml);
}

export function vercelRewriteUrlMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const rawUrl = req.url || '/';
  const qIndex = rawUrl.indexOf('?');
  if (qIndex !== -1) {
    const params = new URLSearchParams(rawUrl.slice(qIndex + 1));
    const override = params.get('__p');
    if (override && override.startsWith('/')) {
      params.delete('__p');
      const rest = params.toString();
      req.url = rest ? `${override}${override.includes('?') ? '&' : '?'}${rest}` : override;
    }
  }
  next();
}

export function createSitemapRouter(): Router {
  const router = express.Router();

  // Serve crawl-everything robots.txt
  router.get(['/robots.txt', '/api/robots.txt'], (_req: Request, res: Response) => {
    const robots = generateRobotsTxt();
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Length', String(Buffer.byteLength(robots, 'utf8')));
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(robots);
  });

  // Auto-generate and expose sitemap_index.xml on demand
  router.get(
    ['/sitemap_index.xml', '/api/sitemap_index.xml', '/sitemaps/index.xml'],
    (_req: Request, res: Response) => {
      const xml = generateDynamicSitemapIndexXml();
      sendXmlResponse(res, xml);
    }
  );

  // Auto-generate and expose master sitemap.xml on demand
  router.get(
    ['/sitemap.xml', '/api/sitemap.xml', '/sitemaps/master.xml'],
    (_req: Request, res: Response) => {
      const xml = generateDynamicSegmentSitemapXml('master');
      if (!xml) {
        return res.status(500).type('text/plain').send('Failed to generate sitemap');
      }
      sendXmlResponse(res, xml);
    }
  );

  // Live diagnostics endpoint for sitemap crawler health (must precede parameterized :segment route)
  router.get('/api/sitemaps/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getSitemapHealthSnapshot());
  });

  // Dynamic parameterized route for individual sitemaps: /sitemaps/:segment.xml
  router.get(['/sitemaps/:segment', '/api/sitemaps/:segment'], (req: Request, res: Response) => {
    const rawSegment = Array.isArray(req.params.segment) ? req.params.segment[0] : req.params.segment;
    if (!rawSegment) {
      return res.status(404).type('text/plain').send('Sitemap segment not found');
    }
    const clean = rawSegment.toLowerCase().replace(/\.xml$/i, '');
    if (clean === 'index' || clean === 'sitemap_index') {
      return sendXmlResponse(res, generateDynamicSitemapIndexXml());
    }
    const xml = generateDynamicSegmentSitemapXml(clean);
    if (!xml) {
      return res.status(404).type('text/plain').send('Sitemap segment not found');
    }
    return sendXmlResponse(res, xml);
  });

  // Backward-compatible top-level dynamic routes: /sitemap-:segment.xml
  router.get(
    ['/sitemap-:segment.xml', '/api/sitemap-:segment.xml'],
    (req: Request, res: Response) => {
      const rawSegment = Array.isArray(req.params.segment) ? req.params.segment[0] : req.params.segment;
      const xml = rawSegment ? generateDynamicSegmentSitemapXml(rawSegment) : null;
      if (!xml) {
        return res.status(404).type('text/plain').send('Sitemap segment not found');
      }
      return sendXmlResponse(res, xml);
    }
  );

  return router;
}
