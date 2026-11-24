import type {
  AffiliateLinkRecord,
  ArticleRecord,
  PublicAffiliateRecommendation,
} from './contentTypes.ts';
import { addUnsplashUtmParams } from './unsplash.ts';
import { isSafeUrl, sanitizePlainText, sanitizeSlug } from './sanitize.ts';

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

export function isAffiliateReadyForPublic(record: AffiliateLinkRecord): boolean {
  if (!record || record.approvalStatus !== 'approved') return false;
  if (isPlaceholderOrInvalidAffiliateUrl(record.affiliateUrl)) return false;
  if (!record.productName?.trim() || !record.merchantName?.trim()) return false;
  return true;
}

export function toPublicAffiliateRecommendation(
  record: AffiliateLinkRecord,
): PublicAffiliateRecommendation | null {
  if (!isAffiliateReadyForPublic(record)) return null;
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
  const destinationUrl = article.slug ? `${cleanBase}/blog/${article.slug}` : `${cleanBase}/blog`;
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
