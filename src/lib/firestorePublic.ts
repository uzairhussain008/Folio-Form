import { initializeApp, getApps } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  where,
  type DocumentData,
} from 'firebase/firestore';
import type {
  AffiliatePlacement,
  AffiliatePlatform,
  ArticleRecord,
  CategoryRecord,
  FaqItem,
  MediaApprovalStatus,
  MediaRecord,
  MediaSlot,
  PublicAffiliateRecommendation,
  PublicSitePayload,
  RedirectRecord,
  ResourceRecord,
  SiteSettingsRecord,
  SourceReference,
  SupportingImageItem,
} from './contentTypes.ts';
import { normalizeCategoryDescription } from './categoriesTaxonomy.ts';
import { isValidRealHttpsAffiliateUrl, mergeApprovedSupportingMedia } from './editorial.ts';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const publicDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

function mapSupportingImages(raw: unknown): SupportingImageItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry) => ({
      url: String(entry.url || ''),
      alt: String(entry.alt || ''),
      ...(entry.creditName ? { creditName: String(entry.creditName) } : {}),
      ...(entry.creditUrl ? { creditUrl: String(entry.creditUrl) } : {}),
      ...(entry.unsplashUrl ? { unsplashUrl: String(entry.unsplashUrl) } : {}),
      ...(typeof entry.width === 'number' ? { width: Number(entry.width) } : {}),
      ...(typeof entry.height === 'number' ? { height: Number(entry.height) } : {}),
    }))
    .filter((i) => i.url);
  return items.length > 0 ? items : undefined;
}

function mapFaqItems(raw: unknown): FaqItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry) => ({
      question: String(entry.question || '').trim(),
      answer: String(entry.answer || '').trim(),
    }))
    .filter((i) => i.question && i.answer);
  return items.length > 0 ? items : undefined;
}

function mapSourceReferences(raw: unknown): SourceReference[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry) => ({
      label: String(entry.label || '').trim(),
      url: String(entry.url || '').trim(),
      ...(entry.publisher ? { publisher: String(entry.publisher).trim() } : {}),
    }))
    .filter((i) => i.label && i.url);
  return items.length > 0 ? items : undefined;
}

function mapStringList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw.map(String).filter(Boolean);
  return items.length > 0 ? items : undefined;
}

export function mapSiteSettingsDoc(id: string, s: DocumentData): SiteSettingsRecord {
  const socialLinks =
    s.socialLinks && typeof s.socialLinks === 'object'
      ? (s.socialLinks as Record<string, unknown>)
      : {};
  return {
    id,
    brandName: String(s.brandName || ''),
    tagline: String(s.tagline || ''),
    description: String(s.description || ''),
    accentColor: String(s.accentColor || '#1B3B6F'),
    editorialEmail: String(s.editorialEmail || ''),
    ...(s.instagramUrl || socialLinks.instagram
      ? { instagramUrl: String(s.instagramUrl || socialLinks.instagram) }
      : {}),
    ...(s.pinterestUrl || socialLinks.pinterest
      ? { pinterestUrl: String(s.pinterestUrl || socialLinks.pinterest) }
      : {}),
    ...(s.behanceUrl || socialLinks.behance
      ? { behanceUrl: String(s.behanceUrl || socialLinks.behance) }
      : {}),
    heroHeadline: String(s.heroHeadline || ''),
    heroSubheadline: String(s.heroSubheadline || ''),
    adsEnabled: Boolean(s.adsEnabled),
    adInContentEnabled: s.adInContentEnabled !== false,
    adLowerArticleEnabled: s.adLowerArticleEnabled !== false,
    adDesktopRailEnabled: Boolean(s.adDesktopRailEnabled),
    adgetPromoEnabled: Boolean(s.adgetPromoEnabled),
    adgetPromoUrl: String(s.adgetPromoUrl || ''),
    adgetPromoHeadline: String(s.adgetPromoHeadline || ''),
    adgetPromoDescription: String(s.adgetPromoDescription || ''),
    adNetworkLabel: String(s.adNetworkLabel || ''),
    canonicalBaseUrl: String(s.canonicalBaseUrl || ''),
    seoTitleSuffix: String(s.seoTitleSuffix || ''),
    defaultOgImageUrl: String(s.defaultOgImageUrl || ''),
    googleSiteVerification: String(s.googleSiteVerification || ''),
    pinterestDomainVerify: String(s.pinterestDomainVerify || ''),
    gaMeasurementId: String(s.gaMeasurementId || ''),
    analyticsConsentRequired: s.analyticsConsentRequired !== false,
    robotsExtraRules: String(s.robotsExtraRules || ''),
    updatedAt: toIsoString(s.updatedAt),
  };
}

export function mapArticleDoc(id: string, data: DocumentData): ArticleRecord {
  const supportingImages = mapSupportingImages(data.supportingImages);
  const faqItems = mapFaqItems(data.faqItems);
  const sourceReferences = mapSourceReferences(data.sourceReferences);
  const secondaryKeywords = mapStringList(data.secondaryKeywords);
  const relatedTopics = mapStringList(data.relatedTopics);
  const pinterestKeywords = mapStringList(data.pinterestKeywords);
  const keyTakeaways = mapStringList(data.keyTakeaways);
  const relatedArticleSlugs = mapStringList(data.relatedArticleSlugs);
  const relatedResourceSlugs = mapStringList(data.relatedResourceSlugs);
  const affiliateIds = mapStringList(data.affiliateIds);

  return {
    id,
    title: String(data.title || ''),
    slug: String(data.slug || ''),
    subtitle: String(data.subtitle || ''),
    excerpt: String(data.excerpt || ''),
    ...(data.introduction ? { introduction: String(data.introduction) } : {}),
    bodyHtml: String(data.bodyHtml || ''),
    coverImageUrl: String(data.coverImageUrl || ''),
    coverImageAlt: String(data.coverImageAlt || ''),
    ...(data.coverImageCreditName ? { coverImageCreditName: String(data.coverImageCreditName) } : {}),
    ...(data.coverImageCreditUrl ? { coverImageCreditUrl: String(data.coverImageCreditUrl) } : {}),
    ...(data.coverImageUnsplashUrl ? { coverImageUnsplashUrl: String(data.coverImageUnsplashUrl) } : {}),
    ...(typeof data.coverImageWidth === 'number' && data.coverImageWidth > 0 ? { coverImageWidth: Number(data.coverImageWidth) } : {}),
    ...(typeof data.coverImageHeight === 'number' && data.coverImageHeight > 0 ? { coverImageHeight: Number(data.coverImageHeight) } : {}),
    ...(supportingImages ? { supportingImages } : {}),
    ...(data.pinterestImageUrl ? { pinterestImageUrl: String(data.pinterestImageUrl) } : {}),
    ...(data.pinterestImageAlt ? { pinterestImageAlt: String(data.pinterestImageAlt) } : {}),
    ...(data.pinterestImageCreditName ? { pinterestImageCreditName: String(data.pinterestImageCreditName) } : {}),
    ...(data.pinterestImageCreditUrl ? { pinterestImageCreditUrl: String(data.pinterestImageCreditUrl) } : {}),
    ...(data.pinterestImageUnsplashUrl ? { pinterestImageUnsplashUrl: String(data.pinterestImageUnsplashUrl) } : {}),
    ...(data.pinterestTitle ? { pinterestTitle: String(data.pinterestTitle) } : {}),
    ...(data.pinterestDescription ? { pinterestDescription: String(data.pinterestDescription) } : {}),
    ...(pinterestKeywords ? { pinterestKeywords } : {}),
    ...(data.pinterestOverlayText ? { pinterestOverlayText: String(data.pinterestOverlayText) } : {}),
    categorySlug: String(data.categorySlug || ''),
    subcategorySlug: data.subcategorySlug ? String(data.subcategorySlug) : null,
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    ...(data.focusKeyword ? { focusKeyword: String(data.focusKeyword) } : {}),
    ...(secondaryKeywords ? { secondaryKeywords } : {}),
    ...(relatedTopics ? { relatedTopics } : {}),
    authorId: String(data.authorId || ''),
    authorName: String(data.authorName || ''),
    ...(data.authorProfile ? { authorProfile: String(data.authorProfile) } : {}),
    status: (data.status || 'draft') as ArticleRecord['status'],
    isFeatured: Boolean(data.isFeatured),
    isEditorPick: Boolean(data.isEditorPick),
    readingTimeMinutes: Number(data.readingTimeMinutes || 1),
    seoTitle: String(data.seoTitle || ''),
    seoDescription: String(data.seoDescription || ''),
    ...(data.canonicalUrl ? { canonicalUrl: String(data.canonicalUrl) } : {}),
    ...(data.ogTitle ? { ogTitle: String(data.ogTitle) } : {}),
    ...(data.ogDescription ? { ogDescription: String(data.ogDescription) } : {}),
    ...(data.ogImage ? { ogImage: String(data.ogImage) } : {}),
    ...(data.quickAnswer ? { quickAnswer: String(data.quickAnswer) } : {}),
    ...(keyTakeaways ? { keyTakeaways } : {}),
    ...(faqItems ? { faqItems } : {}),
    ...(sourceReferences ? { sourceReferences } : {}),
    ...(relatedArticleSlugs ? { relatedArticleSlugs } : {}),
    ...(relatedResourceSlugs ? { relatedResourceSlugs } : {}),
    ...(affiliateIds ? { affiliateIds } : {}),
    ...(data.schemaType ? { schemaType: String(data.schemaType) as ArticleRecord['schemaType'] } : {}),
    ...(data.searchIntent ? { searchIntent: String(data.searchIntent) } : {}),
    ...(data.researchSummary ? { researchSummary: String(data.researchSummary) } : {}),
    ...(data.outlinePlan ? { outlinePlan: String(data.outlinePlan) } : {}),
    ...(data.editorialReviewNotes ? { editorialReviewNotes: String(data.editorialReviewNotes) } : {}),
    ...(typeof data.aiAssistedDraft === 'boolean' ? { aiAssistedDraft: data.aiAssistedDraft } : {}),
    ...(typeof data.showAdPlacements === 'boolean' ? { showAdPlacements: data.showAdPlacements } : {}),
    ...(Array.isArray(data.flaggedBrokenUrls)
      ? {
          flaggedBrokenUrls: data.flaggedBrokenUrls
            .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object' && entry.url))
            .map((entry) => ({
              url: String(entry.url),
              status: typeof entry.status === 'number' ? entry.status : null,
              ...(entry.error ? { error: String(entry.error) } : {}),
              ...(entry.checkedAt ? { checkedAt: String(entry.checkedAt) } : {}),
            })),
        }
      : {}),
    ...(Array.isArray(data.manuallyVerifiedUrls)
      ? {
          manuallyVerifiedUrls: data.manuallyVerifiedUrls
            .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object' && entry.url))
            .map((entry) => ({
              url: String(entry.url),
              note: String(entry.note || ''),
              verifiedDate: String(entry.verifiedDate || ''),
              ...(entry.verifiedBy ? { verifiedBy: String(entry.verifiedBy) } : {}),
            })),
        }
      : {}),
    ...(data.lastUrlCheckAt ? { lastUrlCheckAt: toIsoString(data.lastUrlCheckAt) } : {}),
    ...(data.unsplashSearchTerms && typeof data.unsplashSearchTerms === 'object'
      ? {
          unsplashSearchTerms: {
            hero: Array.isArray((data.unsplashSearchTerms as Record<string, unknown>).hero)
              ? ((data.unsplashSearchTerms as Record<string, unknown>).hero as unknown[]).map(String)
              : [],
            supporting: Array.isArray((data.unsplashSearchTerms as Record<string, unknown>).supporting)
              ? ((data.unsplashSearchTerms as Record<string, unknown>).supporting as unknown[]).map(String)
              : [],
            pinterest: Array.isArray((data.unsplashSearchTerms as Record<string, unknown>).pinterest)
              ? ((data.unsplashSearchTerms as Record<string, unknown>).pinterest as unknown[]).map(String)
              : [],
          },
        }
      : {}),
    publishedAt: data.publishedAt ? toIsoString(data.publishedAt) : null,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export function mapCategoryDoc(id: string, data: DocumentData): CategoryRecord {
  return {
    id,
    name: String(data.name || ''),
    slug: String(data.slug || ''),
    description: normalizeCategoryDescription(String(data.description || '')),
    parentId: data.parentId ? String(data.parentId) : null,
    parentSlug: data.parentSlug ? String(data.parentSlug) : null,
    sortOrder: Number(data.sortOrder || 0),
    isFeatured: Boolean(data.isFeatured),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export function mapResourceDoc(id: string, data: DocumentData): ResourceRecord {
  const tags = mapStringList(data.tags);
  const relatedArticleSlugs = mapStringList(data.relatedArticleSlugs);

  return {
    id,
    title: String(data.title || ''),
    slug: String(data.slug || ''),
    summary: String(data.summary || ''),
    descriptionHtml: String(data.descriptionHtml || ''),
    categorySlug: (data.categorySlug || 'free-resources') as ResourceRecord['categorySlug'],
    subcategorySlug: data.subcategorySlug ? String(data.subcategorySlug) : null,
    ...(data.resourceType ? { resourceType: String(data.resourceType) } : {}),
    pricingTier: (data.pricingTier || 'free') as ResourceRecord['pricingTier'],
    licenseSummary: String(data.licenseSummary || ''),
    externalUrl: String(data.externalUrl || ''),
    ...(data.affiliateId ? { affiliateId: String(data.affiliateId) } : {}),
    ...(tags ? { tags } : {}),
    ...(relatedArticleSlugs ? { relatedArticleSlugs } : {}),
    coverImageUrl: String(data.coverImageUrl || ''),
    coverImageAlt: String(data.coverImageAlt || ''),
    ...(data.coverImageCreditName ? { coverImageCreditName: String(data.coverImageCreditName) } : {}),
    ...(data.coverImageCreditUrl ? { coverImageCreditUrl: String(data.coverImageCreditUrl) } : {}),
    ...(data.coverImageUnsplashUrl ? { coverImageUnsplashUrl: String(data.coverImageUnsplashUrl) } : {}),
    ...(data.seoTitle ? { seoTitle: String(data.seoTitle) } : {}),
    ...(data.seoDescription ? { seoDescription: String(data.seoDescription) } : {}),
    status: (data.status || 'draft') as ResourceRecord['status'],
    isFeatured: Boolean(data.isFeatured),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export function mapPublicMediaDoc(id: string, data: DocumentData): MediaRecord {
  return {
    id,
    articleId: String(data.articleId || ''),
    slot: (data.slot || 'supporting') as MediaSlot,
    unsplashPhotoId: String(data.unsplashPhotoId || ''),
    imageUrl: String(data.imageUrl || ''),
    downloadLocation: String(data.downloadLocation || ''),
    photographerName: String(data.photographerName || ''),
    photographerUrl: String(data.photographerUrl || ''),
    unsplashPhotoUrl: String(data.unsplashPhotoUrl || ''),
    altText: String(data.altText || ''),
    width: Number(data.width || 0),
    height: Number(data.height || 0),
    aspectRatio: String(data.aspectRatio || '4:3'),
    approvalStatus: (data.approvalStatus || 'pending') as MediaApprovalStatus,
    downloadTriggered: Boolean(data.downloadTriggered),
    createdBy: String(data.createdBy || ''),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

const ALLOWED_AFFILIATE_PLATFORMS = new Set<AffiliatePlatform>([
  'Adobe',
  'Elementor',
  'Envato',
  'ClickBank',
  'Hostinger',
]);

const ALLOWED_AFFILIATE_PLACEMENTS = new Set<AffiliatePlacement>([
  'in-article',
  'sidebar',
  'comparison-box',
  'footer-resource',
]);

export function mapPublicAffiliateDoc(
  id: string,
  data: DocumentData,
): PublicAffiliateRecommendation | null {
  if (!id) return null;
  if ('approvalStatus' in data && data.approvalStatus !== 'approved') return null;

  const merchantName = String(data.merchant || data.merchantName || '').trim();
  const productName = String(data.productName || '').trim();
  const affiliateUrl = String(data.affiliateUrl || '').trim();
  const ctaText = String(data.ctaText || '').trim();
  const disclosureText = String(data.disclosure || data.disclosureText || '').trim();
  const rawPlatform = String(data.platform || '').trim() as AffiliatePlatform;
  const rawPlacement = String(data.placement || '').trim() as AffiliatePlacement;

  if (!merchantName || !productName || !ctaText || !disclosureText) return null;
  if (!ALLOWED_AFFILIATE_PLATFORMS.has(rawPlatform)) return null;
  if (!ALLOWED_AFFILIATE_PLACEMENTS.has(rawPlacement)) return null;
  if (!isValidRealHttpsAffiliateUrl(affiliateUrl)) return null;

  const linkedArticleIds = mapStringList(data.linkedArticleIds);

  return {
    id,
    platform: rawPlatform,
    merchantName,
    productName,
    productCategory: String(data.productCategory || rawPlatform),
    affiliateUrl,
    description: String(data.description || ''),
    ctaText,
    placement: rawPlacement,
    disclosureText,
    ...(linkedArticleIds ? { linkedArticleIds } : {}),
  };
}

export async function loadPublicSiteFromFirestore(): Promise<PublicSitePayload> {
  try {
    const [categoriesSnap, articlesSnap, resourcesSnap, settingsSnap, mediaSnap, publicAffiliatesSnap] =
      await Promise.all([
        getDocs(query(collection(publicDb, 'categories'), orderBy('sortOrder', 'asc'), limit(200))),
        getDocs(
          query(collection(publicDb, 'articles'), where('status', '==', 'published'), limit(200)),
        ),
        getDocs(
          query(collection(publicDb, 'resources'), where('status', '==', 'published'), limit(200)),
        ),
        getDoc(doc(publicDb, 'siteSettings', 'global')),
        getDocs(
          query(collection(publicDb, 'media'), where('approvalStatus', '==', 'approved'), limit(500)),
        ).catch(() => null),
        getDocs(query(collection(publicDb, 'publicAffiliates'), limit(200))).catch(() => null),
      ]);

    const approvedMedia = mediaSnap
      ? mediaSnap.docs.map((d) => mapPublicMediaDoc(d.id, d.data()))
      : [];

    const approvedAffiliates = publicAffiliatesSnap
      ? publicAffiliatesSnap.docs
          .map((d) => mapPublicAffiliateDoc(d.id, d.data()))
          .filter((item): item is PublicAffiliateRecommendation => Boolean(item))
      : [];

    const categories = categoriesSnap.docs.map((d) => mapCategoryDoc(d.id, d.data()));
    const articles = articlesSnap.docs
      .map((d) => {
        const mapped = mapArticleDoc(d.id, d.data());
        const supportingImages = mergeApprovedSupportingMedia(mapped, approvedMedia);
        return {
          ...mapped,
          ...(supportingImages.length > 0 ? { supportingImages } : { supportingImages: undefined }),
        };
      })
      .sort((a, b) => (b.publishedAt || b.updatedAt).localeCompare(a.publishedAt || a.updatedAt));
    const resources = resourcesSnap.docs.map((d) => mapResourceDoc(d.id, d.data()));

    const siteSettings = settingsSnap.exists()
      ? mapSiteSettingsDoc(settingsSnap.id, settingsSnap.data())
      : null;

    return {
      configured: true,
      databaseStatus: 'connected',
      siteSettings,
      categories,
      articles,
      resources,
      approvedAffiliates,
    };
  } catch (err) {
    console.error('Public Firestore load error:', err);
    return {
      configured: true,
      databaseStatus: 'error',
      databaseMessage: err instanceof Error ? err.message : 'Unable to query Firestore',
      siteSettings: null,
      categories: [],
      articles: [],
      resources: [],
      approvedAffiliates: [],
    };
  }
}

export async function loadActiveRedirectsFromFirestore(): Promise<RedirectRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(publicDb, 'redirects'), where('active', '==', true)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fromPath: String(data.fromPath || ''),
        toPath: String(data.toPath || ''),
        statusCode: (Number(data.statusCode) === 302 ? 302 : 301) as 301 | 302,
        active: Boolean(data.active),
      };
    });
  } catch {
    return [];
  }
}
