import {
  ArticleStatus,
  type AffiliateApprovalStatus,
  type AffiliateLinkRecord,
  type AffiliatePlacement,
  type AffiliatePlatform,
  type ArticleRecord,
  type CategoryRecord,
  type FaqItem,
  type FlaggedUrlIssue,
  type MediaRecord,
  type ResourceCategorySlug,
  type SourceReference,
  type UnsplashSearchTerms,
} from './contentTypes.ts';
import { findTaxonomyCategory, findTaxonomySubcategory } from './categoriesTaxonomy.ts';
import { isPlaceholderOrInvalidAffiliateUrl } from './editorial.ts';
import {
  estimateReadingTimeMinutes,
  isSafeUrl,
  sanitizePlainText,
  sanitizeRichHtml,
  sanitizeSlug,
} from './sanitize.ts';

export const ALLOWED_AFFILIATE_PLATFORMS: readonly AffiliatePlatform[] = [
  'Envato',
  'Elementor',
  'Hostinger',
  'Adobe',
  'ClickBank',
] as const;

export const ALLOWED_RESOURCE_CATEGORIES: readonly ResourceCategorySlug[] = [
  'free-resources',
  'premium-resources',
  'design-tools',
  'creator-tools',
] as const;

const TOP_LEVEL_KEYS = new Set(['schemaVersion', 'note', 'articles', 'resources']);

const ARTICLE_INPUT_KEYS = new Set([
  'title',
  'slug',
  'subtitle',
  'excerpt',
  'shortDescription',
  'introduction',
  'bodyHtml',
  'contentHtml',
  'mainCategorySlug',
  'categorySlug',
  'subcategorySlug',
  'authorName',
  'authorProfile',
  'publicationDate',
  'lastUpdatedDate',
  'estimatedReadingTimeMinutes',
  'readingTimeMinutes',
  'focusKeyword',
  'secondaryKeywords',
  'relatedTopics',
  'tags',
  'seoTitle',
  'seoDescription',
  'metaDescription',
  'canonicalUrl',
  'ogTitle',
  'openGraphTitle',
  'ogDescription',
  'openGraphDescription',
  'ogImage',
  'quickAnswer',
  'keyTakeaways',
  'pinterest',
  'faq',
  'faqItems',
  'sourceReferences',
  'relatedArticleSlugs',
  'relatedResourceSlugs',
  'affiliateRecommendations',
  'unsplashSearchTerms',
  'imageNotes',
  'schemaType',
  'featured',
  'isFeatured',
  'isEditorPick',
  'status',
  'adminNotes',
  'editorialReviewNotes',
  'searchIntent',
  'researchSummary',
  'outlinePlan',
  'aiAssistedDraft',
  'showAdPlacements',
]);

const PINTEREST_KEYS = new Set([
  'title',
  'description',
  'keywords',
  'overlayText',
  'imageUrl',
  'imageAlt',
]);

const FAQ_KEYS = new Set(['question', 'answer']);
const SOURCE_REF_KEYS = new Set(['label', 'title', 'publisher', 'url']);
const UNSPLASH_TERMS_KEYS = new Set(['hero', 'supporting', 'pinterest']);

const AFFILIATE_REC_KEYS = new Set([
  'platform',
  'merchant',
  'merchantName',
  'productName',
  'productCategory',
  'standardProductUrl',
  'standardUrl',
  'affiliateUrl',
  'description',
  'ctaText',
  'placement',
  'disclosure',
  'disclosureText',
  'approvalStatus',
  'lastVerifiedDate',
  'notes',
]);

const RESOURCE_INPUT_KEYS = new Set([
  'title',
  'slug',
  'category',
  'categorySlug',
  'subcategory',
  'subcategorySlug',
  'description',
  'summary',
  'descriptionHtml',
  'resourceType',
  'resource type',
  'freeOrPremium',
  'free or premium',
  'pricingTier',
  'licenseSummary',
  'externalDestinationUrl',
  'external destination URL',
  'externalUrl',
  'tags',
  'relatedArticleSlugs',
  'related article slugs',
  'seoTitle',
  'seoDescription',
  'metaDescription',
  'affiliateId',
  'affiliateRelationship',
  'affiliate relationship',
  'affiliateRecommendation',
  'featured',
  'isFeatured',
  'status',
]);

export interface ImportedAffiliateDraft {
  platform: AffiliatePlatform;
  merchantName: string;
  productName: string;
  productCategory: string;
  standardUrl: string;
  affiliateUrl: string;
  description: string;
  ctaText: string;
  placement: AffiliatePlacement;
  disclosureText: string;
  approvalStatus: AffiliateApprovalStatus;
  lastVerifiedDate: string;
  notes: string;
}

export interface NormalizedImportedArticle {
  index: number;
  title: string;
  slug: string;
  subtitle: string;
  excerpt: string;
  introduction: string;
  bodyHtml: string;
  categorySlug: string;
  subcategorySlug: string | null;
  tags: string[];
  focusKeyword: string;
  secondaryKeywords: string[];
  relatedTopics: string[];
  authorName: string;
  authorProfile: string;
  status: 'in_review';
  isFeatured: boolean;
  isEditorPick: boolean;
  readingTimeMinutes: number;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  quickAnswer: string;
  keyTakeaways: string[];
  faqItems: FaqItem[];
  sourceReferences: SourceReference[];
  relatedArticleSlugs: string[];
  relatedResourceSlugs: string[];
  pinterestTitle: string;
  pinterestDescription: string;
  pinterestKeywords: string[];
  pinterestOverlayText: string;
  schemaType: 'Article' | 'BlogPosting' | 'HowTo' | 'FAQPage' | 'Review';
  searchIntent: string;
  researchSummary: string;
  outlinePlan: string;
  editorialReviewNotes: string;
  aiAssistedDraft: boolean;
  showAdPlacements: boolean;
  unsplashSearchTerms?: UnsplashSearchTerms;
  affiliateDrafts: ImportedAffiliateDraft[];
  urlsToCheck: string[];
  unmappedFields: Array<{ field: string; reason: string }>;
}

export interface NormalizedImportedResource {
  index: number;
  title: string;
  slug: string;
  summary: string;
  descriptionHtml: string;
  categorySlug: ResourceCategorySlug;
  subcategorySlug: string | null;
  resourceType: string;
  pricingTier: 'free' | 'premium';
  licenseSummary: string;
  externalUrl: string;
  tags: string[];
  relatedArticleSlugs: string[];
  seoTitle: string;
  seoDescription: string;
  status: 'draft';
  isFeatured: boolean;
  existingAffiliateId?: string;
  affiliateDraft?: ImportedAffiliateDraft;
  urlsToCheck: string[];
  unmappedFields: Array<{ field: string; reason: string }>;
}

export interface BulkImportValidationError {
  itemType: 'payload' | 'article' | 'resource';
  index?: number;
  slug?: string;
  message: string;
}

export interface BulkImportParseResult {
  articles: NormalizedImportedArticle[];
  resources: NormalizedImportedResource[];
  errors: BulkImportValidationError[];
  topLevelUnmappedFields: Array<{ field: string; reason: string }>;
}

export interface UrlCheckOutcome {
  url: string;
  ok: boolean;
  status: number | null;
  finalUrl?: string;
  error?: string;
  checkedAt: string;
}

export interface BulkImportExecutionReport {
  createdArticles: Array<{
    id: string;
    slug: string;
    title: string;
    status: 'in_review';
    affiliateIds: string[];
  }>;
  createdResources: Array<{
    id: string;
    slug: string;
    title: string;
    status: 'draft';
    affiliateId: string;
  }>;
  skippedDuplicates: Array<{
    itemType: 'article' | 'resource';
    slug: string;
    title: string;
    reason: string;
  }>;
  errors: BulkImportValidationError[];
  unmappedFields: Array<{
    scope: string;
    field: string;
    reason: string;
  }>;
  urlChecks: {
    totalChecked: number;
    passedCount: number;
    failedUrls: Array<{
      itemType: 'article' | 'resource';
      slug: string;
      url: string;
      status: number | null;
      error?: string;
    }>;
    allResults: Array<{
      itemType: 'article' | 'resource';
      slug: string;
      url: string;
      status: number | null;
      ok: boolean;
      error?: string;
    }>;
  };
  imageAutoPick: {
    requestsUsed: number;
    cacheHits: number;
    rateLimitRemaining: string | null;
    rateLimitReached: boolean;
    articles: Array<{
      articleId: string;
      slug: string;
      heroPending: number;
      supportingPending: number;
      pinterestPending: number;
      error?: string;
    }>;
  };
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function findUnknownKeys(obj: Record<string, unknown>, allowed: Set<string>): string[] {
  return Object.keys(obj).filter((k) => !allowed.has(k));
}

function normalizeStringArray(
  val: unknown,
  fieldPath: string,
  maxItems: number,
  maxItemLen: number,
  errors: string[],
): string[] {
  if (val === undefined || val === null) return [];
  if (!Array.isArray(val)) {
    errors.push(`${fieldPath} must be an array of strings.`);
    return [];
  }
  const out: string[] = [];
  for (let i = 0; i < val.length; i += 1) {
    if (typeof val[i] !== 'string') {
      errors.push(`${fieldPath}[${i}] must be a string.`);
      continue;
    }
    const clean = sanitizePlainText(val[i] as string, maxItemLen);
    if (clean) out.push(clean);
  }
  return out.slice(0, maxItems);
}

/**
 * Checks whether an IPv4 or IPv6 literal is loopback, private, link-local,
 * multicast, or otherwise reserved (anti-SSRF guard).
 */
export function isPrivateOrReservedIpLiteral(hostInput: string): boolean {
  const host = hostInput.replace(/^\[|\]$/g, '').toLowerCase().trim();
  if (!host) return true;

  // Reject bare integer / hex / octal IPv4 forms like 2130706433 or 0x7f000001
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  // IPv4 check
  const ipv4Parts = host.split('.');
  if (ipv4Parts.length === 4 && ipv4Parts.every((p) => /^\d{1,3}$/.test(p))) {
    const nums = ipv4Parts.map(Number);
    if (nums.some((n) => n < 0 || n > 255)) return true;
    const [a, b] = nums;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // 127.0.0.0/8
    if (a === 169 && b === 254) return true; // link-local 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && nums[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && nums[2] === 2) return true; // TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a === 198 && b === 51 && nums[2] === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && nums[2] === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 check (contains ':')
  if (host.includes(':')) {
    const clean = host.split('%')[0];
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice('::ffff:'.length);
      return isPrivateOrReservedIpLiteral(mapped);
    }
    const firstHextet = clean.split(':')[0] || '';
    if (/^[0-9a-f]{1,4}$/.test(firstHextet)) {
      const num = parseInt(firstHextet, 16);
      // fc00::/7 (unique local), fe80::/10 (link-local), ff00::/8 (multicast)
      if ((num & 0xfe00) === 0xfc00) return true;
      if ((num & 0xffc0) === 0xfe80) return true;
      if ((num & 0xff00) === 0xff00) return true;
    }
    return false;
  }

  return false;
}

/**
 * Validates that a URL is HTTPS and targets a public hostname (never localhost/private IPs).
 */
export function isSafePublicHttpsUrl(
  rawUrl: string,
): { ok: true; url: URL } | { ok: false; reason: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'Empty URL' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Malformed URL' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: `Non-HTTPS protocol (${parsed.protocol}) is not allowed` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URLs with embedded credentials are not allowed' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname || !hostname.includes('.')) {
    return { ok: false, reason: 'Hostname must be a public domain name' };
  }
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.arpa')
  ) {
    return { ok: false, reason: `Private/internal hostname "${hostname}" is not allowed` };
  }
  if (isPrivateOrReservedIpLiteral(hostname)) {
    return { ok: false, reason: `Private or reserved IP literal "${hostname}" is not allowed` };
  }

  return { ok: true, url: parsed };
}

export function extractExternalUrlsFromHtml(html: string): string[] {
  if (!html) return [];
  const urls: string[] = [];
  const seen = new Set<string>();
  const hrefRegex = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null = hrefRegex.exec(html);
  while (match !== null) {
    const raw = (match[1] || match[2] || match[3] || '').trim();
    if (raw && !raw.startsWith('/') && !raw.startsWith('#')) {
      if (!seen.has(raw)) {
        seen.add(raw);
        urls.push(raw);
      }
    }
    match = hrefRegex.exec(html);
  }
  return urls;
}

function normalizeAffiliatePlacement(raw: unknown): {
  placement: AffiliatePlacement;
  unmappedSectionNote?: string;
} {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (
    str === 'in-article' ||
    str === 'sidebar' ||
    str === 'comparison-box' ||
    str === 'footer-resource'
  ) {
    return { placement: str };
  }
  if (str.startsWith('section:')) {
    return {
      placement: str.includes('footer') ? 'footer-resource' : 'in-article',
      unmappedSectionNote: str,
    };
  }
  return {
    placement: 'in-article',
    ...(str ? { unmappedSectionNote: str } : {}),
  };
}

function normalizeAffiliateRecommendation(
  raw: unknown,
  fieldPath: string,
  errors: string[],
  unmappedFields: Array<{ field: string; reason: string }>,
): ImportedAffiliateDraft | null {
  if (!isPlainRecord(raw)) {
    errors.push(`${fieldPath} must be an object.`);
    return null;
  }

  const unknown = findUnknownKeys(raw, AFFILIATE_REC_KEYS);
  if (unknown.length > 0) {
    errors.push(`${fieldPath} contains unknown field(s): ${unknown.join(', ')}.`);
    return null;
  }

  const platform = typeof raw.platform === 'string' ? raw.platform.trim() : '';
  if (!ALLOWED_AFFILIATE_PLATFORMS.includes(platform as AffiliatePlatform)) {
    errors.push(
      `${fieldPath}.platform "${platform}" is unsupported. Allowed platforms: ${ALLOWED_AFFILIATE_PLATFORMS.join(', ')}.`,
    );
    return null;
  }

  const merchantName = sanitizePlainText(
    String(raw.merchantName || raw.merchant || ''),
    140,
  );
  const productName = sanitizePlainText(String(raw.productName || ''), 160);
  if (!merchantName || !productName) {
    errors.push(`${fieldPath} requires merchant/merchantName and productName.`);
    return null;
  }

  const standardUrlRaw = String(raw.standardProductUrl || raw.standardUrl || '').trim();
  const standardUrl = standardUrlRaw && isSafeUrl(standardUrlRaw) ? standardUrlRaw.slice(0, 1000) : '';
  if (standardUrlRaw && !standardUrl) {
    errors.push(`${fieldPath}.standardProductUrl "${standardUrlRaw}" is not a valid http(s) URL.`);
    return null;
  }

  const rawAffUrl = typeof raw.affiliateUrl === 'string' ? raw.affiliateUrl.trim() : '';
  const { placement, unmappedSectionNote } = normalizeAffiliatePlacement(raw.placement);
  if (unmappedSectionNote) {
    unmappedFields.push({
      field: `${fieldPath}.placement ("${unmappedSectionNote}")`,
      reason: `Normalized custom placement token to "${placement}" and preserved "${unmappedSectionNote}" in affiliate notes.`,
    });
  }

  // Imported affiliate recommendations with empty or placeholder URL MUST stay pending
  const isUrlMissingOrPlaceholder = isPlaceholderOrInvalidAffiliateUrl(rawAffUrl);
  const requestedStatus =
    typeof raw.approvalStatus === 'string' ? raw.approvalStatus.trim() : 'pending';
  const validStatuses: AffiliateApprovalStatus[] = ['pending', 'approved', 'paused', 'rejected'];
  const normalizedStatus: AffiliateApprovalStatus = isUrlMissingOrPlaceholder
    ? 'pending'
    : validStatuses.includes(requestedStatus as AffiliateApprovalStatus)
      ? requestedStatus === 'approved'
        ? 'pending'
        : (requestedStatus as AffiliateApprovalStatus)
      : 'pending';

  const userNotes = sanitizePlainText(String(raw.notes || ''), 1800);
  const combinedNotes = [
    unmappedSectionNote ? `Requested placement: ${unmappedSectionNote}` : '',
    userNotes,
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);

  return {
    platform: platform as AffiliatePlatform,
    merchantName,
    productName,
    productCategory: sanitizePlainText(String(raw.productCategory || ''), 120),
    standardUrl,
    affiliateUrl: isUrlMissingOrPlaceholder ? '' : rawAffUrl.slice(0, 1000),
    description: sanitizePlainText(String(raw.description || ''), 500),
    ctaText: sanitizePlainText(String(raw.ctaText || `Explore ${productName}`), 80) || `Explore ${productName}`,
    placement,
    disclosureText: sanitizePlainText(
      String(
        raw.disclosureText ||
          raw.disclosure ||
          'We may earn a commission if you buy through this link, at no extra cost to you.',
      ),
      400,
    ),
    approvalStatus: normalizedStatus,
    lastVerifiedDate: sanitizePlainText(String(raw.lastVerifiedDate || ''), 40),
    notes: combinedNotes,
  };
}

function validateCategoryPair(
  mainSlug: string,
  subSlug: string | null,
  existingCategories: CategoryRecord[],
): { ok: true } | { ok: false; message: string } {
  if (existingCategories.length > 0) {
    const mainMatch = existingCategories.find(
      (c) => c.slug === mainSlug && c.parentId === null,
    );
    if (!mainMatch) {
      return {
        ok: false,
        message: `mainCategorySlug "${mainSlug}" does not match any existing main category.`,
      };
    }
    if (subSlug) {
      const subMatch = existingCategories.find(
        (c) => c.slug === subSlug && c.parentSlug === mainSlug,
      );
      if (!subMatch) {
        return {
          ok: false,
          message: `subcategorySlug "${subSlug}" does not belong to category "${mainSlug}".`,
        };
      }
    }
    return { ok: true };
  }

  const taxMain = findTaxonomyCategory(mainSlug);
  if (!taxMain) {
    return {
      ok: false,
      message: `mainCategorySlug "${mainSlug}" does not match any existing main category.`,
    };
  }
  if (subSlug && !findTaxonomySubcategory(mainSlug, subSlug)) {
    return {
      ok: false,
      message: `subcategorySlug "${subSlug}" does not belong to category "${mainSlug}".`,
    };
  }
  return { ok: true };
}

export function validateAndNormalizeBulkImportPayload(
  rawPayload: unknown,
  existingCategories: CategoryRecord[],
): BulkImportParseResult {
  const errors: BulkImportValidationError[] = [];
  const topLevelUnmappedFields: Array<{ field: string; reason: string }> = [];
  const articles: NormalizedImportedArticle[] = [];
  const resources: NormalizedImportedResource[] = [];

  if (!isPlainRecord(rawPayload)) {
    return {
      articles,
      resources,
      errors: [{ itemType: 'payload', message: 'Import payload must be a JSON object.' }],
      topLevelUnmappedFields,
    };
  }

  const unknownTopKeys = findUnknownKeys(rawPayload, TOP_LEVEL_KEYS);
  if (unknownTopKeys.length > 0) {
    return {
      articles,
      resources,
      errors: [
        {
          itemType: 'payload',
          message: `Unknown top-level field(s): ${unknownTopKeys.join(', ')}.`,
        },
      ],
      topLevelUnmappedFields,
    };
  }

  if ('schemaVersion' in rawPayload) {
    if (typeof rawPayload.schemaVersion !== 'string') {
      errors.push({ itemType: 'payload', message: 'schemaVersion must be a string.' });
    } else {
      topLevelUnmappedFields.push({
        field: 'schemaVersion',
        reason: 'Batch metadata field; not stored as a Firestore article/resource property.',
      });
    }
  }
  if ('note' in rawPayload) {
    if (typeof rawPayload.note !== 'string') {
      errors.push({ itemType: 'payload', message: 'note must be a string.' });
    } else {
      topLevelUnmappedFields.push({
        field: 'note',
        reason: 'Batch import instruction note; not stored in Firestore.',
      });
    }
  }

  if (rawPayload.articles !== undefined && !Array.isArray(rawPayload.articles)) {
    errors.push({ itemType: 'payload', message: '"articles" must be an array.' });
  }
  if (rawPayload.resources !== undefined && !Array.isArray(rawPayload.resources)) {
    errors.push({ itemType: 'payload', message: '"resources" must be an array.' });
  }

  const rawArticles = Array.isArray(rawPayload.articles) ? rawPayload.articles : [];
  const rawResources = Array.isArray(rawPayload.resources) ? rawPayload.resources : [];

  if (rawArticles.length === 0 && rawResources.length === 0) {
    errors.push({
      itemType: 'payload',
      message: 'Import file must include at least one article in "articles" or one resource in "resources".',
    });
    return { articles, resources, errors, topLevelUnmappedFields };
  }

  // Parse and validate every article
  for (let i = 0; i < rawArticles.length; i += 1) {
    const raw = rawArticles[i];
    const itemErrors: string[] = [];
    const unmappedFields: Array<{ field: string; reason: string }> = [];

    if (!isPlainRecord(raw)) {
      errors.push({ itemType: 'article', index: i, message: `articles[${i}] must be an object.` });
      continue;
    }

    const unknownKeys = findUnknownKeys(raw, ARTICLE_INPUT_KEYS);
    if (unknownKeys.length > 0) {
      errors.push({
        itemType: 'article',
        index: i,
        slug: typeof raw.slug === 'string' ? raw.slug : undefined,
        message: `articles[${i}] contains unknown field(s): ${unknownKeys.join(', ')}.`,
      });
      continue;
    }

    const title = typeof raw.title === 'string' ? sanitizePlainText(raw.title, 180) : '';
    const rawSlug = typeof raw.slug === 'string' ? raw.slug.trim() : '';
    const slug = sanitizeSlug(rawSlug || title);
    const excerpt = sanitizePlainText(
      String(raw.shortDescription ?? raw.excerpt ?? ''),
      500,
    );
    const rawBody = String(raw.contentHtml ?? raw.bodyHtml ?? '');
    const bodyHtml = sanitizeRichHtml(rawBody).slice(0, 120000);

    if (title.length < 3) itemErrors.push('title must be at least 3 characters.');
    if (!slug || slug.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      itemErrors.push('slug must be a valid lowercase hyphenated slug.');
    }
    if (excerpt.length < 10) itemErrors.push('shortDescription / excerpt must be at least 10 characters.');
    if (bodyHtml.length < 10) itemErrors.push('contentHtml / bodyHtml must be at least 10 characters.');

    const categorySlug = sanitizeSlug(String(raw.mainCategorySlug ?? raw.categorySlug ?? ''));
    const subcategorySlug = raw.subcategorySlug ? sanitizeSlug(String(raw.subcategorySlug)) : null;
    if (!categorySlug) {
      itemErrors.push('mainCategorySlug / categorySlug is required.');
    } else {
      const catCheck = validateCategoryPair(categorySlug, subcategorySlug, existingCategories);
      if (!catCheck.ok) {
        itemErrors.push(catCheck.message);
      }
    }

    const authorName = sanitizePlainText(String(raw.authorName || ''), 120);
    if (!authorName) itemErrors.push('authorName is required.');

    // Track unmapped / overridden article fields honestly
    if ('publicationDate' in raw) {
      unmappedFields.push({
        field: 'publicationDate',
        reason:
          'Imported articles always start with status "in_review" and publishedAt = null; publicationDate cannot pre-publish an article.',
      });
    }
    if ('lastUpdatedDate' in raw) {
      unmappedFields.push({
        field: 'lastUpdatedDate',
        reason:
          'ArticleRecord uses Firestore server-timestamped updatedAt; standalone lastUpdatedDate string is not stored separately.',
      });
    }
    if ('imageNotes' in raw) {
      if (typeof raw.imageNotes !== 'string') {
        itemErrors.push('imageNotes must be a string.');
      } else {
        unmappedFields.push({
          field: 'imageNotes',
          reason: 'No imageNotes property exists on ArticleRecord; surfaced in import report only.',
        });
      }
    }
    if ('adminNotes' in raw) {
      if (!Array.isArray(raw.adminNotes) || raw.adminNotes.some((n) => typeof n !== 'string')) {
        itemErrors.push('adminNotes must be an array of strings.');
      } else {
        unmappedFields.push({
          field: 'adminNotes',
          reason: 'No adminNotes array field exists on ArticleRecord (editorialReviewNotes is a single text field); surfaced in import report.',
        });
      }
    }

    // Pinterest block
    let pinterestTitle = '';
    let pinterestDescription = '';
    let pinterestKeywords: string[] = [];
    let pinterestOverlayText = '';
    if (raw.pinterest !== undefined) {
      if (!isPlainRecord(raw.pinterest)) {
        itemErrors.push('pinterest must be an object.');
      } else {
        const unknownPin = findUnknownKeys(raw.pinterest, PINTEREST_KEYS);
        if (unknownPin.length > 0) {
          itemErrors.push(`pinterest contains unknown field(s): ${unknownPin.join(', ')}.`);
        }
        pinterestTitle = sanitizePlainText(String(raw.pinterest.title || ''), 140);
        pinterestDescription = sanitizePlainText(String(raw.pinterest.description || ''), 500);
        pinterestKeywords = normalizeStringArray(
          raw.pinterest.keywords,
          'pinterest.keywords',
          10,
          60,
          itemErrors,
        );
        pinterestOverlayText = sanitizePlainText(String(raw.pinterest.overlayText || ''), 160);
      }
    }

    // FAQ items
    const rawFaqList = raw.faq ?? raw.faqItems;
    const faqItems: FaqItem[] = [];
    if (rawFaqList !== undefined) {
      if (!Array.isArray(rawFaqList)) {
        itemErrors.push('faq / faqItems must be an array.');
      } else {
        rawFaqList.slice(0, 12).forEach((entry, fIdx) => {
          if (!isPlainRecord(entry)) {
            itemErrors.push(`faq[${fIdx}] must be an object.`);
            return;
          }
          const unknownFaq = findUnknownKeys(entry, FAQ_KEYS);
          if (unknownFaq.length > 0) {
            itemErrors.push(`faq[${fIdx}] contains unknown field(s): ${unknownFaq.join(', ')}.`);
            return;
          }
          const q = sanitizePlainText(String(entry.question || ''), 300);
          const a = sanitizePlainText(String(entry.answer || ''), 1500);
          if (!q || !a) {
            itemErrors.push(`faq[${fIdx}] requires non-empty question and answer.`);
            return;
          }
          faqItems.push({ question: q, answer: a });
        });
      }
    }

    // Source references
    const sourceReferences: SourceReference[] = [];
    if (raw.sourceReferences !== undefined) {
      if (!Array.isArray(raw.sourceReferences)) {
        itemErrors.push('sourceReferences must be an array.');
      } else {
        raw.sourceReferences.slice(0, 10).forEach((entry, sIdx) => {
          if (!isPlainRecord(entry)) {
            itemErrors.push(`sourceReferences[${sIdx}] must be an object.`);
            return;
          }
          const unknownRef = findUnknownKeys(entry, SOURCE_REF_KEYS);
          if (unknownRef.length > 0) {
            itemErrors.push(
              `sourceReferences[${sIdx}] contains unknown field(s): ${unknownRef.join(', ')}.`,
            );
            return;
          }
          const label = sanitizePlainText(String(entry.label || entry.title || ''), 200);
          const url = typeof entry.url === 'string' ? entry.url.trim().slice(0, 1000) : '';
          const publisher = entry.publisher
            ? sanitizePlainText(String(entry.publisher), 120)
            : undefined;
          if (!label || !url || !isSafeUrl(url)) {
            itemErrors.push(`sourceReferences[${sIdx}] requires label/title and valid http(s) url.`);
            return;
          }
          sourceReferences.push({ label, url, ...(publisher ? { publisher } : {}) });
        });
      }
    }

    // Affiliate recommendations
    const affiliateDrafts: ImportedAffiliateDraft[] = [];
    if (raw.affiliateRecommendations !== undefined) {
      if (!Array.isArray(raw.affiliateRecommendations)) {
        itemErrors.push('affiliateRecommendations must be an array.');
      } else {
        raw.affiliateRecommendations.slice(0, 4).forEach((entry, aIdx) => {
          const normalized = normalizeAffiliateRecommendation(
            entry,
            `affiliateRecommendations[${aIdx}]`,
            itemErrors,
            unmappedFields,
          );
          if (normalized) affiliateDrafts.push(normalized);
        });
      }
    }

    // Unsplash search terms
    let unsplashSearchTerms: UnsplashSearchTerms | undefined;
    if (raw.unsplashSearchTerms !== undefined) {
      if (!isPlainRecord(raw.unsplashSearchTerms)) {
        itemErrors.push('unsplashSearchTerms must be an object.');
      } else {
        const unknownTerms = findUnknownKeys(raw.unsplashSearchTerms, UNSPLASH_TERMS_KEYS);
        if (unknownTerms.length > 0) {
          itemErrors.push(
            `unsplashSearchTerms contains unknown field(s): ${unknownTerms.join(', ')}.`,
          );
        }
        unsplashSearchTerms = {
          hero: normalizeStringArray(
            raw.unsplashSearchTerms.hero,
            'unsplashSearchTerms.hero',
            5,
            120,
            itemErrors,
          ),
          supporting: normalizeStringArray(
            raw.unsplashSearchTerms.supporting,
            'unsplashSearchTerms.supporting',
            8,
            120,
            itemErrors,
          ),
          pinterest: normalizeStringArray(
            raw.unsplashSearchTerms.pinterest,
            'unsplashSearchTerms.pinterest',
            5,
            120,
            itemErrors,
          ),
        };
      }
    }

    const tags = normalizeStringArray(raw.tags, 'tags', 10, 60, itemErrors);
    const secondaryKeywords = normalizeStringArray(
      raw.secondaryKeywords,
      'secondaryKeywords',
      10,
      80,
      itemErrors,
    );
    const relatedTopics = normalizeStringArray(
      raw.relatedTopics,
      'relatedTopics',
      10,
      80,
      itemErrors,
    );
    const keyTakeaways = normalizeStringArray(
      raw.keyTakeaways,
      'keyTakeaways',
      8,
      400,
      itemErrors,
    );
    const relatedArticleSlugs = normalizeStringArray(
      raw.relatedArticleSlugs,
      'relatedArticleSlugs',
      6,
      140,
      itemErrors,
    )
      .map((s) => sanitizeSlug(s))
      .filter((s) => s && s !== slug);

    const relatedResourceSlugs = normalizeStringArray(
      raw.relatedResourceSlugs,
      'relatedResourceSlugs',
      6,
      140,
      itemErrors,
    )
      .map((s) => sanitizeSlug(s))
      .filter(Boolean);

    const allowedSchemas = ['Article', 'BlogPosting', 'HowTo', 'FAQPage', 'Review'] as const;
    const rawSchema = typeof raw.schemaType === 'string' ? raw.schemaType.trim() : 'BlogPosting';
    if (!allowedSchemas.includes(rawSchema as (typeof allowedSchemas)[number])) {
      itemErrors.push(`schemaType "${rawSchema}" is not supported.`);
    }

    const rawCanonical = typeof raw.canonicalUrl === 'string' ? raw.canonicalUrl.trim() : '';
    if (rawCanonical && !isSafeUrl(rawCanonical)) {
      itemErrors.push('canonicalUrl must be a valid http(s) or relative path.');
    }

    const rawOgImage = typeof raw.ogImage === 'string' ? raw.ogImage.trim() : '';
    if (rawOgImage && !isSafeUrl(rawOgImage)) {
      itemErrors.push('ogImage must be a valid http(s) URL.');
    }

    const rawEstMin = raw.estimatedReadingTimeMinutes ?? raw.readingTimeMinutes;
    let readingTimeMinutes = estimateReadingTimeMinutes(
      `${String(raw.introduction || '')} ${bodyHtml}`,
    );
    if (rawEstMin !== undefined && rawEstMin !== null) {
      if (typeof rawEstMin !== 'number' || !Number.isFinite(rawEstMin) || rawEstMin < 1 || rawEstMin > 180) {
        itemErrors.push('estimatedReadingTimeMinutes must be a number between 1 and 180.');
      } else {
        readingTimeMinutes = Math.round(rawEstMin);
      }
    }

    if (itemErrors.length > 0) {
      errors.push({
        itemType: 'article',
        index: i,
        slug: slug || rawSlug,
        message: itemErrors.join(' '),
      });
      continue;
    }

    // Collect every URL inside contentHtml, sourceReferences, and affiliate standardProductUrl
    const urlSet = new Set<string>();
    extractExternalUrlsFromHtml(rawBody).forEach((u) => urlSet.add(u));
    sourceReferences.forEach((r) => urlSet.add(r.url));
    affiliateDrafts.forEach((a) => {
      if (a.standardUrl) urlSet.add(a.standardUrl);
    });

    articles.push({
      index: i,
      title,
      slug,
      subtitle: sanitizePlainText(String(raw.subtitle || ''), 260),
      excerpt,
      introduction: sanitizePlainText(String(raw.introduction || ''), 2000),
      bodyHtml,
      categorySlug,
      subcategorySlug,
      tags,
      focusKeyword: sanitizePlainText(String(raw.focusKeyword || ''), 140),
      secondaryKeywords,
      relatedTopics,
      authorName,
      authorProfile: sanitizePlainText(String(raw.authorProfile || ''), 320),
      status: ArticleStatus.IN_REVIEW,
      isFeatured: Boolean(raw.featured ?? raw.isFeatured),
      isEditorPick: Boolean(raw.isEditorPick),
      readingTimeMinutes,
      seoTitle: sanitizePlainText(String(raw.seoTitle || ''), 180),
      seoDescription: sanitizePlainText(
        String(raw.metaDescription ?? raw.seoDescription ?? ''),
        320,
      ),
      canonicalUrl: rawCanonical.slice(0, 500),
      ogTitle: sanitizePlainText(String(raw.openGraphTitle ?? raw.ogTitle ?? ''), 180),
      ogDescription: sanitizePlainText(
        String(raw.openGraphDescription ?? raw.ogDescription ?? ''),
        320,
      ),
      ogImage: rawOgImage.slice(0, 1000),
      quickAnswer: sanitizePlainText(String(raw.quickAnswer || ''), 1000),
      keyTakeaways,
      faqItems,
      sourceReferences,
      relatedArticleSlugs,
      relatedResourceSlugs,
      pinterestTitle,
      pinterestDescription,
      pinterestKeywords,
      pinterestOverlayText,
      schemaType: rawSchema as NormalizedImportedArticle['schemaType'],
      searchIntent: sanitizePlainText(String(raw.searchIntent || ''), 140),
      researchSummary: sanitizePlainText(String(raw.researchSummary || ''), 2000),
      outlinePlan: sanitizePlainText(String(raw.outlinePlan || ''), 4000),
      editorialReviewNotes: sanitizePlainText(String(raw.editorialReviewNotes || ''), 2000),
      aiAssistedDraft: Boolean(raw.aiAssistedDraft),
      showAdPlacements: raw.showAdPlacements !== false,
      ...(unsplashSearchTerms ? { unsplashSearchTerms } : {}),
      affiliateDrafts,
      urlsToCheck: Array.from(urlSet),
      unmappedFields,
    });
  }

  // Parse and validate optional resources
  for (let i = 0; i < rawResources.length; i += 1) {
    const raw = rawResources[i];
    const itemErrors: string[] = [];
    const unmappedFields: Array<{ field: string; reason: string }> = [];

    if (!isPlainRecord(raw)) {
      errors.push({ itemType: 'resource', index: i, message: `resources[${i}] must be an object.` });
      continue;
    }

    const unknownKeys = findUnknownKeys(raw, RESOURCE_INPUT_KEYS);
    if (unknownKeys.length > 0) {
      errors.push({
        itemType: 'resource',
        index: i,
        slug: typeof raw.slug === 'string' ? raw.slug : undefined,
        message: `resources[${i}] contains unknown field(s): ${unknownKeys.join(', ')}.`,
      });
      continue;
    }

    const title = typeof raw.title === 'string' ? sanitizePlainText(raw.title, 180) : '';
    const rawSlug = typeof raw.slug === 'string' ? raw.slug.trim() : '';
    const slug = sanitizeSlug(rawSlug || title);
    const rawDesc = String(raw.description ?? raw.summary ?? '');
    const summary = sanitizePlainText(String(raw.summary ?? rawDesc), 400);
    const rawDescHtml = String(raw.descriptionHtml ?? (rawDesc ? `<p>${sanitizePlainText(rawDesc, 4000)}</p>` : ''));
    const descriptionHtml = sanitizeRichHtml(rawDescHtml).slice(0, 50000);

    if (title.length < 2) itemErrors.push('resource title must be at least 2 characters.');
    if (!slug || slug.length < 2 || !/^[a-z0-9-]+$/.test(slug)) {
      itemErrors.push('resource slug must be a valid lowercase hyphenated slug.');
    }
    if (summary.length < 5) itemErrors.push('resource description/summary must be at least 5 characters.');

    const rawCat = sanitizeSlug(String(raw.category ?? raw.categorySlug ?? ''));
    if (!ALLOWED_RESOURCE_CATEGORIES.includes(rawCat as ResourceCategorySlug)) {
      itemErrors.push(
        `resource category "${rawCat}" must be one of: ${ALLOWED_RESOURCE_CATEGORIES.join(', ')}.`,
      );
    }

    const subcategorySlug = raw.subcategory ?? raw.subcategorySlug
      ? sanitizeSlug(String(raw.subcategory ?? raw.subcategorySlug))
      : null;
    if (subcategorySlug && ALLOWED_RESOURCE_CATEGORIES.includes(rawCat as ResourceCategorySlug)) {
      const catCheck = validateCategoryPair(rawCat, subcategorySlug, existingCategories);
      if (!catCheck.ok) {
        itemErrors.push(catCheck.message);
      }
    }

    const rawTier = String(raw.pricingTier ?? raw.freeOrPremium ?? raw['free or premium'] ?? 'free')
      .trim()
      .toLowerCase();
    let pricingTier: 'free' | 'premium' = 'free';
    if (rawTier === 'free' || rawTier === 'true') {
      pricingTier = 'free';
    } else if (rawTier === 'premium' || rawTier === 'paid' || rawTier === 'false') {
      pricingTier = 'premium';
    } else {
      itemErrors.push(`free or premium / pricingTier "${rawTier}" must be "free" or "premium".`);
    }

    const rawExtUrl = String(
      raw.externalUrl ?? raw.externalDestinationUrl ?? raw['external destination URL'] ?? '',
    ).trim();
    if (rawExtUrl && !isSafeUrl(rawExtUrl)) {
      itemErrors.push(`external destination URL "${rawExtUrl}" is invalid.`);
    }

    const resourceType = sanitizePlainText(
      String(raw.resourceType ?? raw['resource type'] ?? ''),
      80,
    );
    const licenseSummary = sanitizePlainText(
      String(raw.licenseSummary || (pricingTier === 'free' ? 'Free (verify official license)' : 'Commercial license')),
      160,
    );

    const tags = normalizeStringArray(raw.tags, 'tags', 10, 60, itemErrors);
    const relatedArticleSlugs = normalizeStringArray(
      raw.relatedArticleSlugs ?? raw['related article slugs'],
      'relatedArticleSlugs',
      6,
      140,
      itemErrors,
    )
      .map((s) => sanitizeSlug(s))
      .filter(Boolean);

    const rawAffiliateRel =
      raw.affiliateRecommendation ?? raw.affiliateRelationship ?? raw['affiliate relationship'];
    let existingAffiliateId: string | undefined;
    let affiliateDraft: ImportedAffiliateDraft | undefined;

    if (typeof raw.affiliateId === 'string' && raw.affiliateId.trim()) {
      existingAffiliateId = raw.affiliateId.trim().slice(0, 128);
    }
    if (rawAffiliateRel !== undefined && rawAffiliateRel !== null) {
      if (typeof rawAffiliateRel === 'string') {
        const trimmedRel = rawAffiliateRel.trim();
        if (trimmedRel) {
          existingAffiliateId = existingAffiliateId || trimmedRel.slice(0, 128);
        }
      } else if (isPlainRecord(rawAffiliateRel)) {
        const parsedAff = normalizeAffiliateRecommendation(
          rawAffiliateRel,
          `resources[${i}].affiliateRelationship`,
          itemErrors,
          unmappedFields,
        );
        if (parsedAff) affiliateDraft = parsedAff;
      } else {
        itemErrors.push(`resources[${i}].affiliateRelationship must be a string ID or affiliate object.`);
      }
    }

    if (itemErrors.length > 0) {
      errors.push({
        itemType: 'resource',
        index: i,
        slug: slug || rawSlug,
        message: itemErrors.join(' '),
      });
      continue;
    }

    const urlSet = new Set<string>();
    if (rawExtUrl) urlSet.add(rawExtUrl);
    if (affiliateDraft?.standardUrl) urlSet.add(affiliateDraft.standardUrl);

    resources.push({
      index: i,
      title,
      slug,
      summary,
      descriptionHtml,
      categorySlug: (rawCat || 'free-resources') as ResourceCategorySlug,
      subcategorySlug,
      resourceType,
      pricingTier,
      licenseSummary,
      externalUrl: rawExtUrl.slice(0, 1000),
      tags,
      relatedArticleSlugs,
      seoTitle: sanitizePlainText(String(raw.seoTitle || ''), 180),
      seoDescription: sanitizePlainText(
        String(raw.seoDescription ?? raw.metaDescription ?? ''),
        320,
      ),
      status: ArticleStatus.DRAFT,
      isFeatured: Boolean(raw.featured ?? raw.isFeatured),
      ...(existingAffiliateId ? { existingAffiliateId } : {}),
      ...(affiliateDraft ? { affiliateDraft } : {}),
      urlsToCheck: Array.from(urlSet),
      unmappedFields,
    });
  }

  return { articles, resources, errors, topLevelUnmappedFields };
}

/**
 * Enforces mandatory publish guardrails:
 * 1. Must have an approved hero image (media slot === 'hero' && approvalStatus === 'approved') with alt text.
 * 2. Must NOT have any flagged broken URL (non-200).
 * 3. Must NOT have any linked affiliate card with an empty/placeholder URL set to approved.
 */
export function validateArticlePublishEligibility(
  article: Pick<
    ArticleRecord,
    'id' | 'title' | 'coverImageUrl' | 'coverImageAlt' | 'flaggedBrokenUrls' | 'affiliateIds'
  >,
  articleMedia: Array<Pick<MediaRecord, 'articleId' | 'slot' | 'approvalStatus' | 'altText'>>,
  linkedAffiliates: Array<
    Pick<AffiliateLinkRecord, 'id' | 'merchantName' | 'productName' | 'affiliateUrl' | 'approvalStatus'>
  >,
): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];

  const approvedHeroMedia = articleMedia.find(
    (m) => m.articleId === article.id && m.slot === 'hero' && m.approvalStatus === 'approved',
  );
  const coverUrlOk = Boolean(article.coverImageUrl && isSafePublicHttpsUrl(article.coverImageUrl).ok);
  const coverAltOk = Boolean(article.coverImageAlt && article.coverImageAlt.trim().length > 0);

  if (!approvedHeroMedia || !coverUrlOk) {
    reasons.push('Lacks an approved 16:9 hero image.');
  }
  if (!coverAltOk) {
    reasons.push('Lacks descriptive alt text on the hero image.');
  }

  const brokenList: FlaggedUrlIssue[] = Array.isArray(article.flaggedBrokenUrls)
    ? article.flaggedBrokenUrls
    : [];
  if (brokenList.length > 0) {
    reasons.push(
      `Has ${brokenList.length} flagged non-200 URL(s) (e.g. ${brokenList[0].url}). Re-check URLs after fixing.`,
    );
  }

  const relevantIds = new Set(article.affiliateIds || []);
  for (const aff of linkedAffiliates) {
    if (!relevantIds.has(aff.id)) continue;
    if (aff.approvalStatus === 'approved' && isPlaceholderOrInvalidAffiliateUrl(aff.affiliateUrl)) {
      reasons.push(
        `Linked approved affiliate "${aff.merchantName} — ${aff.productName}" has an empty or invalid affiliate URL.`,
      );
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}
