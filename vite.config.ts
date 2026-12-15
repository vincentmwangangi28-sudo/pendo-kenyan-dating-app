import fs from 'fs';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import {
  SEO_ROUTES,
  SITE_ORIGIN,
  generateSitemapXml,
  generateCitiesSitemapXml,
  generateDiasporaSitemapXml,
  generateCommunitiesSitemapXml,
  generateGuidesSitemapXml,
  generateSitemapIndexXml,
  generateRobotsTxt,
  getFaqsForRoute,
  buildFaqPageSchema,
  getRouteEditorialData,
  SeoRouteConfig,
} from './src/lib/seoRoutes';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderEditorialBlocks(route: SeoRouteConfig | null, faqs: ReturnType<typeof getFaqsForRoute>): string {
  const ed = getRouteEditorialData(route);
  const quickAnswerHtml = `<section aria-label="Quick Answer" class="ai-overview-answer" style="margin-top: 1.25rem; padding: 0.9rem; border-radius: 0.75rem; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.2); text-align: left; max-width: 32rem; width: 100%;"><p style="font-size: 10px; font-weight: 800; color: #fde047; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.35rem;">Updated ${escapeHtml(ed.dateModified)} · Quick Answer</p><h2 style="font-size: 0.95rem; font-weight: 800; color: #ffffff; margin-bottom: 0.35rem;">${escapeHtml(ed.quickAnswerQuestion)}</h2><p style="font-size: 12px; color: #f1f5f9; line-height: 1.55;">${escapeHtml(ed.quickAnswerText)}</p></section>`;

  const deepGuideHtml = `<article aria-label="${escapeHtml(ed.editorialHeading)}" style="margin-top: 1rem; padding: 0.9rem; border-radius: 0.75rem; background: rgba(2, 6, 23, 0.65); border: 1px solid rgba(255, 255, 255, 0.14); text-align: left; max-width: 32rem; width: 100%;"><h2 style="font-size: 0.95rem; font-weight: 800; color: #fde047; margin-bottom: 0.45rem;">${escapeHtml(ed.editorialHeading)}</h2>${ed.editorialParagraphs
    .map((p) => `<p style="font-size: 12px; color: #e2e8f0; line-height: 1.6; margin-bottom: 0.5rem;">${escapeHtml(p)}</p>`)
    .join('')}<h3 style="font-size: 0.8rem; font-weight: 800; color: #ffffff; margin: 0.5rem 0 0.3rem;">Key Matchmaking &amp; Safety Highlights</h3><ul style="padding-left: 1.1rem; margin: 0; font-size: 11px; color: #cbd5e1; line-height: 1.5;">${ed.highlights
    .map((h) => `<li style="margin-bottom: 0.2rem;">${escapeHtml(h)}</li>`)
    .join('')}</ul></article>`;

  const contextualLinksHtml = `<aside aria-label="Recommended Kenyan Dating Guides" style="margin-top: 1rem; padding: 0.85rem; border-radius: 0.75rem; background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(255, 255, 255, 0.14); text-align: left; max-width: 32rem; width: 100%;"><h2 style="font-size: 0.85rem; font-weight: 800; color: #ffffff; margin-bottom: 0.4rem;">Recommended Kenyan &amp; Diaspora Guides</h2><ul style="padding-left: 1.1rem; margin: 0; font-size: 11px; line-height: 1.6;">${ed.relatedLinks
    .map((l) => `<li><a href="${l.href}" style="color: #fde047; font-weight: 700; text-decoration: underline;">${escapeHtml(l.anchorText)}</a></li>`)
    .join('')}</ul></aside>`;

  const faqHtml = `<section aria-label="Frequently Asked Questions" style="margin-top: 1rem; text-align: left; max-width: 32rem; width: 100%; font-size: 11px; color: #e2e8f0;"><h2 style="font-size: 0.95rem; font-weight: 800; color: #ffffff; margin-bottom: 0.5rem;">Frequently Asked Questions</h2>${faqs
    .map((f) => `<details style="margin-bottom: 0.5rem;"><summary style="font-weight: 700; color: #ffffff;">${escapeHtml(f.question)}</summary><p style="margin-top: 0.25rem;">${escapeHtml(f.answer)}</p></details>`)
    .join('')}</section>`;

  return `${quickAnswerHtml}\n          ${deepGuideHtml}\n          ${contextualLinksHtml}\n          ${faqHtml}`;
}

function seoPrerenderPlugin(): Plugin {
  return {
    name: 'pendo-seo-prerender',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexHtmlPath)) return;

      const template = fs.readFileSync(indexHtmlPath, 'utf-8');

      // 1. Always emit up-to-date Google Sitemaps, Sitemap Index, dynamic /sitemaps/* & robots.txt
      const sitemapsDir = path.join(distDir, 'sitemaps');
      fs.mkdirSync(sitemapsDir, { recursive: true });
      const sitemapXml = generateSitemapXml();
      const citiesXml = generateCitiesSitemapXml();
      const diasporaXml = generateDiasporaSitemapXml();
      const communitiesXml = generateCommunitiesSitemapXml();
      const guidesXml = generateGuidesSitemapXml();
      const indexXml = generateSitemapIndexXml();

      fs.writeFileSync(path.join(distDir, 'robots.txt'), generateRobotsTxt(), 'utf-8');
      fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');
      fs.writeFileSync(path.join(distDir, 'sitemap_index.xml'), indexXml, 'utf-8');
      fs.writeFileSync(path.join(distDir, 'sitemap-cities.xml'), citiesXml, 'utf-8');
      fs.writeFileSync(path.join(distDir, 'sitemap-diaspora.xml'), diasporaXml, 'utf-8');
      fs.writeFileSync(path.join(distDir, 'sitemap-communities.xml'), communitiesXml, 'utf-8');
      fs.writeFileSync(path.join(distDir, 'sitemap-guides.xml'), guidesXml, 'utf-8');
      fs.writeFileSync(path.join(sitemapsDir, 'master.xml'), sitemapXml, 'utf-8');
      fs.writeFileSync(path.join(sitemapsDir, 'index.xml'), indexXml, 'utf-8');
      fs.writeFileSync(path.join(sitemapsDir, 'cities.xml'), citiesXml, 'utf-8');
      fs.writeFileSync(path.join(sitemapsDir, 'diaspora.xml'), diasporaXml, 'utf-8');
      fs.writeFileSync(path.join(sitemapsDir, 'communities.xml'), communitiesXml, 'utf-8');
      fs.writeFileSync(path.join(sitemapsDir, 'guides.xml'), guidesXml, 'utf-8');

      // 2. Build crawlable internal link nav with descriptive anchors
      const crawlableNav = `<nav aria-label="Kenyan &amp; Diaspora Dating Routes" style="margin-top: 1.25rem; display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: center; max-width: 36rem;"><a href="/" style="color: #fde047; font-size: 11px; font-weight: 700; text-decoration: underline;">Pendo Kenya Home</a>${SEO_ROUTES.map(
        (r) => `<a href="${r.path}" style="color: #fde047; font-size: 11px; font-weight: 700; text-decoration: underline;">${escapeHtml(r.label)}</a>`
      ).join('')}</nav>`;

      const rootBase = template.replace(
        /<div style="width: 1\.5rem; height: 1\.5rem;[^"]*"><\/div>/,
        (match) => `${match}\n          ${crawlableNav}`
      );
      const rootHtml = rootBase.replace(
        /(<nav aria-label="Kenyan &amp; Diaspora Dating Routes"[\s\S]*?<\/nav>)/,
        `$1\n          ${renderEditorialBlocks(null, getFaqsForRoute(null))}`
      );
      fs.writeFileSync(indexHtmlPath, rootHtml, 'utf-8');

      for (const route of SEO_ROUTES) {
        const slug = route.path.replace(/^\/+/, '');
        if (!slug) continue;

        const canonicalUrl = `${SITE_ORIGIN}${route.path}`;
        const safeTitle = escapeHtml(route.title);
        const safeDesc = escapeHtml(route.description);
        const safeKeywords = escapeHtml(route.keywords);
        const safeH1 = escapeHtml(route.h1);
        const safeSubtitle = escapeHtml(route.heroSubtitle);

        const breadcrumbJsonLd = `<script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Pendo Kenya', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: route.label, item: canonicalUrl },
          ],
        })}</script>`;

        const routeFaqs = getFaqsForRoute(route);
        const routeFaqJsonLd = `<script id="pendo-faq-schema" type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          ...buildFaqPageSchema(routeFaqs),
        })}</script>`;

        const routeEditorialHtml = renderEditorialBlocks(route, routeFaqs);

        const html = (route.path === '/sw'
          ? rootBase.replace(/<html\s+lang="[^"]*"/i, '<html lang="sw"')
          : rootBase
        )
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`)
          .replace(
            /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
            `<meta name="description" content="${safeDesc}" />`
          )
          .replace(
            /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/,
            `<meta name="keywords" content="${safeKeywords}" />`
          )
          .replace(
            /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
            `<link rel="canonical" href="${canonicalUrl}" />`
          )
          .replace(
            /<link\s+rel="alternate"\s+hreflang="en-KE"\s+href="[^"]*"\s*\/?>/,
            `<link rel="alternate" hreflang="en-KE" href="${canonicalUrl}" />`
          )
          .replace(
            /<link\s+rel="alternate"\s+hreflang="x-default"\s+href="[^"]*"\s*\/?>/,
            `<link rel="alternate" hreflang="x-default" href="${canonicalUrl}" />`
          )
          .replace(
            /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
            `<meta property="og:url" content="${canonicalUrl}" />`
          )
          .replace(
            /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
            `<meta property="og:title" content="${safeTitle}" />`
          )
          .replace(
            /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
            `<meta property="og:description" content="${safeDesc}" />`
          )
          .replace(
            /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/,
            `<meta name="twitter:url" content="${canonicalUrl}" />`
          )
          .replace(
            /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
            `<meta name="twitter:title" content="${safeTitle}" />`
          )
          .replace(
            /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
            `<meta name="twitter:description" content="${safeDesc}" />`
          )
          .replace(
            /"url":\s*"https:\/\/www\.pendo\.website\/"/g,
            `"url": "${canonicalUrl}"`
          )
          .replace(
            /"@id":\s*"https:\/\/www\.pendo\.website\/#webpage"/,
            `"@id": "${canonicalUrl}#webpage"`
          )
          .replace(
            /<script id="pendo-faq-schema" type="application\/ld\+json">[\s\S]*?<\/script>/,
            routeFaqJsonLd
          )
          .replace(
            /<\/head>/,
            `  ${breadcrumbJsonLd}\n  </head>`
          )
          .replace(
            /(<main id="main-content"[\s\S]*?<h1[^>]*>)[\s\S]*?(<\/h1>)/,
            `$1${safeH1}$2`
          )
          .replace(
            /(<main id="main-content"[\s\S]*?<p[^>]*>)[\s\S]*?(<\/p>)/,
            `$1${safeSubtitle}$2`
          )
          .replace(
            /(<nav aria-label="Kenyan &amp; Diaspora Dating Routes"[\s\S]*?<\/nav>)/,
            `$1\n          ${routeEditorialHtml}`
          );

        const routeDir = path.join(distDir, slug);
        fs.mkdirSync(routeDir, { recursive: true });
        fs.writeFileSync(path.join(routeDir, 'index.html'), html, 'utf-8');
      }
      console.log(`[SEO Prerender] Generated robots.txt + 4 XML sitemaps + ${SEO_ROUTES.length} enriched static route HTML pages in dist/`);
    },
  };
}

export default defineConfig({
      server: {
        port: 3000,
        host: '0.0.0.0',
        hmr: false,
        ws: false,
      },
      plugins: [
        react(),
        tailwindcss(),
        seoPrerenderPlugin(),
        VitePWA({
          injectRegister: 'script',
          registerType: 'prompt',
          includeAssets: ['favicon.png', 'apple-touch-icon.png', 'icon.svg', 'offline.html'],
          manifest: {
            id: '/',
            name: 'Pendo — Verified 18+ Global Dating & Matchmaking App',
            short_name: 'Pendo',
            description: 'Meet verified 18+ singles in Kenya and worldwide for real relationships. Safe onboarding, intentional matching, and community circles — 100% free.',
            theme_color: '#be123c',
            background_color: '#faf8f5',
            display: 'standalone',
            start_url: '/',
            scope: '/',
            icons: [
              {
                src: '/pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
              },
              {
                src: '/pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
              },
              {
                src: '/pwa-maskable-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
              },
            ],
          },
          workbox: {
            globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
            navigateFallbackDenylist: [
              /^\/api\//,
              /^\/\.well-known\//,
              /^\/sitemaps\//i,
              /^\/sitemap.*\.xml$/i,
              /^\/robots\.txt$/i,
              /^\/offline\.html$/i,
              /^\/llms\.txt$/i,
              /^\/ai-catalog\.json$/i,
              /^\/manifest\.webmanifest$/i,
              /^\/BingSiteAuth\.xml$/i,
              /^\/google[a-z0-9]+\.html$/i,
              /^\/[a-z0-9]{20,}\.txt$/i,
            ],
            runtimeCaching: [
              {
                urlPattern: /^\/api\/.*/i,
                handler: 'NetworkOnly',
              },
              {
                urlPattern: /^https:\/\/firestore\.googleapis\.com\/.*/i,
                handler: 'NetworkOnly',
              },
              {
                urlPattern: /^https:\/\/firebasestorage\.googleapis\.com\/.*/i,
                handler: 'NetworkOnly',
              },
              {
                urlPattern: /^https:\/\/storage\.googleapis\.com\/.*/i,
                handler: 'NetworkOnly',
              },
              {
                urlPattern: /^https:\/\/identitytoolkit\.googleapis\.com\/.*/i,
                handler: 'NetworkOnly',
              },
              {
                urlPattern: /^https:\/\/securetoken\.googleapis\.com\/.*/i,
                handler: 'NetworkOnly',
              },
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'google-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'gstatic-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: /^https:\/\/picsum\.photos\/.*/i,
                handler: 'StaleWhileRevalidate',
                options: {
                  cacheName: 'profile-images-cache',
                  expiration: {
                    maxEntries: 60,
                    maxAgeSeconds: 60 * 60 * 24 * 7,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
            ],
          },
          devOptions: {
            enabled: false,
            type: 'module',
          },
        }),
      ],
      esbuild: {
        drop: ['debugger'],
      },
      build: {
        target: 'esnext',
        minify: 'esbuild',
        cssMinify: 'esbuild',
        sourcemap: false,
        cssCodeSplit: true,
        rollupOptions: {
          output: {
            manualChunks(id) {
              if (!id.includes('node_modules')) return undefined;
              if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) {
                return 'vendor-react';
              }
              if (id.includes('/firebase/') || id.includes('/@firebase/')) {
                return 'vendor-firebase';
              }
              if (id.includes('/lucide-react/')) {
                return 'vendor-icons';
              }
              if (id.includes('/motion/') || id.includes('/framer-motion/')) {
                return 'vendor-motion';
              }
              if (id.includes('/@vis.gl/') || id.includes('/pigeon-maps/') || id.includes('/d3')) {
                return 'vendor-maps';
              }
              return 'vendor-misc';
            }
          }
        }
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
});

