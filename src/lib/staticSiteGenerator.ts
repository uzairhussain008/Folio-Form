import { DEFAULT_SITE_CONFIG, type SiteConfig } from '../config/site.ts';
import type {
  ArticleRecord,
  CategoryRecord,
  PublicAffiliateRecommendation,
  PublicSitePayload,
  RedirectRecord,
  ResourceRecord,
  SiteSettingsRecord,
} from './contentTypes.ts';
import { SECTION_4_TAXONOMY } from './categoriesTaxonomy.ts';
import { isValidRealHttpsAffiliateUrl } from './editorial.ts';
import { toTrailingSlashUrlPath, type MatchedRoute } from './router.ts';
import { isSafeUrl, sanitizePlainText } from './sanitize.ts';

export const STATIC_BLOG_PAGE_SIZE = 9;
export const STATIC_CATEGORY_PAGE_SIZE = 9;
export const STATIC_RESOURCES_PAGE_SIZE = 9;

export interface StaticRouteEntry {
  path: string;
  pageNumber: number;
  matched: MatchedRoute;
  categorySlug?: string;
  subcategorySlug?: string;
}

export function resolveStaticBaseUrl(
  siteSettings?: SiteSettingsRecord | null,
  env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {},
): { baseUrl: string; source: 'siteSettings' | 'env' | 'none' } {
  const fromSettings = siteSettings?.canonicalBaseUrl?.trim() || '';
  if (fromSettings && isSafeUrl(fromSettings) && /^https?:\/\//i.test(fromSettings)) {
    return { baseUrl: fromSettings.replace(/\/+$/, ''), source: 'siteSettings' };
  }

  const fromEnv = (env.SITE_URL || '').trim();
  if (fromEnv && isSafeUrl(fromEnv) && /^https?:\/\//i.test(fromEnv)) {
    return { baseUrl: fromEnv.replace(/\/+$/, ''), source: 'env' };
  }

  return { baseUrl: '', source: 'none' };
}

export function isRealSocialProfileUrl(rawUrl?: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeUrl(trimmed) || !/^https?:\/\//i.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return cleanPath.length > 0;
  } catch {
    return false;
  }
}

export function buildSiteConfigFromSettings(
  siteSettings?: SiteSettingsRecord | null,
): SiteConfig {
  const instagram = isRealSocialProfileUrl(siteSettings?.instagramUrl)
    ? (siteSettings?.instagramUrl || '').trim()
    : '';
  const pinterest = isRealSocialProfileUrl(siteSettings?.pinterestUrl)
    ? (siteSettings?.pinterestUrl || '').trim()
    : '';
  const behance = isRealSocialProfileUrl(siteSettings?.behanceUrl)
    ? (siteSettings?.behanceUrl || '').trim()
    : '';

  return {
    ...DEFAULT_SITE_CONFIG,
    brandName: siteSettings?.brandName?.trim() || DEFAULT_SITE_CONFIG.brandName,
    tagline: siteSettings?.tagline?.trim() || DEFAULT_SITE_CONFIG.tagline,
    description: siteSettings?.description?.trim() || DEFAULT_SITE_CONFIG.description,
    accentColor: siteSettings?.accentColor?.trim() || DEFAULT_SITE_CONFIG.accentColor,
    editorialEmail: siteSettings?.editorialEmail?.trim() || '',
    socialLinks: {
      instagram,
      pinterest,
      behance,
      rss: DEFAULT_SITE_CONFIG.socialLinks.rss,
    },
  };
}

function sanitizePublicAffiliate(
  aff: PublicAffiliateRecommendation,
): PublicAffiliateRecommendation | null {
  if (
    !aff ||
    !aff.id ||
    !aff.merchantName?.trim() ||
    !aff.productName?.trim() ||
    !aff.ctaText?.trim() ||
    !aff.disclosureText?.trim()
  ) {
    return null;
  }
  const maybeStatus = (aff as { approvalStatus?: string }).approvalStatus;
  if (maybeStatus && maybeStatus !== 'approved') return null;
  if (!isValidRealHttpsAffiliateUrl(aff.affiliateUrl)) return null;
  return aff;
}

/**
 * Strictly filters a payload so only published articles, published resources,
 * categories, safe public settings, and validated affiliate recommendations remain.
 */
export function sanitizePublicStaticPayload(raw: PublicSitePayload): PublicSitePayload {
  const publishedArticles = (raw.articles || [])
    .filter((a) => a.status === 'published' && Boolean(a.slug?.trim()))
    .map((a) => ({
      ...a,
      // Never leak internal editorial workflow metadata into static HTML/JSON
      researchSummary: undefined,
      outlinePlan: undefined,
      editorialReviewNotes: undefined,
      flaggedBrokenUrls: undefined,
      manuallyVerifiedUrls: undefined,
      lastUrlCheckAt: undefined,
      unsplashSearchTerms: undefined,
    }));

  const publishedResources = (raw.resources || []).filter(
    (r) => r.status === 'published' && Boolean(r.slug?.trim()),
  );

  const approvedAffiliates = (raw.approvedAffiliates || [])
    .map(sanitizePublicAffiliate)
    .filter((item): item is PublicAffiliateRecommendation => Boolean(item));

  return {
    configured: true,
    databaseStatus: raw.databaseStatus,
    siteSettings: raw.siteSettings || null,
    categories: raw.categories || [],
    articles: publishedArticles,
    resources: publishedResources,
    approvedAffiliates,
  };
}

export function buildArchiveClientPayload(
  kind: 'blog' | 'resources_index',
  payload: PublicSitePayload,
): PublicSitePayload {
  return {
    configured: true,
    databaseStatus: 'connected',
    siteSettings: payload.siteSettings,
    categories: [],
    articles:
      kind === 'blog'
        ? payload.articles
            .filter((a) => a.status === 'published')
            .map((a) => ({
              ...a,
              bodyHtml: '',
              introduction: undefined,
              quickAnswer: undefined,
              keyTakeaways: undefined,
              faqItems: undefined,
              sourceReferences: undefined,
              supportingImages: undefined,
            }))
        : [],
    resources:
      kind === 'resources_index'
        ? payload.resources
            .filter((r) => r.status === 'published')
            .map((r) => ({
              ...r,
              descriptionHtml: '',
            }))
        : [],
    approvedAffiliates: [],
  };
}

export function buildAnalyticsConsentBootstrapSettings(
  siteSettings: SiteSettingsRecord | null,
): SiteSettingsRecord | null {
  if (!siteSettings) return null;
  return {
    id: siteSettings.id,
    brandName: siteSettings.brandName,
    tagline: siteSettings.tagline,
    description: siteSettings.description,
    accentColor: siteSettings.accentColor,
    editorialEmail: siteSettings.editorialEmail,
    heroHeadline: '',
    heroSubheadline: '',
    gaMeasurementId: siteSettings.gaMeasurementId || '',
    analyticsConsentRequired: siteSettings.analyticsConsentRequired !== false,
    canonicalBaseUrl: siteSettings.canonicalBaseUrl || '',
    updatedAt: '',
  };
}

export function buildMinimalBootstrapSite(site: SiteConfig): Pick<SiteConfig, 'brandName'> {
  return {
    brandName: sanitizePlainText(site.brandName, 120) || 'Folio & Form',
  };
}

/**
 * Plans every static HTML page to generate into dist-public.
 * Never emits /admin or non-published article/resource routes.
 */
export function planStaticPublicRoutes(payload: PublicSitePayload): StaticRouteEntry[] {
  const publishedArticles = payload.articles.filter((a) => a.status === 'published');
  const publishedResources = payload.resources.filter((r) => r.status === 'published');

  const routes: StaticRouteEntry[] = [];
  const seenPaths = new Set<string>();

  const pushRoute = (entry: StaticRouteEntry) => {
    const formattedPath = toTrailingSlashUrlPath(entry.path);
    if (formattedPath === '/admin/' || formattedPath.startsWith('/admin/')) return;
    if (seenPaths.has(formattedPath)) return;
    seenPaths.add(formattedPath);
    routes.push({ ...entry, path: formattedPath });
  };

  // Home
  pushRoute({ path: '/', pageNumber: 1, matched: { kind: 'home' } });

  // /blog/ and paginated pages (/blog/page/2/...)
  const blogTotalPages = Math.max(1, Math.ceil(publishedArticles.length / STATIC_BLOG_PAGE_SIZE));
  for (let page = 1; page <= blogTotalPages; page += 1) {
    pushRoute({
      path: page === 1 ? '/blog/' : `/blog/page/${page}/`,
      pageNumber: page,
      matched: { kind: 'blog' },
    });
  }

  // Individual published articles
  for (const article of publishedArticles) {
    pushRoute({
      path: `/blog/${article.slug}/`,
      pageNumber: 1,
      matched: { kind: 'article', slug: article.slug },
    });
  }

  // Main categories and subcategories (with pagination)
  const mainSlugs = new Set<string>(SECTION_4_TAXONOMY.map((c) => c.slug));
  for (const cat of payload.categories) {
    if (cat.parentId === null && cat.slug) {
      mainSlugs.add(cat.slug);
    }
  }

  for (const categorySlug of mainSlugs) {
    const matchingMainArticles = publishedArticles.filter(
      (a) => a.categorySlug === categorySlug,
    );
    const mainPages = Math.max(
      1,
      Math.ceil(matchingMainArticles.length / STATIC_CATEGORY_PAGE_SIZE),
    );
    for (let page = 1; page <= mainPages; page += 1) {
      pushRoute({
        path: page === 1 ? `/${categorySlug}/` : `/${categorySlug}/page/${page}/`,
        pageNumber: page,
        matched: { kind: 'category', categorySlug },
        categorySlug,
      });
    }

    const subSlugs = new Set<string>();
    const taxMain = SECTION_4_TAXONOMY.find((c) => c.slug === categorySlug);
    if (taxMain) {
      taxMain.subcategories.forEach((s) => subSlugs.add(s.slug));
    }
    payload.categories
      .filter((c) => c.parentSlug === categorySlug && c.slug)
      .forEach((c) => subSlugs.add(c.slug));

    for (const subcategorySlug of subSlugs) {
      const matchingSubArticles = publishedArticles.filter(
        (a) => a.categorySlug === categorySlug && a.subcategorySlug === subcategorySlug,
      );
      const subPages = Math.max(
        1,
        Math.ceil(matchingSubArticles.length / STATIC_CATEGORY_PAGE_SIZE),
      );
      for (let page = 1; page <= subPages; page += 1) {
        pushRoute({
          path:
            page === 1
              ? `/${categorySlug}/${subcategorySlug}/`
              : `/${categorySlug}/${subcategorySlug}/page/${page}/`,
          pageNumber: page,
          matched: { kind: 'subcategory', categorySlug, subcategorySlug },
          categorySlug,
          subcategorySlug,
        });
      }
    }
  }

  // /resources/ and pagination
  const resourcesTotalPages = Math.max(
    1,
    Math.ceil(publishedResources.length / STATIC_RESOURCES_PAGE_SIZE),
  );
  for (let page = 1; page <= resourcesTotalPages; page += 1) {
    pushRoute({
      path: page === 1 ? '/resources/' : `/resources/page/${page}/`,
      pageNumber: page,
      matched: { kind: 'resources_index' },
    });
  }

  // Individual published resources
  for (const resource of publishedResources) {
    pushRoute({
      path: `/resources/${resource.slug}/`,
      pageNumber: 1,
      matched: { kind: 'resource', slug: resource.slug },
    });
  }

  // Editorial info pages & 404
  pushRoute({ path: '/about/', pageNumber: 1, matched: { kind: 'about' } });
  pushRoute({ path: '/privacy-policy/', pageNumber: 1, matched: { kind: 'privacy' } });
  pushRoute({
    path: '/affiliate-disclosure/',
    pageNumber: 1,
    matched: { kind: 'affiliate_disclosure' },
  });
  pushRoute({ path: '/404.html', pageNumber: 1, matched: { kind: 'not_found', path: '/404.html' } });

  return routes;
}

export function routePathToOutputFile(routePath: string): string {
  if (routePath === '/') return 'index.html';
  if (routePath === '/404.html') return '404.html';
  const clean = routePath.replace(/^\/+|\/+$/g, '');
  if (!clean) return 'index.html';
  return `${clean}/index.html`;
}

function isSafeStaticRedirectPath(rawPath: string): boolean {
  const trimmed = (rawPath || '').trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return false;
  if (/[\r\n\s]/.test(trimmed)) return false;
  if (trimmed === '/admin' || trimmed.startsWith('/admin/')) return false;
  if (trimmed === '/api' || trimmed.startsWith('/api/')) return false;
  return true;
}

export function buildCloudflareRedirectsFile(redirects: RedirectRecord[]): string {
  const lines: string[] = [
    '# Active slug & editorial redirects',
  ];

  const seenFrom = new Set<string>();
  for (const item of redirects) {
    if (!item.active) continue;
    const fromPath = (item.fromPath || '').trim();
    const toPath = (item.toPath || '').trim();
    if (!isSafeStaticRedirectPath(fromPath) || !isSafeStaticRedirectPath(toPath)) continue;
    if (fromPath === toPath || seenFrom.has(fromPath)) continue;
    seenFrom.add(fromPath);
    const code = item.statusCode === 302 ? 302 : 301;
    lines.push(`${fromPath} ${toPath} ${code}`);
  }

  lines.push('');
  return lines.join('\n');
}

export function buildCloudflareHeadersFile(): string {
  return [
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: SAMEORIGIN',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-XSS-Protection: 0',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '  Cache-Control: public, max-age=300, must-revalidate',
    '',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/src/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/sitemap.xml',
    '  Content-Type: application/xml; charset=utf-8',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=0, must-revalidate',
    '',
    '/sitemap-1.xml',
    '  Content-Type: application/xml; charset=utf-8',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=0, must-revalidate',
    '',
    '/robots.txt',
    '  Content-Type: text/plain; charset=utf-8',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=0, must-revalidate',
    '',
    '/404.html',
    '  X-Robots-Tag: noindex, follow',
    '  Cache-Control: no-store',
    '',
  ].join('\n');
}

export function mergeCategoriesWithTaxonomy(
  categories: CategoryRecord[],
): CategoryRecord[] {
  return categories;
}

export function extractArticleUrlsForAudit(articles: ArticleRecord[]): string[] {
  return articles.map((a) => a.slug);
}

export function extractResourceUrlsForAudit(resources: ResourceRecord[]): string[] {
  return resources.map((r) => r.slug);
}
