import type {
  AffiliateLinkRecord,
  ArticleRecord,
  MediaRecord,
  PublicAffiliateRecommendation,
  PublicSitePayload,
  SupportingImageItem,
} from './contentTypes.ts';
import { addUnsplashUtmParams } from './unsplash.ts';
import { toTrailingSlashUrlPath } from './router.ts';
import { isSafeUrl, sanitizePlainText, sanitizeSlug } from './sanitize.ts';

const GENERIC_SINGLE_WORD_ALT_RE = /^[a-z0-9._-]+$/i;

export function normalizePublicImageAlt(
  rawAlt?: string | null,
  betterDescription?: string | null,
): string {
  const trimmed = (rawAlt || '').trim();
  const fallback = (betterDescription || '').trim();
  if (!trimmed || GENERIC_SINGLE_WORD_ALT_RE.test(trimmed)) {
    if (fallback && !GENERIC_SINGLE_WORD_ALT_RE.test(fallback)) {
      return fallback;
    }
    return 'Creative design workspace';
  }
  return trimmed;
}

export interface LocalWebpPlateInfo {
  srcSet: string;
  width: number;
  height: number;
}

const LOCAL_WEBP_PLATE_MAP: Record<string, LocalWebpPlateInfo> = {
  '/src/assets/images/editorial_studio_hero_1794931012686.webp': {
    srcSet:
      '/src/assets/images/editorial_studio_hero_1794931012686-480w.webp 480w, /src/assets/images/editorial_studio_hero_1794931012686-800w.webp 800w, /src/assets/images/editorial_studio_hero_1794931012686.webp 1200w',
    width: 1200,
    height: 670,
  },
  '/src/assets/images/editorial_print_specimens_1794931012737.webp': {
    srcSet:
      '/src/assets/images/editorial_print_specimens_1794931012737-480w.webp 480w, /src/assets/images/editorial_print_specimens_1794931012737-800w.webp 800w, /src/assets/images/editorial_print_specimens_1794931012737.webp 1200w',
    width: 1200,
    height: 896,
  },
  '/src/assets/images/editorial_creator_desk_1794931013324.webp': {
    srcSet:
      '/src/assets/images/editorial_creator_desk_1794931013324-480w.webp 480w, /src/assets/images/editorial_creator_desk_1794931013324-800w.webp 800w, /src/assets/images/editorial_creator_desk_1794931013324.webp 1200w',
    width: 1200,
    height: 896,
  },
  '/src/assets/images/editorial_about_atelier_1794931014687.webp': {
    srcSet:
      '/src/assets/images/editorial_about_atelier_1794931014687-480w.webp 480w, /src/assets/images/editorial_about_atelier_1794931014687-720w.webp 720w, /src/assets/images/editorial_about_atelier_1794931014687.webp 896w',
    width: 896,
    height: 1200,
  },
};

export function getLocalWebpPlateInfo(src: string): LocalWebpPlateInfo | undefined {
  return LOCAL_WEBP_PLATE_MAP[(src || '').trim()];
}

export interface PublicNavSummary {
  populatedCategorySlugs: string[];
  populatedSubcategoryKeys: string[];
  hasPublishedResources: boolean;
}

export function buildPublicNavSummary(payload?: PublicSitePayload | null): PublicNavSummary {
  const publishedArticles = (payload?.articles || []).filter((a) => a.status === 'published');
  const publishedResources = (payload?.resources || []).filter((r) => r.status === 'published');

  const catSlugs = new Set<string>();
  const subKeys = new Set<string>();

  for (const a of publishedArticles) {
    if (a.categorySlug) {
      catSlugs.add(a.categorySlug);
      if (a.subcategorySlug) {
        subKeys.add(`${a.categorySlug}/${a.subcategorySlug}`);
      }
    }
  }
  for (const r of publishedResources) {
    if (r.categorySlug) {
      catSlugs.add(r.categorySlug);
      if (r.subcategorySlug) {
        subKeys.add(`${r.categorySlug}/${r.subcategorySlug}`);
      }
    }
  }

  return {
    populatedCategorySlugs: Array.from(catSlugs).sort(),
    populatedSubcategoryKeys: Array.from(subKeys).sort(),
    hasPublishedResources: publishedResources.length > 0,
  };
}

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

/**
 * Extracts h2/h3 headings from sanitized HTML and injects stable id attributes
 * so an editorial Table of Contents works without mutating stored HTML.
 */
export function extractTocAndDecorateHtml(html: string): {
  htmlWithAnchors: string;
  toc: TocHeading[];
} {
  if (!html) return { htmlWithAnchors: '', toc: [] };

  const toc: TocHeading[] = [];
  const usedIds = new Set<string>();

  const htmlWithAnchors = html.replace(
    /<(h[23])(?:\s+id=["']([^"']+)["'])?\s*>([\s\S]*?)<\/\1>/gi,
    (_full, tag: string, existingId: string | undefined, inner: string) => {
      const level = tag.toLowerCase() === 'h3' ? 3 : 2;
      const plainText = sanitizePlainText(inner, 140);
      if (!plainText) {
        return `<${tag.toLowerCase()}>${inner}</${tag.toLowerCase()}>`;
      }
      const cleanedExistingId =
        existingId && /^[a-zA-Z][a-zA-Z0-9_-]{0,119}$/.test(existingId) ? existingId : '';
      const baseId = cleanedExistingId || sanitizeSlug(plainText) || `section-${toc.length + 1}`;
      let uniqueId = baseId;
      let counter = 2;
      while (usedIds.has(uniqueId)) {
        uniqueId = `${baseId}-${counter}`;
        counter += 1;
      }
      usedIds.add(uniqueId);
      toc.push({ id: uniqueId, text: plainText, level });
      return `<${tag.toLowerCase()} id="${uniqueId}">${inner}</${tag.toLowerCase()}>`;
    },
  );

  return { htmlWithAnchors, toc };
}

function normalizeImageIdentity(url: string): string {
  return (url || '').trim().split('?')[0];
}

export function mergeApprovedSupportingMedia(
  article: ArticleRecord,
  approvedMedia: MediaRecord[],
): SupportingImageItem[] {
  const excludedBases = new Set<string>();
  if (article.coverImageUrl) excludedBases.add(normalizeImageIdentity(article.coverImageUrl));
  if (article.pinterestImageUrl) {
    excludedBases.add(normalizeImageIdentity(article.pinterestImageUrl));
  }
  for (const m of approvedMedia) {
    if (m.articleId === article.id && m.slot === 'pinterest' && m.imageUrl) {
      excludedBases.add(normalizeImageIdentity(m.imageUrl));
    }
  }

  const seenBases = new Set<string>();
  const merged: SupportingImageItem[] = [];

  for (const item of article.supportingImages || []) {
    const base = normalizeImageIdentity(item.url);
    if (!base || excludedBases.has(base) || seenBases.has(base)) continue;
    seenBases.add(base);
    merged.push(item);
  }

  const extraApproved = approvedMedia
    .filter(
      (m) =>
        m.articleId === article.id &&
        m.approvalStatus === 'approved' &&
        m.slot === 'supporting' &&
        Boolean(m.imageUrl),
    )
    .sort((a, b) => {
      const timeCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
      return timeCmp !== 0 ? timeCmp : a.id.localeCompare(b.id);
    });

  for (const m of extraApproved) {
    const base = normalizeImageIdentity(m.imageUrl);
    if (!base || excludedBases.has(base) || seenBases.has(base)) continue;
    seenBases.add(base);
    merged.push({
      url: m.imageUrl,
      alt: m.altText || article.title,
      ...(m.photographerName ? { creditName: m.photographerName } : {}),
      ...(m.photographerUrl ? { creditUrl: m.photographerUrl } : {}),
      ...(m.unsplashPhotoUrl ? { unsplashUrl: m.unsplashPhotoUrl } : {}),
      ...(m.width > 0 ? { width: m.width } : {}),
      ...(m.height > 0 ? { height: m.height } : {}),
    });
  }

  return merged;
}

export interface ArticleH2SectionWithPlate {
  html: string;
  plate: SupportingImageItem | null;
}

export function splitArticleHtmlByH2Sections(htmlWithAnchors: string): {
  introHtml: string;
  sectionsHtml: string[];
} {
  if (!htmlWithAnchors) return { introHtml: '', sectionsHtml: [] };
  const h2Matches = Array.from(htmlWithAnchors.matchAll(/<h2\b[^>]*>/gi));
  if (h2Matches.length === 0) {
    return { introHtml: htmlWithAnchors, sectionsHtml: [] };
  }

  const firstIdx = h2Matches[0].index ?? 0;
  const introHtml = htmlWithAnchors.slice(0, firstIdx).trim();
  const sectionsHtml: string[] = [];

  for (let i = 0; i < h2Matches.length; i += 1) {
    const start = h2Matches[i].index ?? 0;
    const end = i + 1 < h2Matches.length ? (h2Matches[i + 1].index ?? htmlWithAnchors.length) : htmlWithAnchors.length;
    const chunk = htmlWithAnchors.slice(start, end).trim();
    if (chunk) sectionsHtml.push(chunk);
  }

  return { introHtml, sectionsHtml };
}

export function planInlineSupportingPlates(
  htmlWithAnchors: string,
  supportingImages: SupportingImageItem[],
  excludedUrls: Array<string | undefined> = [],
): {
  introHtml: string;
  sections: ArticleH2SectionWithPlate[];
  remainingImages: SupportingImageItem[];
} {
  const excludedBases = new Set(
    excludedUrls.map((u) => normalizeImageIdentity(u || '')).filter(Boolean),
  );
  const safeImages = (supportingImages || []).filter((img) => {
    const base = normalizeImageIdentity(img.url);
    return Boolean(base) && !excludedBases.has(base);
  });

  const { introHtml, sectionsHtml } = splitArticleHtmlByH2Sections(htmlWithAnchors);
  if (sectionsHtml.length === 0 || safeImages.length === 0) {
    return {
      introHtml,
      sections: sectionsHtml.map((html) => ({ html, plate: null })),
      remainingImages: safeImages,
    };
  }

  const countInBody = Math.min(safeImages.length, sectionsHtml.length);
  const sectionToPlate = new Map<number, SupportingImageItem>();
  let prevIdx = -1;
  for (let j = 0; j < countInBody; j += 1) {
    const remainingSlots = countInBody - j;
    const maxIdx = sectionsHtml.length - remainingSlots;
    const target = Math.floor(((j + 1) * sectionsHtml.length) / (countInBody + 1));
    const idx = Math.max(prevIdx + 1, Math.min(maxIdx, target));
    sectionToPlate.set(idx, safeImages[j]);
    prevIdx = idx;
  }

  return {
    introHtml,
    sections: sectionsHtml.map((html, idx) => ({
      html,
      plate: sectionToPlate.get(idx) || null,
    })),
    remainingImages: safeImages.slice(countInBody),
  };
}

/**
 * Checks whether an affiliate URL is a genuine external URL and NOT an internal placeholder.
 */
export function isPlaceholderOrInvalidAffiliateUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return true;
  const upper = trimmed.toUpperCase();
  if (
    upper.includes('[INSERT') ||
    upper.includes('PLACEHOLDER') ||
    upper.includes('YOUR_AFFILIATE') ||
    upper.includes('TBD')
  ) {
    return true;
  }
  if (!isSafeUrl(trimmed) || !/^https?:\/\//i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname === 'example.com' || parsed.hostname.endsWith('.example.com')) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function isValidRealHttpsAffiliateUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed.toLowerCase().startsWith('https://')) return false;
  if (isPlaceholderOrInvalidAffiliateUrl(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

export function isAffiliateReadyForPublic(record: AffiliateLinkRecord): boolean {
  if (!record || record.approvalStatus !== 'approved') return false;
  if (!isValidRealHttpsAffiliateUrl(record.affiliateUrl)) return false;
  if (!record.productName?.trim() || !record.merchantName?.trim()) return false;
  return true;
}

export function toPublicAffiliateRecommendation(
  record: AffiliateLinkRecord,
  linkedArticleIds?: string[],
): PublicAffiliateRecommendation | null {
  if (!isAffiliateReadyForPublic(record)) return null;
  const cleanLinkedIds = (linkedArticleIds || [])
    .map((id) => id.trim())
    .filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id))
    .slice(0, 100);
  return {
    id: record.id,
    platform: record.platform,
    merchantName: record.merchantName,
    productName: record.productName,
    productCategory: record.productCategory,
    affiliateUrl: record.affiliateUrl,
    description: record.description,
    ctaText: record.ctaText || `Explore ${record.productName}`,
    placement: record.placement,
    disclosureText:
      record.disclosureText ||
      'Editorial affiliate link — Folio & Form may earn a referral commission at no added cost to you.',
    ...(cleanLinkedIds.length > 0 ? { linkedArticleIds: cleanLinkedIds } : {}),
  };
}

export function toPublicAffiliateProjection(
  record: AffiliateLinkRecord,
  linkedArticleIds: string[],
): import('./contentTypes.ts').PublicAffiliateProjectionDoc | null {
  if (!isAffiliateReadyForPublic(record)) return null;
  const merchant = sanitizePlainText(record.merchantName, 140);
  const productName = sanitizePlainText(record.productName, 160);
  const affiliateUrl = record.affiliateUrl.trim().slice(0, 1000);
  if (!merchant || !productName || !isValidRealHttpsAffiliateUrl(affiliateUrl)) return null;

  const ctaText = sanitizePlainText(record.ctaText || `Explore ${productName}`, 80) || `Explore ${productName}`;
  const disclosure =
    sanitizePlainText(
      record.disclosureText ||
        'Editorial affiliate partner link. Folio & Form earns commissions on qualifying referrals.',
      400,
    ) || 'Editorial affiliate partner link. Folio & Form earns commissions on qualifying referrals.';
  const description = sanitizePlainText(record.description || '', 500);
  const cleanLinkedIds = Array.from(
    new Set(
      (linkedArticleIds || [])
        .map((id) => String(id || '').trim())
        .filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id)),
    ),
  ).slice(0, 100);

  return {
    merchant,
    platform: record.platform,
    productName,
    description,
    ctaText,
    affiliateUrl,
    disclosure,
    placement: record.placement,
    linkedArticleIds: cleanLinkedIds,
  };
}

export function isValidConfiguredAdUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  return !isPlaceholderOrInvalidAffiliateUrl(rawUrl);
}

export interface PinterestCopyPack {
  pinTitle: string;
  pinDescription: string;
  pinKeywordsText: string;
  overlayText: string;
  destinationUrl: string;
  imageUrl: string;
  photographerCredit: string;
}

export function buildPinterestCopyPack(
  article: Pick<
    ArticleRecord,
    | 'title'
    | 'slug'
    | 'excerpt'
    | 'pinterestTitle'
    | 'pinterestDescription'
    | 'pinterestKeywords'
    | 'pinterestOverlayText'
    | 'pinterestImageUrl'
    | 'pinterestImageCreditName'
    | 'pinterestImageCreditUrl'
    | 'pinterestImageUnsplashUrl'
  >,
  baseUrl: string,
): PinterestCopyPack {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const destinationUrl = article.slug
    ? `${cleanBase}${toTrailingSlashUrlPath(`/blog/${article.slug}`)}`
    : `${cleanBase}/blog/`;
  const creditName = article.pinterestImageCreditName?.trim();
  const creditUrl = article.pinterestImageCreditUrl
    ? addUnsplashUtmParams(article.pinterestImageCreditUrl)
    : 'https://unsplash.com';
  const photoUrl = article.pinterestImageUnsplashUrl
    ? addUnsplashUtmParams(article.pinterestImageUnsplashUrl)
    : 'https://unsplash.com';

  return {
    pinTitle: article.pinterestTitle?.trim() || article.title,
    pinDescription: article.pinterestDescription?.trim() || article.excerpt,
    pinKeywordsText: (article.pinterestKeywords || []).join(', '),
    overlayText: article.pinterestOverlayText?.trim() || '',
    destinationUrl,
    imageUrl: article.pinterestImageUrl || '',
    photographerCredit: creditName
      ? `Photo by ${creditName} (${creditUrl}) on Unsplash (${photoUrl})`
      : '',
  };
}

export function buildSlugRedirectPaths(
  previousSlug: string,
  nextSlug: string,
): { fromPath: string; toPath: string } | null {
  const cleanOld = sanitizeSlug(previousSlug);
  const cleanNew = sanitizeSlug(nextSlug);
  if (!cleanOld || !cleanNew || cleanOld === cleanNew) return null;
  return {
    fromPath: `/blog/${cleanOld}`,
    toPath: `/blog/${cleanNew}`,
  };
}
