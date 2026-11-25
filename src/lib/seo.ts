import type {
  ArticleRecord,
  CategoryRecord,
  ResourceRecord,
  SiteSettingsRecord,
} from './contentTypes.ts';
import type { SiteConfig } from '../config/site.ts';
import type { MatchedRoute } from './router.ts';
import { findTaxonomyCategory, findTaxonomySubcategory } from './categoriesTaxonomy.ts';
import { escapeAttr, isSafeUrl } from './sanitize.ts';

export interface PageSeoMeta {
  title: string;
  description: string;
  robots: string;
  canonicalPath: string;
  canonicalOverride?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType: 'website' | 'article';
  siteName: string;
  googleSiteVerification?: string;
  httpStatus: 200 | 404;
}

export function resolvePageSeoMeta(
  route: MatchedRoute,
  site: SiteConfig,
  articles: ArticleRecord[] = [],
  resources: ResourceRecord[] = [],
  categories: CategoryRecord[] = [],
  siteSettings?: SiteSettingsRecord | null,
  pageNumber = 1,
  paginationMode: 'query' | 'path' = 'query',
): PageSeoMeta {
  const brand = siteSettings?.seoTitleSuffix?.trim() || site.brandName;
  const fallbackOgImage =
    siteSettings?.defaultOgImageUrl && isSafeUrl(siteSettings.defaultOgImageUrl)
      ? siteSettings.defaultOgImageUrl
      : undefined;
  const gscToken = siteSettings?.googleSiteVerification?.trim() || undefined;
  const pageSuffix = pageNumber > 1 ? ` — Page ${pageNumber}` : '';
  const paginatedPathSuffix =
    pageNumber > 1
      ? paginationMode === 'path'
        ? `/page/${pageNumber}`
        : `?page=${pageNumber}`
      : '';

  switch (route.kind) {
    case 'home':
      return {
        title: `${site.brandName} — ${site.tagline}`,
        description: site.description,
        robots: 'index, follow',
        canonicalPath: '/',
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    case 'blog':
      return {
        title: `Latest Articles${pageSuffix} — ${brand}`,
        description: `Essays, tutorials, and creative industry notes published by ${site.brandName}.`,
        robots: 'index, follow',
        canonicalPath: `/blog${paginatedPathSuffix}`,
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    case 'resources_index':
      return {
        title: `Creative Resource Library${pageSuffix} — ${brand}`,
        description: `Curated directory of free and commercial fonts, mockups, vectors, and studio software evaluated by ${site.brandName}.`,
        robots: 'index, follow',
        canonicalPath: `/resources${paginatedPathSuffix}`,
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    case 'article': {
      const article = articles.find((a) => a.slug === route.slug && a.status === 'published');
      if (!article) {
        return {
          title: `Article Not Found — ${brand}`,
          description: 'The requested editorial article could not be located.',
          robots: 'noindex, follow',
          canonicalPath: `/blog/${route.slug}`,
          ogType: 'website',
          siteName: site.brandName,
          httpStatus: 404,
        };
      }
      return {
        title: article.seoTitle || `${article.title} — ${brand}`,
        description: article.seoDescription || article.excerpt || site.description,
        robots: 'index, follow',
        canonicalPath: `/blog/${article.slug}`,
        canonicalOverride:
          article.canonicalUrl && isSafeUrl(article.canonicalUrl) ? article.canonicalUrl : undefined,
        ogTitle: article.ogTitle || article.seoTitle || article.title,
        ogDescription: article.ogDescription || article.seoDescription || article.excerpt,
        ogImage: article.ogImage || article.coverImageUrl || fallbackOgImage,
        ogType: 'article',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    }
    case 'category': {
      const tax = findTaxonomyCategory(route.categorySlug);
      const dbCat = categories.find((c) => c.slug === route.categorySlug && c.parentId === null);
      const name = dbCat?.name || tax?.name || route.categorySlug;
      const desc = dbCat?.description || tax?.description || site.description;
      return {
        title: `${name}${pageSuffix} — ${brand}`,
        description: desc,
        robots: 'index, follow',
        canonicalPath: `/${route.categorySlug}${paginatedPathSuffix}`,
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    }
    case 'subcategory': {
      const tax = findTaxonomySubcategory(route.categorySlug, route.subcategorySlug);
      const dbSub = categories.find(
        (c) => c.slug === route.subcategorySlug && c.parentSlug === route.categorySlug,
      );
      const name = dbSub?.name || tax?.sub.name || route.subcategorySlug;
      const parentName = tax?.main.name || route.categorySlug;
      const desc = dbSub?.description || tax?.sub.description || site.description;
      return {
        title: `${name} · ${parentName}${pageSuffix} — ${brand}`,
        description: desc,
        robots: 'index, follow',
        canonicalPath: `/${route.categorySlug}/${route.subcategorySlug}${paginatedPathSuffix}`,
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    }
    case 'resource': {
      const resource = resources.find((r) => r.slug === route.slug && r.status === 'published');
      if (!resource) {
        return {
          title: `Resource Not Found — ${brand}`,
          description: 'The requested creative resource could not be located.',
          robots: 'noindex, follow',
          canonicalPath: `/resources/${route.slug}`,
          ogType: 'website',
          siteName: site.brandName,
          httpStatus: 404,
        };
      }
      return {
        title: resource.seoTitle || `${resource.title} — ${brand}`,
        description: resource.seoDescription || resource.summary || site.description,
        robots: 'index, follow',
        canonicalPath: `/resources/${resource.slug}`,
        ogImage: resource.coverImageUrl || fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    }
    case 'about':
      return {
        title: `About — ${brand}`,
        description: `Editorial mission, curation standards, and independent ethos of ${site.brandName}.`,
        robots: 'index, follow',
        canonicalPath: '/about',
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    case 'privacy':
      return {
        title: `Privacy Policy — ${brand}`,
        description: `How ${site.brandName} handles reader privacy, analytics minimalism, and data protection.`,
        robots: 'index, follow',
        canonicalPath: '/privacy-policy',
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    case 'affiliate_disclosure':
      return {
        title: `Affiliate Disclosure — ${brand}`,
        description: `Transparent editorial guidelines explaining how ${site.brandName} selects tools and discloses affiliate relationships.`,
        robots: 'index, follow',
        canonicalPath: '/affiliate-disclosure',
        ogImage: fallbackOgImage,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    case 'admin':
      return {
        title: `Editorial Studio — ${site.brandName}`,
        description: 'Protected editorial workspace.',
        robots: 'noindex, nofollow',
        canonicalPath: '/admin',
        ogType: 'website',
        siteName: site.brandName,
        httpStatus: 200,
      };
    case 'not_found':
      return {
        title: `404 Page Not Found — ${brand}`,
        description: 'The requested page could not be found.',
        robots: 'noindex, follow',
        canonicalPath: route.path,
        ogType: 'website',
        siteName: site.brandName,
        httpStatus: 404,
      };
  }
}

export function resolveCanonicalUrl(meta: PageSeoMeta, baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  if (meta.canonicalOverride) {
    return meta.canonicalOverride.startsWith('/')
      ? `${cleanBase}${meta.canonicalOverride}`
      : meta.canonicalOverride;
  }
  return `${cleanBase}${meta.canonicalPath}`;
}

export function renderSeoHeadTags(
  meta: PageSeoMeta,
  baseUrl: string,
  structuredDataJson?: Record<string, unknown> | null,
): string {
  const resolvedCanonical = resolveCanonicalUrl(meta, baseUrl);
  const resolvedOgTitle = meta.ogTitle || meta.title;
  const resolvedOgDesc = meta.ogDescription || meta.description;

  const tags = [
    `<meta name="robots" content="${escapeAttr(meta.robots)}" />`,
    `<meta property="og:type" content="${escapeAttr(meta.ogType)}" />`,
    `<meta property="og:site_name" content="${escapeAttr(meta.siteName)}" />`,
    `<link rel="canonical" href="${escapeAttr(resolvedCanonical)}" />`,
    `<meta property="og:url" content="${escapeAttr(resolvedCanonical)}" />`,
    `<meta name="twitter:title" content="${escapeAttr(resolvedOgTitle)}" />`,
    `<meta name="twitter:description" content="${escapeAttr(resolvedOgDesc)}" />`,
  ];

  if (meta.ogImage && isSafeUrl(meta.ogImage)) {
    tags.push(`<meta property="og:image" content="${escapeAttr(meta.ogImage)}" />`);
    tags.push(`<meta name="twitter:image" content="${escapeAttr(meta.ogImage)}" />`);
  }

  if (meta.googleSiteVerification) {
    tags.push(
      `<meta name="google-site-verification" content="${escapeAttr(meta.googleSiteVerification)}" />`,
    );
  }

  if (structuredDataJson) {
    const safeJson = JSON.stringify(structuredDataJson).replace(/</g, '\\u003c');
    tags.push(
      `<script id="folio-structured-data" type="application/ld+json">${safeJson}</script>`,
    );
  }

  return tags.join('\n    ');
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function syncClientSeoHead(
  meta: PageSeoMeta,
  baseUrl: string,
  structuredDataJson: Record<string, unknown> | null,
): void {
  if (typeof document === 'undefined') return;
  document.title = meta.title;

  const resolvedCanonical = resolveCanonicalUrl(meta, baseUrl);
  const ogTitle = meta.ogTitle || meta.title;
  const ogDescription = meta.ogDescription || meta.description;

  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('name', 'robots', meta.robots);
  upsertMetaTag('property', 'og:title', ogTitle);
  upsertMetaTag('property', 'og:description', ogDescription);
  upsertMetaTag('property', 'og:type', meta.ogType);
  upsertMetaTag('property', 'og:site_name', meta.siteName);
  upsertMetaTag('property', 'og:url', resolvedCanonical);
  upsertMetaTag('name', 'twitter:title', ogTitle);
  upsertMetaTag('name', 'twitter:description', ogDescription);

  if (meta.ogImage && isSafeUrl(meta.ogImage)) {
    upsertMetaTag('property', 'og:image', meta.ogImage);
    upsertMetaTag('name', 'twitter:image', meta.ogImage);
  }

  let canonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', resolvedCanonical);

  const existingScript = document.getElementById('folio-structured-data');
  if (structuredDataJson) {
    const safeJson = JSON.stringify(structuredDataJson).replace(/</g, '\\u003c');
    if (existingScript) {
      existingScript.textContent = safeJson;
    } else {
      const script = document.createElement('script');
      script.id = 'folio-structured-data';
      script.type = 'application/ld+json';
      script.textContent = safeJson;
      document.head.appendChild(script);
    }
  } else if (existingScript) {
    existingScript.remove();
  }
}

export function buildRobotsTxt(baseUrl: string, extraRules = ''): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /api/admin',
  ];

  const cleanedExtra = extraRules
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.toLowerCase().startsWith('sitemap:'));

  if (cleanedExtra.length > 0) {
    lines.push(...cleanedExtra);
  }

  lines.push('', `Sitemap: ${cleanBase}/sitemap.xml`, '');
  return lines.join('\n');
}

export function buildSitemapXml(
  baseUrl: string,
  categories: CategoryRecord[],
  articles: ArticleRecord[],
  resources: ResourceRecord[],
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const staticPaths = [
    '/',
    '/blog',
    '/resources',
    '/about',
    '/privacy-policy',
    '/affiliate-disclosure',
  ];

  const categoryEntries = categories.map((c) => ({
    path: c.parentSlug ? `/${c.parentSlug}/${c.slug}` : `/${c.slug}`,
    lastmod: (c.updatedAt || '').slice(0, 10),
  }));
  const articleEntries = articles
    .filter((a) => a.status === 'published')
    .map((a) => ({
      path: `/blog/${a.slug}`,
      lastmod: (a.updatedAt || a.publishedAt || '').slice(0, 10),
    }));
  const resourceEntries = resources
    .filter((r) => r.status === 'published')
    .map((r) => ({
      path: `/resources/${r.slug}`,
      lastmod: (r.updatedAt || '').slice(0, 10),
    }));

  const deduped = new Map<string, string>();
  for (const p of staticPaths) deduped.set(p, '');
  for (const item of [...categoryEntries, ...articleEntries, ...resourceEntries]) {
    deduped.set(item.path, item.lastmod);
  }

  const urlNodes = Array.from(deduped.entries())
    .map(([p, lastmod]) => {
      const lastModTag = lastmod ? `\n    <lastmod>${escapeAttr(lastmod)}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeAttr(`${cleanBase}${p}`)}</loc>${lastModTag}\n    <changefreq>${p === '/' || p === '/blog' ? 'daily' : 'weekly'}</changefreq>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
}
