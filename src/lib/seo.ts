import type {
  ArticleRecord,
  CategoryRecord,
  ResourceRecord,
  SiteSettingsRecord,
} from './contentTypes.ts';
import type { SiteConfig } from '../config/site.ts';
import { toTrailingSlashUrlPath, type MatchedRoute } from './router.ts';
import { findTaxonomyCategory, findTaxonomySubcategory } from './categoriesTaxonomy.ts';
import { getLocalWebpPlateInfo, normalizePublicImageAlt } from './editorial.ts';
import { escapeAttr, isSafeUrl } from './sanitize.ts';
import { buildUnsplashImageUrl, buildUnsplashSrcSet, isUnsplashImageUrl } from './unsplash.ts';

const DEFAULT_OG_IMAGE_PATH = '/og-default.jpg';
const DEFAULT_OG_IMAGE_WIDTH = 1200;
const DEFAULT_OG_IMAGE_HEIGHT = 630;

export interface HeroPreloadMeta {
  href: string;
  imageSrcSet?: string;
  imageSizes?: string;
}

export interface PageSeoMeta {
  title: string;
  description: string;
  robots: string;
  canonicalPath: string;
  canonicalOverride?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  ogImageAlt?: string;
  ogType: 'website' | 'article';
  siteName: string;
  googleSiteVerification?: string;
  pinterestDomainVerify?: string;
  preloadHero?: HeroPreloadMeta;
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
    (siteSettings?.defaultOgImageUrl && isSafeUrl(siteSettings.defaultOgImageUrl)
      ? siteSettings.defaultOgImageUrl.trim()
      : '') || DEFAULT_OG_IMAGE_PATH;
  const fallbackOgWidth = DEFAULT_OG_IMAGE_WIDTH;
  const fallbackOgHeight = DEFAULT_OG_IMAGE_HEIGHT;
  const fallbackOgAlt = `${site.brandName} — ${site.tagline}`;
  const gscToken = siteSettings?.googleSiteVerification?.trim() || undefined;
  const pinterestToken = siteSettings?.pinterestDomainVerify?.trim() || undefined;
  const pageSuffix = pageNumber > 1 ? ` — Page ${pageNumber}` : '';
  const paginatedPathSuffix =
    pageNumber > 1
      ? paginationMode === 'path'
        ? `/page/${pageNumber}`
        : `?page=${pageNumber}`
      : '';

  switch (route.kind) {
    case 'home': {
      const heroSrc = site.plates.heroStudio.url;
      const localHero = getLocalWebpPlateInfo(heroSrc);
      return {
        title: `${site.brandName}: Design Resources, Tools & Tutorials`,
        description: site.description,
        robots: 'index, follow',
        canonicalPath: '/',
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        pinterestDomainVerify: pinterestToken,
        preloadHero: heroSrc
          ? {
              href: heroSrc,
              ...(localHero ? { imageSrcSet: localHero.srcSet } : {}),
              imageSizes: '(max-width: 1024px) 100vw, 50vw',
            }
          : undefined,
        httpStatus: 200,
      };
    }
    case 'blog':
      return {
        title: `Latest Articles${pageSuffix} — ${brand}`,
        description: `Essays, tutorials, and creative industry notes published by ${site.brandName}.`,
        robots: 'index, follow',
        canonicalPath: toTrailingSlashUrlPath(`/blog${paginatedPathSuffix}`),
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    case 'resources_index': {
      const hasPublishedResources = resources.some((r) => r.status === 'published');
      return {
        title: `Creative Resource Library${pageSuffix} — ${brand}`,
        description: `Guides and recommendations for free and commercial fonts, mockups, vectors, and creative tools from ${site.brandName}.`,
        robots: hasPublishedResources ? 'index, follow' : 'noindex, follow',
        canonicalPath: toTrailingSlashUrlPath(`/resources${paginatedPathSuffix}`),
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        httpStatus: 200,
      };
    }
    case 'article': {
      const article = articles.find((a) => a.slug === route.slug && a.status === 'published');
      if (!article) {
        return {
          title: `Article Not Found — ${brand}`,
          description: 'The requested editorial article could not be located.',
          robots: 'noindex, follow',
          canonicalPath: toTrailingSlashUrlPath(`/blog/${route.slug}`),
          ogImage: fallbackOgImage,
          ogImageWidth: fallbackOgWidth,
          ogImageHeight: fallbackOgHeight,
          ogImageAlt: fallbackOgAlt,
          ogType: 'website',
          siteName: site.brandName,
          httpStatus: 404,
        };
      }
      const rawHero = (article.coverImageUrl || article.ogImage || '').trim();
      const hasArticleHero = Boolean(rawHero && isSafeUrl(rawHero));
      const articleOgImage = hasArticleHero
        ? isUnsplashImageUrl(rawHero)
          ? buildUnsplashImageUrl(rawHero, {
              width: DEFAULT_OG_IMAGE_WIDTH,
              height: DEFAULT_OG_IMAGE_HEIGHT,
            })
          : rawHero
        : fallbackOgImage;
      const articleOgAlt = hasArticleHero
        ? normalizePublicImageAlt(
            article.coverImageAlt?.trim() || article.ogTitle || article.seoTitle || article.title,
          )
        : fallbackOgAlt;
      const articleCoverUrl = (article.coverImageUrl || '').trim();
      const hasCoverPreload = Boolean(articleCoverUrl && isSafeUrl(articleCoverUrl));
      const preloadHref = hasCoverPreload
        ? isUnsplashImageUrl(articleCoverUrl)
          ? buildUnsplashImageUrl(articleCoverUrl, {
              width: 1400,
              aspectRatio: '16:9',
              quality: 80,
            })
          : articleCoverUrl
        : '';
      const preloadSrcSet = hasCoverPreload
        ? isUnsplashImageUrl(articleCoverUrl)
          ? buildUnsplashSrcSet(articleCoverUrl, {
              widths: [480, 800, 1200, 1600],
              aspectRatio: '16:9',
              quality: 80,
            })
          : getLocalWebpPlateInfo(articleCoverUrl)?.srcSet
        : undefined;
      return {
        title: article.seoTitle || `${article.title} — ${brand}`,
        description: article.seoDescription || article.excerpt || site.description,
        robots: 'index, follow',
        canonicalPath: toTrailingSlashUrlPath(`/blog/${article.slug}`),
        canonicalOverride:
          article.canonicalUrl && isSafeUrl(article.canonicalUrl) ? article.canonicalUrl : undefined,
        ogTitle: article.ogTitle || article.seoTitle || article.title,
        ogDescription: article.ogDescription || article.seoDescription || article.excerpt,
        ogImage: articleOgImage,
        ogImageWidth: DEFAULT_OG_IMAGE_WIDTH,
        ogImageHeight: DEFAULT_OG_IMAGE_HEIGHT,
        ogImageAlt: articleOgAlt,
        ogType: 'article',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        preloadHero: preloadHref
          ? {
              href: preloadHref,
              ...(preloadSrcSet ? { imageSrcSet: preloadSrcSet } : {}),
              imageSizes: '(max-width: 768px) 100vw, 1200px',
            }
          : undefined,
        httpStatus: 200,
      };
    }
    case 'category': {
      const tax = findTaxonomyCategory(route.categorySlug);
      const dbCat = categories.find((c) => c.slug === route.categorySlug && c.parentId === null);
      const name = dbCat?.name || tax?.name || route.categorySlug;
      const desc = dbCat?.description || tax?.description || site.description;
      const hasContent =
        articles.some((a) => a.status === 'published' && a.categorySlug === route.categorySlug) ||
        resources.some((r) => r.status === 'published' && r.categorySlug === route.categorySlug);
      return {
        title: `${name}${pageSuffix} — ${brand}`,
        description: desc,
        robots: hasContent ? 'index, follow' : 'noindex, follow',
        canonicalPath: toTrailingSlashUrlPath(`/${route.categorySlug}${paginatedPathSuffix}`),
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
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
      const hasContent =
        articles.some(
          (a) =>
            a.status === 'published' &&
            a.categorySlug === route.categorySlug &&
            a.subcategorySlug === route.subcategorySlug,
        ) ||
        resources.some(
          (r) =>
            r.status === 'published' &&
            r.categorySlug === route.categorySlug &&
            r.subcategorySlug === route.subcategorySlug,
        );
      return {
        title: `${name} · ${parentName}${pageSuffix} — ${brand}`,
        description: desc,
        robots: hasContent ? 'index, follow' : 'noindex, follow',
        canonicalPath: toTrailingSlashUrlPath(
          `/${route.categorySlug}/${route.subcategorySlug}${paginatedPathSuffix}`,
        ),
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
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
          canonicalPath: toTrailingSlashUrlPath(`/resources/${route.slug}`),
          ogImage: fallbackOgImage,
          ogImageWidth: fallbackOgWidth,
          ogImageHeight: fallbackOgHeight,
          ogImageAlt: fallbackOgAlt,
          ogType: 'website',
          siteName: site.brandName,
          httpStatus: 404,
        };
      }
      const resCover = (resource.coverImageUrl || '').trim();
      const hasResCover = Boolean(resCover && isSafeUrl(resCover));
      const resPreloadHref = hasResCover
        ? isUnsplashImageUrl(resCover)
          ? buildUnsplashImageUrl(resCover, { width: 1400, aspectRatio: '4:3', quality: 80 })
          : resCover
        : '';
      const resPreloadSrcSet = hasResCover
        ? isUnsplashImageUrl(resCover)
          ? buildUnsplashSrcSet(resCover, { widths: [480, 800, 1200, 1600], aspectRatio: '4:3', quality: 80 })
          : getLocalWebpPlateInfo(resCover)?.srcSet
        : undefined;
      return {
        title: resource.seoTitle || `${resource.title} — ${brand}`,
        description: resource.seoDescription || resource.summary || site.description,
        robots: 'index, follow',
        canonicalPath: toTrailingSlashUrlPath(`/resources/${resource.slug}`),
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        preloadHero: resPreloadHref
          ? {
              href: resPreloadHref,
              ...(resPreloadSrcSet ? { imageSrcSet: resPreloadSrcSet } : {}),
              imageSizes: '(max-width: 768px) 100vw, 1200px',
            }
          : undefined,
        httpStatus: 200,
      };
    }
    case 'about': {
      const aboutHero = site.plates.aboutAtelier.url;
      const localAbout = getLocalWebpPlateInfo(aboutHero);
      return {
        title: `About — ${brand}`,
        description: `Editorial mission, curation standards, and independent ethos of ${site.brandName}.`,
        robots: 'index, follow',
        canonicalPath: '/about/',
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
        ogType: 'website',
        siteName: site.brandName,
        googleSiteVerification: gscToken,
        preloadHero: aboutHero
          ? {
              href: aboutHero,
              ...(localAbout ? { imageSrcSet: localAbout.srcSet } : {}),
              imageSizes: '(max-width: 1024px) 100vw, 42vw',
            }
          : undefined,
        httpStatus: 200,
      };
    }
    case 'privacy':
      return {
        title: `Privacy Policy — ${brand}`,
        description: `How ${site.brandName} handles reader privacy, analytics minimalism, and data protection.`,
        robots: 'index, follow',
        canonicalPath: '/privacy-policy/',
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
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
        canonicalPath: '/affiliate-disclosure/',
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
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
        ogImage: fallbackOgImage,
        ogImageWidth: fallbackOgWidth,
        ogImageHeight: fallbackOgHeight,
        ogImageAlt: fallbackOgAlt,
        ogType: 'website',
        siteName: site.brandName,
        httpStatus: 404,
      };
  }
}

export function resolveCanonicalUrl(meta: PageSeoMeta, baseUrl: string): string {
  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
  if (meta.canonicalOverride) {
    if (meta.canonicalOverride.startsWith('/')) {
      const normalizedOverride = toTrailingSlashUrlPath(meta.canonicalOverride);
      return cleanBase ? `${cleanBase}${normalizedOverride}` : '';
    }
    return meta.canonicalOverride;
  }
  const normalizedCanonicalPath = toTrailingSlashUrlPath(meta.canonicalPath);
  return cleanBase ? `${cleanBase}${normalizedCanonicalPath}` : '';
}

export function resolveAbsoluteMediaUrl(rawUrl: string | undefined, baseUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeUrl(trimmed)) return '';
  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
  if (trimmed.startsWith('/')) {
    return cleanBase ? `${cleanBase}${trimmed}` : trimmed;
  }
  return trimmed;
}

export function renderSeoHeadTags(
  meta: PageSeoMeta,
  baseUrl: string,
  structuredDataJson?: Record<string, unknown> | null,
): string {
  const resolvedCanonical = resolveCanonicalUrl(meta, baseUrl);
  const resolvedOgTitle = meta.ogTitle || meta.title;
  const resolvedOgDesc = meta.ogDescription || meta.description;
  const resolvedOgImage = resolveAbsoluteMediaUrl(meta.ogImage, baseUrl);

  const tags = [
    `<meta name="robots" content="${escapeAttr(meta.robots)}" />`,
    `<meta property="og:type" content="${escapeAttr(meta.ogType)}" />`,
    `<meta property="og:site_name" content="${escapeAttr(meta.siteName)}" />`,
    ...(resolvedCanonical
      ? [
          `<link rel="canonical" href="${escapeAttr(resolvedCanonical)}" />`,
          `<meta property="og:url" content="${escapeAttr(resolvedCanonical)}" />`,
        ]
      : []),
    `<meta name="twitter:title" content="${escapeAttr(resolvedOgTitle)}" />`,
    `<meta name="twitter:description" content="${escapeAttr(resolvedOgDesc)}" />`,
  ];

  if (resolvedOgImage) {
    tags.push(`<meta property="og:image" content="${escapeAttr(resolvedOgImage)}" />`);
    if (meta.ogImageWidth) {
      tags.push(
        `<meta property="og:image:width" content="${escapeAttr(String(meta.ogImageWidth))}" />`,
      );
    }
    if (meta.ogImageHeight) {
      tags.push(
        `<meta property="og:image:height" content="${escapeAttr(String(meta.ogImageHeight))}" />`,
      );
    }
    if (meta.ogImageAlt) {
      tags.push(`<meta property="og:image:alt" content="${escapeAttr(meta.ogImageAlt)}" />`);
    }
    tags.push(`<meta name="twitter:image" content="${escapeAttr(resolvedOgImage)}" />`);
  }

  if (meta.preloadHero?.href) {
    const srcSetAttr = meta.preloadHero.imageSrcSet
      ? ` imagesrcset="${escapeAttr(meta.preloadHero.imageSrcSet)}"`
      : '';
    const sizesAttr = meta.preloadHero.imageSizes
      ? ` imagesizes="${escapeAttr(meta.preloadHero.imageSizes)}"`
      : '';
    tags.push(
      `<link rel="preload" as="image" href="${escapeAttr(meta.preloadHero.href)}"${srcSetAttr}${sizesAttr} fetchpriority="high" />`,
    );
  }

  if (meta.googleSiteVerification) {
    tags.push(
      `<meta name="google-site-verification" content="${escapeAttr(meta.googleSiteVerification)}" />`,
    );
  }

  if (meta.pinterestDomainVerify) {
    tags.push(
      `<meta name="p:domain_verify" content="${escapeAttr(meta.pinterestDomainVerify)}"/>`,
    );
  }

  if (meta.canonicalPath === '/') {
    tags.push(
      `<meta name='impact-site-verification' value='05a33574-a350-4b5f-92e2-77f9f068ed29'>`,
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
  const resolvedOgImage = resolveAbsoluteMediaUrl(meta.ogImage, baseUrl);

  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('name', 'robots', meta.robots);
  upsertMetaTag('property', 'og:title', ogTitle);
  upsertMetaTag('property', 'og:description', ogDescription);
  upsertMetaTag('property', 'og:type', meta.ogType);
  upsertMetaTag('property', 'og:site_name', meta.siteName);
  if (resolvedCanonical) {
    upsertMetaTag('property', 'og:url', resolvedCanonical);
  }
  upsertMetaTag('name', 'twitter:title', ogTitle);
  upsertMetaTag('name', 'twitter:description', ogDescription);

  if (resolvedOgImage) {
    upsertMetaTag('property', 'og:image', resolvedOgImage);
    if (meta.ogImageWidth) {
      upsertMetaTag('property', 'og:image:width', String(meta.ogImageWidth));
    }
    if (meta.ogImageHeight) {
      upsertMetaTag('property', 'og:image:height', String(meta.ogImageHeight));
    }
    if (meta.ogImageAlt) {
      upsertMetaTag('property', 'og:image:alt', meta.ogImageAlt);
    }
    upsertMetaTag('name', 'twitter:image', resolvedOgImage);
  }

  const existingCanonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (resolvedCanonical) {
    let canonicalEl = existingCanonicalEl;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', resolvedCanonical);
  } else if (existingCanonicalEl) {
    existingCanonicalEl.remove();
  }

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
  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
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

  if (cleanBase) {
    lines.push('', `Sitemap: ${cleanBase}/sitemap.xml`, '');
  } else {
    lines.push('');
  }
  return lines.join('\n');
}

export function buildSitemapXml(
  baseUrl: string,
  categories: CategoryRecord[],
  articles: ArticleRecord[],
  resources: ResourceRecord[],
): string {
  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
  const publishedArticles = articles.filter((a) => a.status === 'published');
  const publishedResources = resources.filter((r) => r.status === 'published');

  const staticPaths = [
    '/',
    '/blog/',
    ...(publishedResources.length > 0 ? ['/resources/'] : []),
    '/about/',
    '/privacy-policy/',
    '/affiliate-disclosure/',
  ];

  const categoryLastmod = new Map<string, string>();
  for (const c of categories) {
    const catPath = toTrailingSlashUrlPath(
      c.parentSlug ? `/${c.parentSlug}/${c.slug}` : `/${c.slug}`,
    );
    categoryLastmod.set(catPath, (c.updatedAt || '').slice(0, 10));
  }

  const populatedCategoryLastmod = new Map<string, string>();
  const registerCategoryPath = (catPath: string, itemDate: string) => {
    const normalizedPath = toTrailingSlashUrlPath(catPath);
    const existing = populatedCategoryLastmod.get(normalizedPath) || '';
    const candidate = itemDate || categoryLastmod.get(normalizedPath) || '';
    if (!existing || candidate > existing) {
      populatedCategoryLastmod.set(normalizedPath, candidate);
    }
  };

  for (const a of publishedArticles) {
    const itemDate = (a.updatedAt || a.publishedAt || '').slice(0, 10);
    if (a.categorySlug) {
      registerCategoryPath(`/${a.categorySlug}`, itemDate);
      if (a.subcategorySlug) {
        registerCategoryPath(`/${a.categorySlug}/${a.subcategorySlug}`, itemDate);
      }
    }
  }
  for (const r of publishedResources) {
    const itemDate = (r.updatedAt || '').slice(0, 10);
    if (r.categorySlug) {
      registerCategoryPath(`/${r.categorySlug}`, itemDate);
      if (r.subcategorySlug) {
        registerCategoryPath(`/${r.categorySlug}/${r.subcategorySlug}`, itemDate);
      }
    }
  }

  const categoryEntries = Array.from(populatedCategoryLastmod.entries()).map(([p, lastmod]) => ({
    path: p,
    lastmod,
  }));
  const articleEntries = publishedArticles.map((a) => ({
    path: toTrailingSlashUrlPath(`/blog/${a.slug}`),
    lastmod: (a.updatedAt || a.publishedAt || '').slice(0, 10),
  }));
  const resourceEntries = publishedResources.map((r) => ({
    path: toTrailingSlashUrlPath(`/resources/${r.slug}`),
    lastmod: (r.updatedAt || '').slice(0, 10),
  }));

  const deduped = new Map<string, string>();
  for (const p of staticPaths) deduped.set(toTrailingSlashUrlPath(p), '');
  for (const item of [...categoryEntries, ...articleEntries, ...resourceEntries]) {
    deduped.set(toTrailingSlashUrlPath(item.path), item.lastmod);
  }

  const urlNodes = Array.from(deduped.entries())
    .map(([p, lastmod]) => {
      const lastModTag = lastmod ? `\n    <lastmod>${escapeAttr(lastmod)}</lastmod>` : '';
      const locValue = cleanBase ? `${cleanBase}${p}` : p;
      return `  <url>\n    <loc>${escapeAttr(locValue)}</loc>${lastModTag}\n    <changefreq>${p === '/' || p === '/blog/' ? 'daily' : 'weekly'}</changefreq>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
}
