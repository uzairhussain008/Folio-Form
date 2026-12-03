import dns from 'node:dns/promises';
import {
  FieldValue,
  type Firestore as AdminFirestore,
} from 'firebase-admin/firestore';
import type {
  AffiliateLinkRecord,
  ArticleRecord,
  AutoApproveApprovedPhotoSummary,
  AutoApproveArticleReport,
  AutoApproveSkippedPhotoSummary,
  CategoryRecord,
  FlaggedUrlIssue,
  ManuallyVerifiedUrlRecord,
  MediaRecord,
  MediaSlot,
  UnsplashCandidate,
  UnsplashSearchResultPayload,
} from './contentTypes.ts';
import {
  isPlaceholderOrInvalidAffiliateUrl,
  isValidRealHttpsAffiliateUrl,
  toPublicAffiliateProjection,
} from './editorial.ts';
import {
  buildBaseUnsplashUrlKey,
  selectBestPendingMediaForArticle,
} from './autoApproveMedia.ts';
import {
  isPrivateOrReservedIpLiteral,
  isSafePublicHttpsUrl,
  validateAndNormalizeBulkImportPayload,
  validateArticlePublishEligibility,
  type BulkImportExecutionReport,
  type ImportedAffiliateDraft,
  type UrlCheckOutcome,
} from './bulkImport.ts';
import {
  mapArticleDoc,
  mapCategoryDoc,
} from './firestorePublic.ts';
import { sanitizePlainText, sanitizeSlug } from './sanitize.ts';
import {
  addUnsplashUtmParams,
  buildUnsplashImageUrl,
  computeAspectRatioLabel,
} from './unsplash.ts';

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 128);
  return cleaned || fallback;
}

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

export interface UnsplashApiPhoto {
  id: string;
  width: number;
  height: number;
  alt_description?: string | null;
  description?: string | null;
  urls?: {
    raw?: string;
    regular?: string;
    small?: string;
  };
  links?: {
    html?: string;
    download_location?: string;
  };
  user?: {
    name?: string;
    links?: {
      html?: string;
    };
  };
}

export interface CachedUnsplashOrientationEntry {
  expiresAt: number;
  candidates: UnsplashCandidate[];
  rateLimitRemaining: string | null;
}

export const UNSPLASH_CACHE_TTL_MS = 20 * 60 * 1000;
export const unsplashOrientationCache = new Map<string, CachedUnsplashOrientationEntry>();
export const unsplashCombinedSearchCache = new Map<
  string,
  { expiresAt: number; payload: UnsplashSearchResultPayload }
>();

export function mapUnsplashPhotoToCandidate(photo: UnsplashApiPhoto): UnsplashCandidate | null {
  const imageUrl = photo.urls?.raw || photo.urls?.regular || '';
  const previewUrl = photo.urls?.small || photo.urls?.regular || imageUrl;
  const downloadLocation = photo.links?.download_location || '';
  if (!photo.id || !imageUrl || !downloadLocation) return null;

  const width = Number(photo.width) || 1200;
  const height = Number(photo.height) || 800;
  const rawAlt = (photo.alt_description || photo.description || '').replace(/\s+/g, ' ').trim();

  return {
    unsplashPhotoId: String(photo.id).slice(0, 80),
    imageUrl: imageUrl.slice(0, 1000),
    previewUrl: previewUrl.slice(0, 1000),
    downloadLocation: downloadLocation.slice(0, 1000),
    photographerName: (photo.user?.name || 'Unsplash Contributor').slice(0, 140),
    photographerUrl: addUnsplashUtmParams(photo.user?.links?.html || 'https://unsplash.com').slice(0, 1000),
    unsplashPhotoUrl: addUnsplashUtmParams(photo.links?.html || 'https://unsplash.com').slice(0, 1000),
    altText: rawAlt.slice(0, 240),
    width,
    height,
    aspectRatio: computeAspectRatioLabel(width, height),
  };
}

export async function fetchUnsplashOrientationPhotosCached(
  queryStr: string,
  orientation: 'landscape' | 'portrait',
  perPage: number,
  accessKey: string,
): Promise<{
  candidates: UnsplashCandidate[];
  rateLimitRemaining: string | null;
  cached: boolean;
}> {
  const cleanQ = queryStr.trim().replace(/\s+/g, ' ');
  const cacheKey = `${orientation}:${perPage}:${cleanQ.toLowerCase()}`;
  const cached = unsplashOrientationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      candidates: cached.candidates,
      rateLimitRemaining: cached.rateLimitRemaining,
      cached: true,
    };
  }

  const endpoint = new URL('https://api.unsplash.com/search/photos');
  endpoint.searchParams.set('query', cleanQ);
  endpoint.searchParams.set('orientation', orientation);
  endpoint.searchParams.set('per_page', String(perPage));
  endpoint.searchParams.set('content_filter', 'high');

  const resp = await fetch(endpoint.toString(), {
    headers: {
      Authorization: `Client-ID ${accessKey}`,
      'Accept-Version': 'v1',
    },
    signal: AbortSignal.timeout(10000),
  });

  const rateLimitRemaining = resp.headers.get('x-ratelimit-remaining');

  if (resp.status === 429 || (resp.status === 403 && rateLimitRemaining === '0')) {
    const err = new Error(
      'Unsplash API demo rate limit reached (50 requests/hour). Please wait before running new searches.',
    ) as Error & { statusCode?: number; rateLimitRemaining?: string | null };
    err.statusCode = 429;
    err.rateLimitRemaining = rateLimitRemaining;
    throw err;
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err = new Error(
      `Unsplash API error (${resp.status}): ${errText.slice(0, 180) || resp.statusText}`,
    ) as Error & { statusCode?: number };
    err.statusCode = resp.status >= 400 && resp.status < 500 ? resp.status : 502;
    throw err;
  }

  const json = (await resp.json()) as { results?: UnsplashApiPhoto[] };
  const candidates = (json.results || [])
    .map(mapUnsplashPhotoToCandidate)
    .filter((c): c is UnsplashCandidate => Boolean(c));

  if (unsplashOrientationCache.size >= 200) {
    const oldest = unsplashOrientationCache.keys().next().value;
    if (oldest) unsplashOrientationCache.delete(oldest);
  }
  unsplashOrientationCache.set(cacheKey, {
    expiresAt: Date.now() + UNSPLASH_CACHE_TTL_MS,
    candidates,
    rateLimitRemaining,
  });

  return { candidates, rateLimitRemaining, cached: false };
}

async function assertPublicDnsResolution(hostname: string): Promise<void> {
  const cleanHost = hostname.toLowerCase().replace(/\.$/, '');
  if (isPrivateOrReservedIpLiteral(cleanHost)) {
    throw new Error(`Private or reserved IP host "${cleanHost}" is blocked.`);
  }
  const records = await dns.lookup(cleanHost, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error(`DNS lookup returned no addresses for "${cleanHost}".`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIpLiteral(rec.address)) {
      throw new Error(`Resolved private/reserved IP (${rec.address}) for "${cleanHost}" is blocked.`);
    }
  }
}

/**
 * Checks a single external URL on the server:
 * - HTTPS only
 * - Public host + public DNS resolution only (anti-SSRF)
 * - Timeout 8s per hop, max 5 redirects
 * - Final HTTP status must equal 200
 */
export async function checkExternalHttpsUrl(rawUrl: string): Promise<UrlCheckOutcome> {
  const checkedAt = new Date().toISOString();
  const initialCheck = isSafePublicHttpsUrl(rawUrl);
  if (!initialCheck.ok) {
    return {
      url: rawUrl,
      ok: false,
      status: null,
      error: initialCheck.reason,
      checkedAt,
    };
  }

  let currentUrl = initialCheck.url;
  const maxRedirects = 5;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    try {
      await assertPublicDnsResolution(currentUrl.hostname);

      const resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; FolioAndFormBot/1.0)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      await resp.body?.cancel().catch(() => {});

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) {
          return {
            url: rawUrl,
            ok: false,
            status: resp.status,
            finalUrl: currentUrl.toString(),
            error: `HTTP ${resp.status} redirect without Location header`,
            checkedAt,
          };
        }
        if (hop === maxRedirects) {
          return {
            url: rawUrl,
            ok: false,
            status: resp.status,
            finalUrl: currentUrl.toString(),
            error: 'Too many redirects (>5)',
            checkedAt,
          };
        }
        const resolvedNext = new URL(location, currentUrl).toString();
        const nextCheck = isSafePublicHttpsUrl(resolvedNext);
        if (!nextCheck.ok) {
          return {
            url: rawUrl,
            ok: false,
            status: resp.status,
            finalUrl: resolvedNext,
            error: `Unsafe redirect target: ${nextCheck.reason}`,
            checkedAt,
          };
        }
        currentUrl = nextCheck.url;
        continue;
      }

      return {
        url: rawUrl,
        ok: resp.status === 200,
        status: resp.status,
        finalUrl: currentUrl.toString(),
        ...(resp.status !== 200 ? { error: `HTTP ${resp.status} ${resp.statusText || ''}`.trim() } : {}),
        checkedAt,
      };
    } catch (err) {
      return {
        url: rawUrl,
        ok: false,
        status: null,
        finalUrl: currentUrl.toString(),
        error: err instanceof Error ? err.message : 'Request failed',
        checkedAt,
      };
    }
  }

  return {
    url: rawUrl,
    ok: false,
    status: null,
    error: 'Unexpected redirect termination',
    checkedAt,
  };
}

export async function checkUrlsWithConcurrency(
  urls: string[],
  concurrency = 5,
): Promise<Map<string, UrlCheckOutcome>> {
  const unique = Array.from(new Set(urls.filter(Boolean)));
  const results = new Map<string, UrlCheckOutcome>();
  let cursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, unique.length)) }, async () => {
    while (cursor < unique.length) {
      const idx = cursor;
      cursor += 1;
      const targetUrl = unique[idx];
      const outcome = await checkExternalHttpsUrl(targetUrl);
      results.set(targetUrl, outcome);
    }
  });

  await Promise.all(workers);
  return results;
}

async function upsertPendingAffiliateFromDraft(
  db: AdminFirestore,
  draft: ImportedAffiliateDraft,
  existingAffiliates: Array<{ id: string; data: Record<string, unknown> }>,
): Promise<string> {
  const match = existingAffiliates.find((a) => {
    const plat = String(a.data.platform || '').trim().toLowerCase();
    const merch = String(a.data.merchantName || '').trim().toLowerCase();
    const prod = String(a.data.productName || '').trim().toLowerCase();
    return (
      plat === draft.platform.toLowerCase() &&
      merch === draft.merchantName.toLowerCase() &&
      prod === draft.productName.toLowerCase()
    );
  });

  if (match) {
    return match.id;
  }

  const docId = sanitizeId(
    `aff-${sanitizeSlug(draft.platform)}-${sanitizeSlug(draft.productName)}-${Date.now().toString(36)}`,
  );
  const recordData: Record<string, unknown> = {
    platform: draft.platform,
    merchantName: draft.merchantName,
    productName: draft.productName,
    productCategory: draft.productCategory,
    standardUrl: draft.standardUrl,
    affiliateUrl: draft.affiliateUrl, // empty or non-approved URL stays hidden publicly
    description: draft.description,
    ctaText: draft.ctaText,
    placement: draft.placement,
    disclosureText: draft.disclosureText,
    approvalStatus: draft.approvalStatus, // 'pending'
    lastVerifiedDate: draft.lastVerifiedDate,
    notes: draft.notes,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await db.collection('affiliateLinks').doc(docId).set(recordData);
  existingAffiliates.push({ id: docId, data: recordData });
  return docId;
}

async function savePendingMediaCandidateServer(
  db: AdminFirestore,
  input: {
    articleId: string;
    slot: MediaSlot;
    candidate: UnsplashCandidate;
    actorUid: string;
  },
): Promise<void> {
  const cleanPhotoId = input.candidate.unsplashPhotoId.slice(0, 80).replace(/[^a-zA-Z0-9_-]/g, '-');
  const mediaId = `med-${sanitizeId(input.articleId)}-${input.slot}-${cleanPhotoId}`.slice(0, 128);

  await db.collection('media').doc(mediaId).set(
    {
      articleId: sanitizeId(input.articleId),
      slot: input.slot,
      unsplashPhotoId: cleanPhotoId,
      imageUrl: input.candidate.imageUrl.slice(0, 1000),
      downloadLocation: input.candidate.downloadLocation.slice(0, 1000),
      photographerName: sanitizePlainText(input.candidate.photographerName, 140) || 'Unsplash Photographer',
      photographerUrl: addUnsplashUtmParams(input.candidate.photographerUrl).slice(0, 1000),
      unsplashPhotoUrl: addUnsplashUtmParams(input.candidate.unsplashPhotoUrl).slice(0, 1000),
      altText: sanitizePlainText(input.candidate.altText, 240),
      width: Math.max(1, Math.min(20000, Math.round(Number(input.candidate.width) || 1200))),
      height: Math.max(1, Math.min(20000, Math.round(Number(input.candidate.height) || 800))),
      aspectRatio: sanitizePlainText(input.candidate.aspectRatio, 20) || (input.slot === 'pinterest' ? '2:3' : '16:9'),
      approvalStatus: 'pending',
      downloadTriggered: false,
      createdBy: sanitizeId(input.actorUid, 'admin-import'),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: false },
  );
}

/**
 * Runs the complete reusable Bulk Import pipeline on the server via Admin SDK:
 * 1. Validates JSON strictly & rejects unknown fields
 * 2. Maps fields & skips duplicate slugs
 * 3. Creates pending affiliate records & articles in 'in_review' + resources in 'draft'
 * 4. Checks every external HTTPS URL (non-blocking) and stores flaggedBrokenUrls on the article
 * 5. Auto-picks Unsplash candidates as PENDING media docs without triggering downloads
 */
export async function executeServerBulkImport(
  db: AdminFirestore,
  rawPayload: unknown,
  actorUid: string,
  unsplashAccessKey: string,
): Promise<BulkImportExecutionReport> {
  const [catsSnap, articlesSnap, resourcesSnap, affiliatesSnap] = await Promise.all([
    db.collection('categories').orderBy('sortOrder', 'asc').limit(200).get(),
    db.collection('articles').get(),
    db.collection('resources').get(),
    db.collection('affiliateLinks').get(),
  ]);

  const categories: CategoryRecord[] = catsSnap.docs.map((d) => mapCategoryDoc(d.id, d.data()));
  const parsed = validateAndNormalizeBulkImportPayload(rawPayload, categories);

  const report: BulkImportExecutionReport = {
    createdArticles: [],
    createdResources: [],
    skippedDuplicates: [],
    errors: [...parsed.errors],
    unmappedFields: parsed.topLevelUnmappedFields.map((u) => ({
      scope: 'payload',
      field: u.field,
      reason: u.reason,
    })),
    urlChecks: {
      totalChecked: 0,
      passedCount: 0,
      failedUrls: [],
      allResults: [],
    },
    imageAutoPick: {
      requestsUsed: 0,
      cacheHits: 0,
      rateLimitRemaining: null,
      rateLimitReached: false,
      articles: [],
    },
  };

  for (const art of parsed.articles) {
    for (const u of art.unmappedFields) {
      report.unmappedFields.push({
        scope: `article:${art.slug}`,
        field: u.field,
        reason: u.reason,
      });
    }
  }
  for (const res of parsed.resources) {
    for (const u of res.unmappedFields) {
      report.unmappedFields.push({
        scope: `resource:${res.slug}`,
        field: u.field,
        reason: u.reason,
      });
    }
  }

  const existingArticleSlugs = new Set(
    articlesSnap.docs.map((d) => String(d.data().slug || '').trim()).filter(Boolean),
  );
  const existingResourceSlugs = new Set(
    resourcesSnap.docs.map((d) => String(d.data().slug || '').trim()).filter(Boolean),
  );
  const existingAffiliates = affiliatesSnap.docs.map((d) => ({
    id: d.id,
    data: (d.data() || {}) as Record<string, unknown>,
  }));

  const articlesToImport = parsed.articles.filter((art) => {
    if (existingArticleSlugs.has(art.slug)) {
      report.skippedDuplicates.push({
        itemType: 'article',
        slug: art.slug,
        title: art.title,
        reason: 'An article with this slug already exists in Firestore or earlier in this batch.',
      });
      return false;
    }
    existingArticleSlugs.add(art.slug);
    return true;
  });

  const resourcesToImport = parsed.resources.filter((res) => {
    if (existingResourceSlugs.has(res.slug)) {
      report.skippedDuplicates.push({
        itemType: 'resource',
        slug: res.slug,
        title: res.title,
        reason: 'A resource with this slug already exists in Firestore or earlier in this batch.',
      });
      return false;
    }
    existingResourceSlugs.add(res.slug);
    return true;
  });

  // Step 1: Server-side URL verification (non-blocking) across all non-duplicate items
  const allUrlsToVerify = Array.from(
    new Set([
      ...articlesToImport.flatMap((a) => a.urlsToCheck),
      ...resourcesToImport.flatMap((r) => r.urlsToCheck),
    ]),
  );
  const urlOutcomeMap = await checkUrlsWithConcurrency(allUrlsToVerify, 5);

  for (const art of articlesToImport) {
    for (const url of art.urlsToCheck) {
      const outcome = urlOutcomeMap.get(url);
      if (!outcome) continue;
      report.urlChecks.totalChecked += 1;
      report.urlChecks.allResults.push({
        itemType: 'article',
        slug: art.slug,
        url,
        status: outcome.status,
        ok: outcome.ok,
        ...(outcome.error ? { error: outcome.error } : {}),
      });
      if (outcome.ok) {
        report.urlChecks.passedCount += 1;
      } else {
        report.urlChecks.failedUrls.push({
          itemType: 'article',
          slug: art.slug,
          url,
          status: outcome.status,
          ...(outcome.error ? { error: outcome.error } : {}),
        });
      }
    }
  }

  for (const res of resourcesToImport) {
    for (const url of res.urlsToCheck) {
      const outcome = urlOutcomeMap.get(url);
      if (!outcome) continue;
      report.urlChecks.totalChecked += 1;
      report.urlChecks.allResults.push({
        itemType: 'resource',
        slug: res.slug,
        url,
        status: outcome.status,
        ok: outcome.ok,
        ...(outcome.error ? { error: outcome.error } : {}),
      });
      if (outcome.ok) {
        report.urlChecks.passedCount += 1;
      } else {
        report.urlChecks.failedUrls.push({
          itemType: 'resource',
          slug: res.slug,
          url,
          status: outcome.status,
          ...(outcome.error ? { error: outcome.error } : {}),
        });
      }
    }
  }

  const createdArticlesWithTerms: Array<{
    id: string;
    slug: string;
    unsplashSearchTerms?: NormalizedImportedArticleTerms;
  }> = [];

  type NormalizedImportedArticleTerms = NonNullable<
    (typeof articlesToImport)[number]['unsplashSearchTerms']
  >;

  // Persist articles + linked pending affiliates
  for (const art of articlesToImport) {
    try {
      const affiliateIds: string[] = [];
      for (const affDraft of art.affiliateDrafts.slice(0, 4)) {
        const affId = await upsertPendingAffiliateFromDraft(db, affDraft, existingAffiliates);
        if (!affiliateIds.includes(affId)) {
          affiliateIds.push(affId);
        }
      }

      const flaggedBrokenUrls: FlaggedUrlIssue[] = [];
      for (const url of art.urlsToCheck) {
        const outcome = urlOutcomeMap.get(url);
        if (outcome && !outcome.ok) {
          flaggedBrokenUrls.push({
            url,
            status: outcome.status,
            ...(outcome.error ? { error: outcome.error } : {}),
            checkedAt: outcome.checkedAt,
          });
        }
      }

      const articleDocId = sanitizeId(`art-${Date.now().toString(36)}-${art.slug}`);
      const nowIso = new Date().toISOString();

      await db
        .collection('articles')
        .doc(articleDocId)
        .set({
          title: art.title,
          slug: art.slug,
          subtitle: art.subtitle,
          excerpt: art.excerpt,
          introduction: art.introduction,
          bodyHtml: art.bodyHtml,
          coverImageUrl: '',
          coverImageAlt: '',
          coverImageCreditName: '',
          coverImageCreditUrl: '',
          coverImageUnsplashUrl: '',
          coverImageWidth: 0,
          coverImageHeight: 0,
          supportingImages: [],
          pinterestImageUrl: '',
          pinterestImageAlt: '',
          pinterestImageCreditName: '',
          pinterestImageCreditUrl: '',
          pinterestImageUnsplashUrl: '',
          pinterestTitle: art.pinterestTitle,
          pinterestDescription: art.pinterestDescription,
          pinterestKeywords: art.pinterestKeywords,
          pinterestOverlayText: art.pinterestOverlayText,
          categorySlug: art.categorySlug,
          subcategorySlug: art.subcategorySlug,
          tags: art.tags,
          focusKeyword: art.focusKeyword,
          secondaryKeywords: art.secondaryKeywords,
          relatedTopics: art.relatedTopics,
          authorId: sanitizeId(actorUid, 'bulk-import-admin'),
          authorName: art.authorName,
          authorProfile: art.authorProfile,
          status: 'in_review',
          isFeatured: art.isFeatured,
          isEditorPick: art.isEditorPick,
          readingTimeMinutes: art.readingTimeMinutes,
          seoTitle: art.seoTitle,
          seoDescription: art.seoDescription,
          canonicalUrl: art.canonicalUrl,
          ogTitle: art.ogTitle,
          ogDescription: art.ogDescription,
          ogImage: art.ogImage,
          quickAnswer: art.quickAnswer,
          keyTakeaways: art.keyTakeaways,
          faqItems: art.faqItems,
          sourceReferences: art.sourceReferences,
          relatedArticleSlugs: art.relatedArticleSlugs,
          relatedResourceSlugs: art.relatedResourceSlugs,
          affiliateIds,
          schemaType: art.schemaType,
          searchIntent: art.searchIntent,
          researchSummary: art.researchSummary,
          outlinePlan: art.outlinePlan,
          editorialReviewNotes: art.editorialReviewNotes,
          aiAssistedDraft: art.aiAssistedDraft,
          showAdPlacements: art.showAdPlacements,
          flaggedBrokenUrls: flaggedBrokenUrls.slice(0, 50),
          lastUrlCheckAt: nowIso,
          ...(art.unsplashSearchTerms ? { unsplashSearchTerms: art.unsplashSearchTerms } : {}),
          publishedAt: null,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

      report.createdArticles.push({
        id: articleDocId,
        slug: art.slug,
        title: art.title,
        status: 'in_review',
        affiliateIds,
      });

      createdArticlesWithTerms.push({
        id: articleDocId,
        slug: art.slug,
        unsplashSearchTerms: art.unsplashSearchTerms,
      });
    } catch (err) {
      report.errors.push({
        itemType: 'article',
        index: art.index,
        slug: art.slug,
        message: err instanceof Error ? err.message : 'Failed to create article in Firestore.',
      });
    }
  }

  // Persist optional resources (always as 'draft')
  for (const res of resourcesToImport) {
    try {
      let affiliateId = res.existingAffiliateId || '';
      if (res.affiliateDraft) {
        affiliateId = await upsertPendingAffiliateFromDraft(
          db,
          res.affiliateDraft,
          existingAffiliates,
        );
      }

      const resDocId = sanitizeId(`res-${Date.now().toString(36)}-${res.slug}`);
      await db
        .collection('resources')
        .doc(resDocId)
        .set({
          title: res.title,
          slug: res.slug,
          summary: res.summary,
          descriptionHtml: res.descriptionHtml,
          categorySlug: res.categorySlug,
          subcategorySlug: res.subcategorySlug,
          resourceType: res.resourceType,
          pricingTier: res.pricingTier,
          licenseSummary: res.licenseSummary,
          externalUrl: res.externalUrl,
          affiliateId,
          tags: res.tags,
          relatedArticleSlugs: res.relatedArticleSlugs,
          coverImageUrl: '',
          coverImageAlt: '',
          coverImageCreditName: '',
          coverImageCreditUrl: '',
          coverImageUnsplashUrl: '',
          seoTitle: res.seoTitle,
          seoDescription: res.seoDescription,
          status: 'draft',
          isFeatured: res.isFeatured,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

      report.createdResources.push({
        id: resDocId,
        slug: res.slug,
        title: res.title,
        status: 'draft',
        affiliateId,
      });
    } catch (err) {
      report.errors.push({
        itemType: 'resource',
        index: res.index,
        slug: res.slug,
        message: err instanceof Error ? err.message : 'Failed to create resource in Firestore.',
      });
    }
  }

  // Step 2: Auto-pick Unsplash pending candidates (respect 50 req/hr quota & cache; never auto-approve)
  const cleanKey = unsplashAccessKey.trim();
  for (const createdArt of createdArticlesWithTerms) {
    const terms = createdArt.unsplashSearchTerms;
    if (!terms) continue;

    const artPickSummary = {
      articleId: createdArt.id,
      slug: createdArt.slug,
      heroPending: 0,
      supportingPending: 0,
      pinterestPending: 0,
      error: undefined as string | undefined,
    };

    if (!cleanKey) {
      artPickSummary.error = 'UNSPLASH_ACCESS_KEY is missing on server; auto-pick skipped.';
      report.imageAutoPick.articles.push(artPickSummary);
      continue;
    }

    if (report.imageAutoPick.rateLimitReached) {
      artPickSummary.error = 'Stopped early because Unsplash 50 req/hr rate limit was reached.';
      report.imageAutoPick.articles.push(artPickSummary);
      continue;
    }

    const usedPhotoIds = new Set<string>();

    try {
      // 1. Hero (landscape, 1-2 pending candidates)
      for (const term of terms.hero.slice(0, 2)) {
        if (artPickSummary.heroPending >= 2 || report.imageAutoPick.rateLimitReached) break;
        const res = await fetchUnsplashOrientationPhotosCached(term, 'landscape', 4, cleanKey);
        if (res.cached) report.imageAutoPick.cacheHits += 1;
        else report.imageAutoPick.requestsUsed += 1;
        report.imageAutoPick.rateLimitRemaining = res.rateLimitRemaining;

        for (const cand of res.candidates) {
          if (usedPhotoIds.has(cand.unsplashPhotoId)) continue;
          await savePendingMediaCandidateServer(db, {
            articleId: createdArt.id,
            slot: 'hero',
            candidate: cand,
            actorUid,
          });
          usedPhotoIds.add(cand.unsplashPhotoId);
          artPickSummary.heroPending += 1;
          if (artPickSummary.heroPending >= 2) break;
        }
        if (res.rateLimitRemaining === '0') {
          report.imageAutoPick.rateLimitReached = true;
        }
        if (artPickSummary.heroPending >= 1) break; // Save quota once hero candidates are fetched
      }

      // 2. Supporting (landscape, 3-6 pending candidates across supporting search terms)
      for (const term of terms.supporting.slice(0, 5)) {
        if (artPickSummary.supportingPending >= 6 || report.imageAutoPick.rateLimitReached) break;
        const res = await fetchUnsplashOrientationPhotosCached(term, 'landscape', 4, cleanKey);
        if (res.cached) report.imageAutoPick.cacheHits += 1;
        else report.imageAutoPick.requestsUsed += 1;
        report.imageAutoPick.rateLimitRemaining = res.rateLimitRemaining;

        let addedFromTerm = 0;
        for (const cand of res.candidates) {
          if (usedPhotoIds.has(cand.unsplashPhotoId)) continue;
          await savePendingMediaCandidateServer(db, {
            articleId: createdArt.id,
            slot: 'supporting',
            candidate: cand,
            actorUid,
          });
          usedPhotoIds.add(cand.unsplashPhotoId);
          artPickSummary.supportingPending += 1;
          addedFromTerm += 1;
          if (artPickSummary.supportingPending >= 6 || addedFromTerm >= 2) break;
        }
        if (res.rateLimitRemaining === '0') {
          report.imageAutoPick.rateLimitReached = true;
        }
      }

      // 3. Pinterest (portrait 2:3, 1-2 pending candidates)
      for (const term of terms.pinterest.slice(0, 2)) {
        if (artPickSummary.pinterestPending >= 2 || report.imageAutoPick.rateLimitReached) break;
        const res = await fetchUnsplashOrientationPhotosCached(term, 'portrait', 4, cleanKey);
        if (res.cached) report.imageAutoPick.cacheHits += 1;
        else report.imageAutoPick.requestsUsed += 1;
        report.imageAutoPick.rateLimitRemaining = res.rateLimitRemaining;

        for (const cand of res.candidates) {
          if (usedPhotoIds.has(cand.unsplashPhotoId)) continue;
          await savePendingMediaCandidateServer(db, {
            articleId: createdArt.id,
            slot: 'pinterest',
            candidate: cand,
            actorUid,
          });
          usedPhotoIds.add(cand.unsplashPhotoId);
          artPickSummary.pinterestPending += 1;
          if (artPickSummary.pinterestPending >= 2) break;
        }
        if (res.rateLimitRemaining === '0') {
          report.imageAutoPick.rateLimitReached = true;
        }
        if (artPickSummary.pinterestPending >= 1) break;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unsplash auto-pick failed.';
      const statusCode =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : undefined;
      if (statusCode === 429) {
        report.imageAutoPick.rateLimitReached = true;
        report.imageAutoPick.rateLimitRemaining = '0';
      }
      artPickSummary.error = msg;
    }

    report.imageAutoPick.articles.push(artPickSummary);
  }

  return report;
}

/**
 * Sets the real HTTPS affiliateUrl and marks an affiliate link approved by (merchantName, productName).
 */
export async function approveAffiliateByMerchantAndProductServer(
  db: AdminFirestore,
  input: {
    merchantName: string;
    productName: string;
    affiliateUrl: string;
    lastVerifiedDate?: string;
  },
): Promise<{ id: string; merchantName: string; productName: string; affiliateUrl: string }> {
  const merchant = sanitizePlainText(input.merchantName, 140);
  const product = sanitizePlainText(input.productName, 160);
  const url = (input.affiliateUrl || '').trim();

  if (!merchant || !product) {
    throw new Error('merchantName and productName are required.');
  }
  const urlCheck = isSafePublicHttpsUrl(url);
  if (!urlCheck.ok || !isValidRealHttpsAffiliateUrl(url)) {
    throw new Error(
      `Invalid affiliateUrl: ${urlCheck.ok ? 'Placeholder or reserved domain is not allowed.' : urlCheck.reason}`,
    );
  }

  const snap = await db.collection('affiliateLinks').get();
  const targetDoc = snap.docs.find((d) => {
    const data = d.data();
    return (
      String(data.merchantName || '').trim().toLowerCase() === merchant.toLowerCase() &&
      String(data.productName || '').trim().toLowerCase() === product.toLowerCase()
    );
  });

  if (!targetDoc) {
    throw new Error(`No affiliate record found matching "${merchant}" — "${product}".`);
  }

  const verifiedDate =
    sanitizePlainText(input.lastVerifiedDate || '', 40) || new Date().toISOString().slice(0, 10);
  const cleanUrl = url.slice(0, 1000);

  await targetDoc.ref.update({
    affiliateUrl: cleanUrl,
    approvalStatus: 'approved',
    lastVerifiedDate: verifiedDate,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const existingData = targetDoc.data() || {};
  const linkedSnap = await db
    .collection('articles')
    .where('affiliateIds', 'array-contains', targetDoc.id)
    .get();
  const linkedArticleIds = linkedSnap.docs.map((d) => d.id);

  const projection = toPublicAffiliateProjection(
    {
      id: targetDoc.id,
      platform: String(existingData.platform || 'Adobe') as AffiliateLinkRecord['platform'],
      merchantName: String(existingData.merchantName || merchant),
      productName: String(existingData.productName || product),
      productCategory: String(existingData.productCategory || ''),
      standardUrl: String(existingData.standardUrl || ''),
      affiliateUrl: cleanUrl,
      description: String(existingData.description || ''),
      ctaText: String(existingData.ctaText || ''),
      placement: String(existingData.placement || 'in-article') as AffiliateLinkRecord['placement'],
      disclosureText: String(existingData.disclosureText || ''),
      approvalStatus: 'approved',
      lastVerifiedDate: verifiedDate,
    },
    linkedArticleIds,
  );

  if (projection) {
    await db.collection('publicAffiliates').doc(targetDoc.id).set(projection);
  }

  return {
    id: targetDoc.id,
    merchantName: String(existingData.merchantName || merchant),
    productName: String(existingData.productName || product),
    affiliateUrl: cleanUrl,
  };
}

/**
 * Re-checks all external URLs on an article (honoring manuallyVerifiedUrls) and updates flaggedBrokenUrls.
 */
export async function recheckArticleUrlsServer(
  db: AdminFirestore,
  articleId: string,
): Promise<{
  flaggedBrokenUrls: FlaggedUrlIssue[];
  checkedCount: number;
  skippedManualUrls: string[];
}> {
  const artRef = db.collection('articles').doc(articleId);
  const artSnap = await artRef.get();
  if (!artSnap.exists) {
    throw new Error('Article not found.');
  }
  const art = mapArticleDoc(artSnap.id, artSnap.data() || {});
  const affIds = art.affiliateIds || [];
  const manualSet = new Set(
    (art.manuallyVerifiedUrls || []).map((entry) => entry.url.trim()).filter(Boolean),
  );

  const urls = new Set<string>();
  const hrefRegex = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let m: RegExpExecArray | null = hrefRegex.exec(art.bodyHtml);
  while (m !== null) {
    const raw = (m[1] || m[2] || m[3] || '').trim();
    if (raw && !raw.startsWith('/') && !raw.startsWith('#')) {
      urls.add(raw);
    }
    m = hrefRegex.exec(art.bodyHtml);
  }
  (art.sourceReferences || []).forEach((r) => {
    if (r.url) urls.add(r.url.trim());
  });

  if (affIds.length > 0) {
    const affSnaps = await Promise.all(
      affIds.map((id) => db.collection('affiliateLinks').doc(id).get()),
    );
    affSnaps.forEach((s) => {
      if (s.exists) {
        const std = String(s.data()?.standardUrl || '').trim();
        if (std) urls.add(std);
      }
    });
  }

  const urlsToAutoCheck: string[] = [];
  const skippedManualUrls: string[] = [];
  for (const u of urls) {
    if (manualSet.has(u)) {
      skippedManualUrls.push(u);
    } else {
      urlsToAutoCheck.push(u);
    }
  }

  const outcomeMap = await checkUrlsWithConcurrency(urlsToAutoCheck, 5);
  const flaggedBrokenUrls: FlaggedUrlIssue[] = [];
  for (const [url, outcome] of outcomeMap.entries()) {
    if (!outcome.ok) {
      flaggedBrokenUrls.push({
        url,
        status: outcome.status,
        ...(outcome.error ? { error: outcome.error } : {}),
        checkedAt: outcome.checkedAt,
      });
    }
  }

  await artRef.update({
    flaggedBrokenUrls: flaggedBrokenUrls.slice(0, 50),
    lastUrlCheckAt: new Date().toISOString(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {
    flaggedBrokenUrls,
    checkedCount: outcomeMap.size,
    skippedManualUrls,
  };
}

/**
 * Clears the non-200 flag for one specific URL on an article and records a manual verification note & date.
 */
export async function markUrlManuallyVerifiedServer(
  db: AdminFirestore,
  input: {
    articleId: string;
    url: string;
    note: string;
    verifiedDate?: string;
    actorEmail?: string;
  },
): Promise<{
  flaggedBrokenUrls: FlaggedUrlIssue[];
  manuallyVerifiedUrls: ManuallyVerifiedUrlRecord[];
}> {
  const cleanArticleId = sanitizeId(input.articleId);
  const cleanUrl = (input.url || '').trim();
  const urlCheck = isSafePublicHttpsUrl(cleanUrl);
  if (!urlCheck.ok) {
    throw new Error(`Invalid URL: ${urlCheck.reason}`);
  }

  const cleanNote = sanitizePlainText(input.note || '', 400);
  if (cleanNote.length < 2) {
    throw new Error('Please enter a short verification note (at least 2 characters).');
  }

  const rawDate = sanitizePlainText(input.verifiedDate || '', 40);
  const cleanDate = rawDate || new Date().toISOString().slice(0, 10);

  const artRef = db.collection('articles').doc(cleanArticleId);
  const artSnap = await artRef.get();
  if (!artSnap.exists) {
    throw new Error('Article not found.');
  }

  const art = mapArticleDoc(artSnap.id, artSnap.data() || {});
  const remainingFlagged = (art.flaggedBrokenUrls || []).filter(
    (entry) => entry.url.trim() !== cleanUrl,
  );

  const existingManual = (art.manuallyVerifiedUrls || []).filter(
    (entry) => entry.url.trim() !== cleanUrl,
  );
  const newEntry: ManuallyVerifiedUrlRecord = {
    url: cleanUrl.slice(0, 1000),
    note: cleanNote,
    verifiedDate: cleanDate,
    ...(input.actorEmail ? { verifiedBy: sanitizePlainText(input.actorEmail, 160) } : {}),
  };
  const nextManual = [...existingManual, newEntry].slice(0, 50);

  await artRef.update({
    flaggedBrokenUrls: remainingFlagged.slice(0, 50),
    manuallyVerifiedUrls: nextManual,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {
    flaggedBrokenUrls: remainingFlagged,
    manuallyVerifiedUrls: nextManual,
  };
}

async function triggerUnsplashDownloadOnce(
  media: MediaRecord,
  accessKey: string,
): Promise<{ ok: true; alreadyTriggered: boolean } | { ok: false; reason: string }> {
  if (media.downloadTriggered) {
    return { ok: true, alreadyTriggered: true };
  }
  const cleanKey = accessKey.trim();
  if (!cleanKey) {
    return { ok: false, reason: 'UNSPLASH_ACCESS_KEY is missing on server.' };
  }
  const urlCheck = isSafePublicHttpsUrl(media.downloadLocation);
  if (!urlCheck.ok || urlCheck.url.hostname !== 'api.unsplash.com') {
    return { ok: false, reason: 'Invalid Unsplash download_location endpoint.' };
  }

  try {
    const resp = await fetch(urlCheck.url.toString(), {
      headers: {
        Authorization: `Client-ID ${cleanKey}`,
        'Accept-Version': 'v1',
      },
      signal: AbortSignal.timeout(8000),
    });
    await resp.body?.cancel().catch(() => {});
    if (!resp.ok) {
      return { ok: false, reason: `Unsplash download endpoint returned HTTP ${resp.status}.` };
    }
    return { ok: true, alreadyTriggered: false };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Unsplash download endpoint request failed.',
    };
  }
}

/**
 * One-click Auto-approve images:
 * Picks best pending hero (16:9), up to 3 supporting, and distinct 2:3 Pinterest portrait,
 * writes clean brand/font/product-free alt text, triggers Unsplash download once per photo,
 * updates article & media docs, leaves unused candidates pending, and NEVER publishes automatically.
 */
export async function autoApproveArticleImagesServer(
  db: AdminFirestore,
  articleIds: string[],
  unsplashAccessKey: string,
): Promise<AutoApproveArticleReport[]> {
  const uniqueIds = Array.from(new Set(articleIds.map((id) => id.trim()).filter(Boolean)));
  const reports: AutoApproveArticleReport[] = [];

  for (const articleId of uniqueIds) {
    const artRef = db.collection('articles').doc(articleId);
    const [artSnap, mediaSnap] = await Promise.all([
      artRef.get(),
      db.collection('media').where('articleId', '==', articleId).get(),
    ]);

    if (!artSnap.exists) {
      reports.push({
        articleId,
        slug: '',
        title: articleId,
        approved: [],
        skipped: [],
        warnings: ['Article document not found.'],
      });
      continue;
    }

    const article = mapArticleDoc(artSnap.id, artSnap.data() || {});
    const artMedia: MediaRecord[] = mediaSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        articleId: String(data.articleId || ''),
        slot: (data.slot || 'supporting') as MediaSlot,
        unsplashPhotoId: String(data.unsplashPhotoId || ''),
        imageUrl: String(data.imageUrl || ''),
        downloadLocation: String(data.downloadLocation || ''),
        photographerName: String(data.photographerName || ''),
        photographerUrl: String(data.photographerUrl || ''),
        unsplashPhotoUrl: String(data.unsplashPhotoUrl || ''),
        altText: String(data.altText || ''),
        width: Number(data.width || 1),
        height: Number(data.height || 1),
        aspectRatio: String(data.aspectRatio || '16:9'),
        approvalStatus: (data.approvalStatus || 'pending') as MediaRecord['approvalStatus'],
        downloadTriggered: Boolean(data.downloadTriggered),
        createdBy: String(data.createdBy || ''),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });

    const selection = selectBestPendingMediaForArticle(article, artMedia, { maxSupporting: 3 });
    const approved: AutoApproveApprovedPhotoSummary[] = [];
    const skipped: AutoApproveSkippedPhotoSummary[] = [...selection.skipped];
    const warnings = [...selection.warnings];
    const articleUpdates: Record<string, unknown> = {};

    // 1. Hero
    if (selection.chosenHero) {
      const { media, altText } = selection.chosenHero;
      const dl = await triggerUnsplashDownloadOnce(media, unsplashAccessKey);
      if (!dl.ok) {
        skipped.push({
          slot: 'hero',
          mediaId: media.id,
          unsplashPhotoId: media.unsplashPhotoId,
          reason: dl.reason,
        });
      } else {
        await db.collection('media').doc(media.id).update({
          approvalStatus: 'approved',
          altText,
          downloadTriggered: true,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const optimizedHeroUrl = buildUnsplashImageUrl(media.imageUrl, {
          width: 1400,
          aspectRatio: '16:9',
          quality: 80,
        }).slice(0, 1000);

        articleUpdates.coverImageUrl = optimizedHeroUrl;
        articleUpdates.coverImageAlt = altText;
        articleUpdates.coverImageCreditName = sanitizePlainText(media.photographerName, 140);
        articleUpdates.coverImageCreditUrl = addUnsplashUtmParams(media.photographerUrl).slice(0, 1000);
        articleUpdates.coverImageUnsplashUrl = addUnsplashUtmParams(media.unsplashPhotoUrl).slice(0, 1000);
        articleUpdates.coverImageWidth = 1400;
        articleUpdates.coverImageHeight = 788;

        approved.push({
          slot: 'hero',
          mediaId: media.id,
          unsplashPhotoId: media.unsplashPhotoId,
          photographerName: media.photographerName,
          imageUrl: optimizedHeroUrl,
          altText,
          downloadTriggered: true,
        });
      }
    }

    // 2. Pinterest (2:3, distinct from hero)
    if (selection.chosenPinterest) {
      const { media, altText } = selection.chosenPinterest;
      const dl = await triggerUnsplashDownloadOnce(media, unsplashAccessKey);
      if (!dl.ok) {
        skipped.push({
          slot: 'pinterest',
          mediaId: media.id,
          unsplashPhotoId: media.unsplashPhotoId,
          reason: dl.reason,
        });
      } else {
        await db.collection('media').doc(media.id).update({
          approvalStatus: 'approved',
          altText,
          downloadTriggered: true,
          updatedAt: FieldValue.serverTimestamp(),
        });

        const optimizedPinUrl = buildUnsplashImageUrl(media.imageUrl, {
          width: 1000,
          aspectRatio: '2:3',
          quality: 80,
        }).slice(0, 1000);

        articleUpdates.pinterestImageUrl = optimizedPinUrl;
        articleUpdates.pinterestImageAlt = altText;
        articleUpdates.pinterestImageCreditName = sanitizePlainText(media.photographerName, 140);
        articleUpdates.pinterestImageCreditUrl = addUnsplashUtmParams(media.photographerUrl).slice(0, 1000);
        articleUpdates.pinterestImageUnsplashUrl = addUnsplashUtmParams(media.unsplashPhotoUrl).slice(0, 1000);

        approved.push({
          slot: 'pinterest',
          mediaId: media.id,
          unsplashPhotoId: media.unsplashPhotoId,
          photographerName: media.photographerName,
          imageUrl: optimizedPinUrl,
          altText,
          downloadTriggered: true,
        });
      }
    }

    // 3. Supporting (up to 3)
    const nextSupporting = [...(article.supportingImages || [])];
    const seenSupportingKeys = new Set(nextSupporting.map((s) => buildBaseUnsplashUrlKey(s.url)));

    for (const sup of selection.chosenSupporting) {
      const { media, altText } = sup;
      const dl = await triggerUnsplashDownloadOnce(media, unsplashAccessKey);
      if (!dl.ok) {
        skipped.push({
          slot: 'supporting',
          mediaId: media.id,
          unsplashPhotoId: media.unsplashPhotoId,
          reason: dl.reason,
        });
        continue;
      }

      await db.collection('media').doc(media.id).update({
        approvalStatus: 'approved',
        altText,
        downloadTriggered: true,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const optimizedSupUrl = buildUnsplashImageUrl(media.imageUrl, {
        width: 1000,
        quality: 80,
      }).slice(0, 1000);
      const targetHeight = Math.max(
        1,
        Math.round((1000 * (media.height || 800)) / (media.width || 1200)),
      );
      const baseKey = buildBaseUnsplashUrlKey(optimizedSupUrl);
      if (!seenSupportingKeys.has(baseKey) && nextSupporting.length < 6) {
        seenSupportingKeys.add(baseKey);
        nextSupporting.push({
          url: optimizedSupUrl,
          alt: altText,
          creditName: sanitizePlainText(media.photographerName, 140),
          creditUrl: addUnsplashUtmParams(media.photographerUrl).slice(0, 1000),
          unsplashUrl: addUnsplashUtmParams(media.unsplashPhotoUrl).slice(0, 1000),
          width: 1000,
          height: targetHeight,
        });
      }

      approved.push({
        slot: 'supporting',
        mediaId: media.id,
        unsplashPhotoId: media.unsplashPhotoId,
        photographerName: media.photographerName,
        imageUrl: optimizedSupUrl,
        altText,
        downloadTriggered: true,
      });
    }

    if (selection.chosenSupporting.length > 0 && nextSupporting.length > 0) {
      articleUpdates.supportingImages = nextSupporting.slice(0, 6);
    }

    if (Object.keys(articleUpdates).length > 0) {
      await artRef.update({
        ...articleUpdates,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    reports.push({
      articleId: article.id,
      slug: article.slug,
      title: article.title,
      approved,
      skipped,
      warnings,
    });
  }

  return reports;
}

/**
 * Publishes selected articles ONLY when they pass all strict publish guardrails:
 * - Approved hero media + hero alt text
 * - Zero flagged broken URLs
 * - No linked approved affiliate card with empty/invalid URL
 */
export async function publishSelectedArticlesServer(
  db: AdminFirestore,
  articleIds: string[],
): Promise<{
  published: Array<{ id: string; title: string; slug: string }>;
  refused: Array<{ id: string; title: string; slug: string; reasons: string[] }>;
}> {
  const uniqueIds = Array.from(new Set(articleIds.filter(Boolean)));
  const [articlesSnap, mediaSnap, affSnap] = await Promise.all([
    db.collection('articles').get(),
    db.collection('media').get(),
    db.collection('affiliateLinks').get(),
  ]);

  const articleById = new Map<string, ArticleRecord>(
    articlesSnap.docs.map((d) => [d.id, mapArticleDoc(d.id, d.data())]),
  );

  const mediaRecords: MediaRecord[] = mediaSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      articleId: String(data.articleId || ''),
      slot: (data.slot || 'supporting') as MediaSlot,
      unsplashPhotoId: String(data.unsplashPhotoId || ''),
      imageUrl: String(data.imageUrl || ''),
      downloadLocation: String(data.downloadLocation || ''),
      photographerName: String(data.photographerName || ''),
      photographerUrl: String(data.photographerUrl || ''),
      unsplashPhotoUrl: String(data.unsplashPhotoUrl || ''),
      altText: String(data.altText || ''),
      width: Number(data.width || 1),
      height: Number(data.height || 1),
      aspectRatio: String(data.aspectRatio || '16:9'),
      approvalStatus: (data.approvalStatus || 'pending') as MediaRecord['approvalStatus'],
      downloadTriggered: Boolean(data.downloadTriggered),
      createdBy: String(data.createdBy || ''),
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  });

  const affiliateRecords: AffiliateLinkRecord[] = affSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      platform: String(data.platform || 'Adobe') as AffiliateLinkRecord['platform'],
      merchantName: String(data.merchantName || ''),
      productName: String(data.productName || ''),
      productCategory: String(data.productCategory || ''),
      standardUrl: String(data.standardUrl || ''),
      affiliateUrl: String(data.affiliateUrl || ''),
      description: String(data.description || ''),
      ctaText: String(data.ctaText || ''),
      placement: String(data.placement || 'in-article') as AffiliateLinkRecord['placement'],
      disclosureText: String(data.disclosureText || ''),
      approvalStatus: String(data.approvalStatus || 'pending') as AffiliateLinkRecord['approvalStatus'],
      lastVerifiedDate: String(data.lastVerifiedDate || ''),
    };
  });

  const published: Array<{ id: string; title: string; slug: string }> = [];
  const refused: Array<{ id: string; title: string; slug: string; reasons: string[] }> = [];

  for (const id of uniqueIds) {
    const article = articleById.get(id);
    if (!article) {
      refused.push({ id, title: id, slug: '', reasons: ['Article document not found.'] });
      continue;
    }
    const artMedia = mediaRecords.filter((m) => m.articleId === id);
    const check = validateArticlePublishEligibility(article, artMedia, affiliateRecords);
    if (!check.eligible) {
      refused.push({
        id: article.id,
        title: article.title,
        slug: article.slug,
        reasons: check.reasons,
      });
      continue;
    }

    await db
      .collection('articles')
      .doc(article.id)
      .update({
        status: 'published',
        publishedAt: article.publishedAt || new Date().toISOString(),
        updatedAt: FieldValue.serverTimestamp(),
      });

    published.push({ id: article.id, title: article.title, slug: article.slug });
  }

  return { published, refused };
}
