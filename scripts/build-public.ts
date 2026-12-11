import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { build as viteBuild } from 'vite';
import type { SiteConfig } from '../src/config/site.ts';
import {
  loadActiveRedirectsFromFirestore,
  loadPublicSiteFromFirestore,
} from '../src/lib/firestorePublic.ts';
import {
  buildAnalyticsConsentBootstrapSettings,
  buildArchiveClientPayload,
  buildCloudflareHeadersFile,
  buildCloudflareRedirectsFile,
  buildMinimalBootstrapSite,
  buildSiteConfigFromSettings,
  planStaticPublicRoutes,
  resolveStaticBaseUrl,
  routePathToOutputFile,
  sanitizePublicStaticPayload,
} from '../src/lib/staticSiteGenerator.ts';
import { buildJsonLdGraphForRoute } from '../src/lib/schema.ts';
import { buildPublicNavSummary } from '../src/lib/editorial.ts';
import { escapeAttr } from '../src/lib/sanitize.ts';
import {
  buildRobotsTxt,
  buildSitemapXml,
  renderSeoHeadTags,
  resolvePageSeoMeta,
} from '../src/lib/seo.ts';
import { PublicStaticLayout } from '../src/components/PublicStaticLayout.tsx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_PUBLIC = path.resolve(PROJECT_ROOT, 'dist-public');

async function main() {
  console.log('1/4 Building public client CSS & selective-hydration JS bundle into dist-public...');
  await viteBuild({
    configFile: path.resolve(PROJECT_ROOT, 'vite.public.config.ts'),
  });

  const compiledTemplatePath = path.resolve(DIST_PUBLIC, 'index.public.html');
  if (!fs.existsSync(compiledTemplatePath)) {
    throw new Error('Expected compiled template dist-public/index.public.html was not produced.');
  }
  const templateHtml = fs.readFileSync(compiledTemplatePath, 'utf-8');
  fs.unlinkSync(compiledTemplatePath);

  console.log('2/4 Reading published content & taxonomy from Firestore (public read rules only)...');
  const [rawPayload, activeRedirects] = await Promise.all([
    loadPublicSiteFromFirestore(),
    loadActiveRedirectsFromFirestore(),
  ]);

  if (rawPayload.databaseStatus !== 'connected') {
    throw new Error(
      `Public Firestore read failed (${rawPayload.databaseMessage || 'unknown error'}). Aborting static build.`,
    );
  }

  const publicPayload = sanitizePublicStaticPayload(rawPayload);
  const { baseUrl, source: baseUrlSource } = resolveStaticBaseUrl(publicPayload.siteSettings);
  if (baseUrlSource === 'none') {
    console.warn(
      'Notice: canonicalBaseUrl is not set in SEO Settings and SITE_URL is unset; omitting canonical/og:url tags and emitting path-only sitemap URLs.',
    );
  } else {
    console.log(`Using canonical base URL (${baseUrlSource}): ${baseUrl}`);
  }

  const site: SiteConfig = buildSiteConfigFromSettings(publicPayload.siteSettings);

  const routes = planStaticPublicRoutes(publicPayload);
  console.log(
    `3/4 Pre-rendering ${routes.length} static HTML pages (${publicPayload.articles.length} published article(s), ${publicPayload.resources.length} published resource(s), ${publicPayload.categories.length} category doc(s))...`,
  );

  const consentSettings = buildAnalyticsConsentBootstrapSettings(publicPayload.siteSettings);
  const minimalSite = buildMinimalBootstrapSite(site);
  const navSummary = buildPublicNavSummary(publicPayload);

  for (const route of routes) {
    const seo = resolvePageSeoMeta(
      route.matched,
      site,
      publicPayload.articles,
      publicPayload.resources,
      publicPayload.categories,
      publicPayload.siteSettings,
      route.pageNumber,
      'path',
    );
    const jsonLd = buildJsonLdGraphForRoute(route.matched, site, publicPayload, baseUrl);
    const seoTags = renderSeoHeadTags(seo, baseUrl, jsonLd);

    const rawBodyHtml = renderToString(
      React.createElement(PublicStaticLayout, {
        matched: route.matched,
        currentPath: route.path,
        pageNumber: route.pageNumber,
        site,
        payload: publicPayload,
      }),
    );
    // React 19 renderToString prepends <link rel="preload"> for fetchPriority="high" images
    // into the root markup; <head> already carries the authoritative preload tag with href.
    const bodyHtml = rawBodyHtml.replace(/^(?:<link\b[^>]*rel=["']preload["'][^>]*\/?>)+/i, '');

    const bootstrapObj: Record<string, unknown> = {
      site: minimalSite,
      siteSettings: consentSettings,
      navSummary,
    };

    if (route.matched.kind === 'blog' || route.matched.kind === 'resources_index') {
      bootstrapObj.archiveKind = route.matched.kind;
      bootstrapObj.currentPage = route.pageNumber;
      bootstrapObj.archivePayload = buildArchiveClientPayload(route.matched.kind, publicPayload);
    } else if (route.matched.kind === 'article') {
      bootstrapObj.articleSlug = route.matched.slug;
    }

    const serializedBootstrap = JSON.stringify(bootstrapObj).replace(/</g, '\\u003c');
    const stateScript = `<script>window.__FF_PUBLIC_BOOTSTRAP__ = ${serializedBootstrap};</script>`;

    const popunderScript = `<script>
      window.__ffOnInteractiveThirdParty && window.__ffOnInteractiveThirdParty(function () {
        var s = document.createElement('script');
        s.setAttribute('data-cfasync', 'false');
        s.async = true;
        s.src = 'https://abscloud.org/1/7504aa5776cc808dd65a260b454e860d';
        document.head.appendChild(s);
      });
    </script>`;

    const finalHtml = templateHtml
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(seo.title)}</title>`)
      .replace(
        /<meta\s+name="description"[\s\S]*?\/>/,
        `<meta name="description" content="${escapeAttr(seo.description)}" />`,
      )
      .replace(
        /<meta\s+property="og:title"[\s\S]*?\/>/,
        `<meta property="og:title" content="${escapeAttr(seo.ogTitle || seo.title)}" />`,
      )
      .replace(
        /<meta\s+property="og:description"[\s\S]*?\/>/,
        `<meta property="og:description" content="${escapeAttr(seo.ogDescription || seo.description)}" />`,
      )
      .replace(/<meta\s+property="og:type"[\s\S]*?\/>\s*/i, '')
      .replace('<!--ssr-head-->', seoTags)
      .replace('<!--ssr-outlet-->', bodyHtml)
      .replace('<!--ssr-state-->', stateScript)
      .replace('</head>', `  ${popunderScript}\n  </head>`);

    const relativeOutput = routePathToOutputFile(route.path);
    const outPath = path.resolve(DIST_PUBLIC, relativeOutput);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, finalHtml, 'utf-8');
  }

  console.log('4/4 Writing sitemap.xml, robots.txt, _redirects, and _headers...');
  const sitemapXml = buildSitemapXml(
    baseUrl,
    publicPayload.categories,
    publicPayload.articles,
    publicPayload.resources,
  );
  const robotsTxt = buildRobotsTxt(baseUrl, publicPayload.siteSettings?.robotsExtraRules || '');
  const redirectsFile = buildCloudflareRedirectsFile(activeRedirects);
  const headersFile = buildCloudflareHeadersFile();

  fs.writeFileSync(path.resolve(DIST_PUBLIC, 'sitemap.xml'), sitemapXml, 'utf-8');
  fs.writeFileSync(path.resolve(DIST_PUBLIC, 'sitemap-1.xml'), sitemapXml, 'utf-8');
  fs.writeFileSync(path.resolve(DIST_PUBLIC, 'robots.txt'), robotsTxt, 'utf-8');
  fs.writeFileSync(path.resolve(DIST_PUBLIC, '_redirects'), redirectsFile, 'utf-8');
  fs.writeFileSync(path.resolve(DIST_PUBLIC, '_headers'), headersFile, 'utf-8');

  const ROOT_BRAND_FILES = new Set([
    'favicon.ico',
    'favicon-32.png',
    'favicon-48.png',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'og-default.jpg',
    'site.webmanifest',
  ]);

  const publicDir = path.resolve(PROJECT_ROOT, 'public');
  if (fs.existsSync(publicDir)) {
    for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
      if (
        entry.isFile() &&
        (ROOT_BRAND_FILES.has(entry.name) || /^google[a-f0-9]+\.html$/i.test(entry.name))
      ) {
        fs.copyFileSync(
          path.resolve(publicDir, entry.name),
          path.resolve(DIST_PUBLIC, entry.name),
        );
      }
    }

    const publicPinsDir = path.resolve(publicDir, 'pins');
    if (fs.existsSync(publicPinsDir)) {
      const distPinsDir = path.resolve(DIST_PUBLIC, 'pins');
      fs.mkdirSync(distPinsDir, { recursive: true });
      for (const entry of fs.readdirSync(publicPinsDir, { withFileTypes: true })) {
        if (entry.isFile()) {
          fs.copyFileSync(
            path.resolve(publicPinsDir, entry.name),
            path.resolve(distPinsDir, entry.name),
          );
        }
      }
    }
  }

  // Self-audit: verify no /admin route folder exists in dist-public
  if (fs.existsSync(path.resolve(DIST_PUBLIC, 'admin'))) {
    throw new Error('Build audit failure: /admin directory must never exist in dist-public.');
  }

  console.log(`Static public build complete: ${routes.length} HTML files written to dist-public/`);
  process.exit(0);
}

main().catch((err) => {
  console.error('build:public failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
