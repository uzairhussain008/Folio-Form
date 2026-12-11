import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebaseClient.ts';
import {
  mapArticleDoc,
  mapCategoryDoc,
  mapResourceDoc,
  mapSiteSettingsDoc,
} from './firestorePublic.ts';
import type {
  AdminUserRecord,
  AffiliateApprovalStatus,
  AffiliateLinkRecord,
  AffiliatePlacement,
  AffiliatePlatform,
  ArticleRecord,
  ArticleStatusValue,
  CategoryRecord,
  FaqItem,
  FlaggedUrlIssue,
  MediaApprovalStatus,
  MediaRecord,
  MediaSlot,
  RedirectRecord,
  ResourceCategorySlug,
  ResourceRecord,
  SiteSettingsRecord,
  SourceReference,
  SupportingImageItem,
  TagRecord,
  UnsplashCandidate,
  UnsplashSearchResultPayload,
} from './contentTypes.ts';
import type { BulkImportExecutionReport } from './bulkImport.ts';
import { addUnsplashUtmParams } from './unsplash.ts';
import { flattenTaxonomyToCategoryRecords } from './categoriesTaxonomy.ts';
import {
  buildSlugRedirectPaths,
  isValidRealHttpsAffiliateUrl,
  toPublicAffiliateProjection,
} from './editorial.ts';
import { INITIAL_LAUNCH_DRAFTS } from './initialLaunchDrafts.ts';
import {
  estimateReadingTimeMinutes,
  isSafeUrl,
  sanitizePlainText,
  sanitizeRichHtml,
  sanitizeSlug,
} from './sanitize.ts';
import { DEFAULT_SITE_CONFIG } from '../config/site.ts';

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 128);
  return cleaned || fallback;
}

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

function mapMediaDoc(id: string, data: DocumentData): MediaRecord {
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
    width: Number(data.width || 1),
    height: Number(data.height || 1),
    aspectRatio: String(data.aspectRatio || '16:9'),
    approvalStatus: (data.approvalStatus || 'pending') as MediaApprovalStatus,
    downloadTriggered: Boolean(data.downloadTriggered),
    createdBy: String(data.createdBy || ''),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export function mapAffiliateDoc(id: string, data: DocumentData): AffiliateLinkRecord {
  const validPlatforms: AffiliatePlatform[] = [
    'Adobe',
    'Elementor',
    'Envato',
    'ClickBank',
    'Hostinger',
  ];
  const rawPlatform = String(data.platform || 'Adobe') as AffiliatePlatform;
  const platform = validPlatforms.includes(rawPlatform) ? rawPlatform : 'Adobe';

  const validStatuses: AffiliateApprovalStatus[] = ['pending', 'approved', 'paused', 'rejected'];
  const rawStatus = String(data.approvalStatus || 'pending') as AffiliateApprovalStatus;
  const approvalStatus = validStatuses.includes(rawStatus) ? rawStatus : 'pending';

  const validPlacements: AffiliatePlacement[] = [
    'in-article',
    'sidebar',
    'comparison-box',
    'footer-resource',
  ];
  const rawPlacement = String(data.placement || 'in-article') as AffiliatePlacement;
  const placement = validPlacements.includes(rawPlacement) ? rawPlacement : 'in-article';

  return {
    id,
    platform,
    merchantName: String(data.merchantName || data.partnerName || ''),
    productName: String(data.productName || data.publicLabel || ''),
    productCategory: String(data.productCategory || ''),
    standardUrl: String(data.standardUrl || ''),
    affiliateUrl: String(data.affiliateUrl || data.destinationUrl || ''),
    description: String(data.description || ''),
    ctaText: String(data.ctaText || 'Explore Partner'),
    placement,
    disclosureText: String(data.disclosureText || ''),
    approvalStatus,
    lastVerifiedDate: String(data.lastVerifiedDate || ''),
    notes: String(data.notes || data.internalNotes || ''),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export async function verifyCurrentUserAdminAccess(): Promise<{
  isAdmin: boolean;
  role: 'owner' | 'editor' | null;
  hasDeployHook?: boolean;
  reason?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { isAdmin: false, role: null, reason: 'Not signed in' };
  }

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/admin/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (res.ok) {
      const data = (await res.json()) as {
        isAdmin: boolean;
        role: 'owner' | 'editor' | null;
        bootstrapOwner?: boolean;
        hasDeployHook?: boolean;
      };
      if (data.isAdmin && data.bootstrapOwner) {
        const adminRef = doc(db, 'adminUsers', user.uid);
        const existingSnap = await getDoc(adminRef);
        if (!existingSnap.exists()) {
          await setDoc(adminRef, {
            uid: user.uid,
            email: sanitizePlainText(user.email || '', 160),
            role: 'owner',
            displayName: sanitizePlainText(user.displayName || 'Editorial Owner', 120),
            active: true,
            createdAt: serverTimestamp(),
          });
        }
      }
      if (data.isAdmin) {
        return {
          isAdmin: true,
          role: data.role || 'owner',
          hasDeployHook: Boolean(data.hasDeployHook),
        };
      }
    }
  } catch {
    // Fallback to direct Firestore lookup
  }

  try {
    const adminSnap = await getDoc(doc(db, 'adminUsers', user.uid));
    if (adminSnap.exists()) {
      const d = adminSnap.data() as AdminUserRecord;
      if (d.active) {
        return { isAdmin: true, role: d.role };
      }
    }
    return {
      isAdmin: false,
      role: null,
      reason: 'This Google account is not on the authorized adminUsers list.',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `adminUsers/${user.uid}`);
  }
}

export async function fetchAllAdminArticles(): Promise<ArticleRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];

  try {
    const snap = await getDocs(collection(db, 'articles'));
    return snap.docs
      .map((d) => mapArticleDoc(d.id, d.data()))
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  } catch {
    try {
      const [ownSnap, pubSnap] = await Promise.all([
        getDocs(query(collection(db, 'articles'), where('authorId', '==', user.uid))),
        getDocs(query(collection(db, 'articles'), where('status', '==', 'published'))),
      ]);
      const byId = new Map<string, ArticleRecord>();
      ownSnap.docs.forEach((d) => byId.set(d.id, mapArticleDoc(d.id, d.data())));
      pubSnap.docs.forEach((d) => byId.set(d.id, mapArticleDoc(d.id, d.data())));
      return Array.from(byId.values()).sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'articles');
    }
  }
}

export async function fetchAdminCategories(): Promise<CategoryRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), orderBy('sortOrder', 'asc')));
    return snap.docs.map((d) => mapCategoryDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function seedSection4CategoriesToFirestore(): Promise<number> {
  const records = flattenTaxonomyToCategoryRecords();
  const batch = writeBatch(db);
  try {
    for (const cat of records) {
      const ref = doc(db, 'categories', cat.id);
      batch.set(ref, {
        name: sanitizePlainText(cat.name, 100),
        slug: sanitizeSlug(cat.slug),
        description: sanitizePlainText(cat.description, 500),
        parentId: cat.parentId,
        parentSlug: cat.parentSlug,
        sortOrder: Number(cat.sortOrder),
        isFeatured: Boolean(cat.isFeatured),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return records.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

export interface UpsertCategoryInput {
  id?: string;
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  parentSlug: string | null;
  sortOrder: number;
  isFeatured: boolean;
}

export async function saveCategoryToFirestore(input: UpsertCategoryInput): Promise<void> {
  const cleanSlug = sanitizeSlug(input.slug || input.name);
  if (cleanSlug.length < 2) {
    throw new Error('Category slug must be at least 2 alphanumeric characters.');
  }
  const cleanName = sanitizePlainText(input.name, 100);
  if (cleanName.length < 2) {
    throw new Error('Category name must be at least 2 characters.');
  }
  const docId = input.id || sanitizeId(`cat-${cleanSlug}`);
  const ref = doc(db, 'categories', docId);

  try {
    if (input.id) {
      await updateDoc(ref, {
        name: cleanName,
        slug: cleanSlug,
        description: sanitizePlainText(input.description, 500),
        parentId: input.parentId || null,
        parentSlug: input.parentSlug ? sanitizeSlug(input.parentSlug) : null,
        sortOrder: Math.max(0, Math.min(10000, Number(input.sortOrder) || 0)),
        isFeatured: Boolean(input.isFeatured),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        name: cleanName,
        slug: cleanSlug,
        description: sanitizePlainText(input.description, 500),
        parentId: input.parentId || null,
        parentSlug: input.parentSlug ? sanitizeSlug(input.parentSlug) : null,
        sortOrder: Math.max(0, Math.min(10000, Number(input.sortOrder) || 0)),
        isFeatured: Boolean(input.isFeatured),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, `categories/${docId}`);
  }
}

export async function deleteCategoryFromFirestore(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export interface UpsertArticleInput {
  id?: string;
  createWithId?: string;
  title: string;
  slug: string;
  subtitle: string;
  excerpt: string;
  introduction?: string;
  bodyHtml: string;
  coverImageUrl: string;
  coverImageAlt: string;
  coverImageCreditName?: string;
  coverImageCreditUrl?: string;
  coverImageUnsplashUrl?: string;
  coverImageWidth?: number;
  coverImageHeight?: number;
  supportingImages?: SupportingImageItem[];
  pinterestImageUrl?: string;
  pinterestImageAlt?: string;
  pinterestImageCreditName?: string;
  pinterestImageCreditUrl?: string;
  pinterestImageUnsplashUrl?: string;
  pinterestTitle?: string;
  pinterestDescription?: string;
  pinterestKeywords?: string[];
  pinterestOverlayText?: string;
  categorySlug: string;
  subcategorySlug: string | null;
  tags: string[];
  focusKeyword?: string;
  secondaryKeywords?: string[];
  relatedTopics?: string[];
  authorName: string;
  authorProfile?: string;
  status: ArticleStatusValue;
  isFeatured: boolean;
  isEditorPick: boolean;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  quickAnswer?: string;
  keyTakeaways?: string[];
  faqItems?: FaqItem[];
  sourceReferences?: SourceReference[];
  relatedArticleSlugs?: string[];
  relatedResourceSlugs?: string[];
  affiliateIds?: string[];
  schemaType?: 'Article' | 'BlogPosting' | 'HowTo' | 'FAQPage' | 'Review';
  searchIntent?: string;
  researchSummary?: string;
  outlinePlan?: string;
  editorialReviewNotes?: string;
  aiAssistedDraft?: boolean;
  showAdPlacements?: boolean;
  existingPublishedAt?: string | null;
  previousSlug?: string;
}

export async function saveArticleToFirestore(input: UpsertArticleInput): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const cleanTitle = sanitizePlainText(input.title, 180);
  const cleanSlug = sanitizeSlug(input.slug || input.title);
  const cleanExcerpt = sanitizePlainText(input.excerpt, 500);
  const cleanBody = sanitizeRichHtml(input.bodyHtml).slice(0, 120000);

  if (cleanTitle.length < 3) throw new Error('Title must be at least 3 characters.');
  if (cleanSlug.length < 2) throw new Error('Slug must be at least 2 characters.');
  if (cleanExcerpt.length < 10) throw new Error('Excerpt must be at least 10 characters.');
  if (cleanBody.length < 10) throw new Error('Article body must be at least 10 characters.');

  const docId =
    input.id ||
    (input.createWithId ? sanitizeId(input.createWithId) : '') ||
    sanitizeId(`art-${Date.now()}-${cleanSlug}`);

  // Enforce unique slug across all articles
  try {
    const duplicateSnap = await getDocs(
      query(collection(db, 'articles'), where('slug', '==', cleanSlug)),
    );
    const conflict = duplicateSnap.docs.find((d) => d.id !== docId);
    if (conflict) {
      throw new Error(
        `Slug "/blog/${cleanSlug}" is already assigned to another article ("${String(conflict.data().title || conflict.id)}"). Choose a unique slug.`,
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already assigned')) {
      throw err;
    }
    // If scoped editor cannot list all drafts with where(slug), proceed safely
  }

  const cleanCoverUrl = isSafeUrl(input.coverImageUrl) ? input.coverImageUrl.slice(0, 1000) : '';
  const cleanTags = input.tags.map((t) => sanitizePlainText(t, 60)).filter(Boolean).slice(0, 10);
  const cleanSecondaryKeywords = (input.secondaryKeywords || [])
    .map((k) => sanitizePlainText(k, 80))
    .filter(Boolean)
    .slice(0, 10);
  const cleanRelatedTopics = (input.relatedTopics || [])
    .map((k) => sanitizePlainText(k, 80))
    .filter(Boolean)
    .slice(0, 10);
  const cleanPinterestKeywords = (input.pinterestKeywords || [])
    .map((k) => sanitizePlainText(k, 60))
    .filter(Boolean)
    .slice(0, 10);
  const cleanTakeaways = (input.keyTakeaways || [])
    .map((k) => sanitizePlainText(k, 400))
    .filter(Boolean)
    .slice(0, 8);
  const cleanFaqs = (input.faqItems || [])
    .map((f) => ({
      question: sanitizePlainText(f.question, 300),
      answer: sanitizePlainText(f.answer, 1500),
    }))
    .filter((f) => f.question && f.answer)
    .slice(0, 12);
  const cleanSourceRefs = (input.sourceReferences || [])
    .map((r) => ({
      label: sanitizePlainText(r.label, 200),
      url: isSafeUrl(r.url) ? r.url.trim().slice(0, 1000) : '',
      ...(r.publisher ? { publisher: sanitizePlainText(r.publisher, 120) } : {}),
    }))
    .filter((r) => r.label && r.url && r.url.length >= 8)
    .slice(0, 10);
  const cleanSupporting = (input.supportingImages || [])
    .filter((s) => s.url && isSafeUrl(s.url))
    .slice(0, 6)
    .map((s) => ({
      url: s.url.slice(0, 1000),
      alt: sanitizePlainText(s.alt || 'Editorial image', 240),
      ...(s.creditName ? { creditName: sanitizePlainText(s.creditName, 140) } : {}),
      ...(s.creditUrl && isSafeUrl(s.creditUrl)
        ? { creditUrl: addUnsplashUtmParams(s.creditUrl).slice(0, 1000) }
        : {}),
      ...(s.unsplashUrl && isSafeUrl(s.unsplashUrl)
        ? { unsplashUrl: addUnsplashUtmParams(s.unsplashUrl).slice(0, 1000) }
        : {}),
      ...(typeof s.width === 'number' && s.width > 0 ? { width: Math.round(s.width) } : {}),
      ...(typeof s.height === 'number' && s.height > 0 ? { height: Math.round(s.height) } : {}),
    }));
  const cleanRelatedArticles = (input.relatedArticleSlugs || [])
    .map((s) => sanitizeSlug(s))
    .filter((s) => s && s !== cleanSlug)
    .slice(0, 6);
  const cleanRelatedResources = (input.relatedResourceSlugs || [])
    .map((s) => sanitizeSlug(s))
    .filter(Boolean)
    .slice(0, 6);
  const cleanAffiliateIds = (input.affiliateIds || [])
    .map((id) => sanitizeId(id))
    .filter(Boolean)
    .slice(0, 4);

  const cleanExistingPublishedAt =
    typeof input.existingPublishedAt === 'string'
      ? input.existingPublishedAt.trim().slice(0, 40)
      : '';
  const publishedAtValue =
    input.status === 'published'
      ? cleanExistingPublishedAt || new Date().toISOString()
      : null;

  const cleanCategorySlug = sanitizeSlug(input.categorySlug || 'inspiration');
  const cleanSubcategorySlug = input.subcategorySlug ? sanitizeSlug(input.subcategorySlug) : '';
  const cleanAuthorName =
    sanitizePlainText(input.authorName, 120) ||
    sanitizePlainText(user.displayName || '', 120) ||
    'Editorial Desk';

  const cleanCoverWidth =
    typeof input.coverImageWidth === 'number' && input.coverImageWidth > 0
      ? Math.min(20000, Math.round(input.coverImageWidth))
      : 0;
  const cleanCoverHeight =
    typeof input.coverImageHeight === 'number' && input.coverImageHeight > 0
      ? Math.min(20000, Math.round(input.coverImageHeight))
      : 0;

  const basePayload: Record<string, unknown> = {
    title: cleanTitle,
    slug: cleanSlug,
    subtitle: sanitizePlainText(input.subtitle, 260),
    excerpt: cleanExcerpt,
    introduction: sanitizePlainText(input.introduction || '', 2000),
    bodyHtml: cleanBody,
    coverImageUrl: cleanCoverUrl,
    coverImageAlt: sanitizePlainText(input.coverImageAlt, 240),
    coverImageCreditName: sanitizePlainText(input.coverImageCreditName || '', 140),
    coverImageCreditUrl: isSafeUrl(input.coverImageCreditUrl || '')
      ? addUnsplashUtmParams(input.coverImageCreditUrl || '').slice(0, 1000)
      : '',
    coverImageUnsplashUrl: isSafeUrl(input.coverImageUnsplashUrl || '')
      ? addUnsplashUtmParams(input.coverImageUnsplashUrl || '').slice(0, 1000)
      : '',
    coverImageWidth: cleanCoverWidth,
    coverImageHeight: cleanCoverHeight,
    supportingImages: cleanSupporting,
    pinterestImageUrl: isSafeUrl(input.pinterestImageUrl || '')
      ? (input.pinterestImageUrl || '').slice(0, 1000)
      : '',
    pinterestImageAlt: sanitizePlainText(input.pinterestImageAlt || '', 240),
    pinterestImageCreditName: sanitizePlainText(input.pinterestImageCreditName || '', 140),
    pinterestImageCreditUrl: isSafeUrl(input.pinterestImageCreditUrl || '')
      ? addUnsplashUtmParams(input.pinterestImageCreditUrl || '').slice(0, 1000)
      : '',
    pinterestImageUnsplashUrl: isSafeUrl(input.pinterestImageUnsplashUrl || '')
      ? addUnsplashUtmParams(input.pinterestImageUnsplashUrl || '').slice(0, 1000)
      : '',
    pinterestTitle: sanitizePlainText(input.pinterestTitle || '', 140),
    pinterestDescription: sanitizePlainText(input.pinterestDescription || '', 500),
    pinterestKeywords: cleanPinterestKeywords,
    pinterestOverlayText: sanitizePlainText(input.pinterestOverlayText || '', 160),
    categorySlug: cleanCategorySlug.length >= 2 ? cleanCategorySlug : 'inspiration',
    subcategorySlug: cleanSubcategorySlug.length >= 2 ? cleanSubcategorySlug : null,
    tags: cleanTags,
    focusKeyword: sanitizePlainText(input.focusKeyword || '', 140),
    secondaryKeywords: cleanSecondaryKeywords,
    relatedTopics: cleanRelatedTopics,
    authorName: cleanAuthorName,
    authorProfile: sanitizePlainText(input.authorProfile || '', 320),
    status: input.status,
    isFeatured: Boolean(input.isFeatured),
    isEditorPick: Boolean(input.isEditorPick),
    readingTimeMinutes: Math.min(
      180,
      Math.max(1, estimateReadingTimeMinutes(`${input.introduction || ''} ${cleanBody}`)),
    ),
    seoTitle: sanitizePlainText(input.seoTitle, 180),
    seoDescription: sanitizePlainText(input.seoDescription, 320),
    canonicalUrl: isSafeUrl(input.canonicalUrl || '') ? (input.canonicalUrl || '').slice(0, 500) : '',
    ogTitle: sanitizePlainText(input.ogTitle || '', 180),
    ogDescription: sanitizePlainText(input.ogDescription || '', 320),
    ogImage: isSafeUrl(input.ogImage || '') ? (input.ogImage || '').slice(0, 1000) : '',
    quickAnswer: sanitizePlainText(input.quickAnswer || '', 1000),
    keyTakeaways: cleanTakeaways,
    faqItems: cleanFaqs,
    sourceReferences: cleanSourceRefs,
    relatedArticleSlugs: cleanRelatedArticles,
    relatedResourceSlugs: cleanRelatedResources,
    affiliateIds: cleanAffiliateIds,
    schemaType: input.schemaType || 'Article',
    searchIntent: sanitizePlainText(input.searchIntent || '', 140),
    researchSummary: sanitizePlainText(input.researchSummary || '', 2000),
    outlinePlan: sanitizePlainText(input.outlinePlan || '', 4000),
    editorialReviewNotes: sanitizePlainText(input.editorialReviewNotes || '', 2000),
    aiAssistedDraft: Boolean(input.aiAssistedDraft),
    showAdPlacements: input.showAdPlacements !== false,
    publishedAt: publishedAtValue,
    updatedAt: serverTimestamp(),
  };

  const ref = doc(db, 'articles', docId);

  try {
    if (input.id) {
      const existingSnap = await getDoc(ref);
      const oldSlug = existingSnap.exists()
        ? String(existingSnap.data().slug || '')
        : input.previousSlug || '';
      const previousAffiliateIds = existingSnap.exists() && Array.isArray(existingSnap.data().affiliateIds)
        ? existingSnap.data().affiliateIds.map(String)
        : [];
      const redirPaths = buildSlugRedirectPaths(oldSlug, cleanSlug);

      await updateDoc(ref, basePayload);
      await syncPublicAffiliateLinksForArticleChange([...previousAffiliateIds, ...cleanAffiliateIds]);

      // Safely create automatic 301 redirect in Firestore if the article slug changed
      if (redirPaths) {
        const redirId = sanitizeId(`redir-slug-${sanitizeSlug(oldSlug)}-${Date.now()}`);
        await setDoc(doc(db, 'redirects', redirId), {
          fromPath: redirPaths.fromPath,
          toPath: redirPaths.toPath,
          statusCode: 301,
          active: true,
          createdAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, {
        ...basePayload,
        authorId: user.uid,
        createdAt: serverTimestamp(),
      });
      await syncPublicAffiliateLinksForArticleChange(cleanAffiliateIds);
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, `articles/${docId}`);
  }
}

export async function updateArticleStatusInFirestore(
  article: ArticleRecord,
  nextStatus: ArticleStatusValue,
): Promise<void> {
  const ref = doc(db, 'articles', article.id);
  const existingPublishedAt =
    typeof article.publishedAt === 'string' ? article.publishedAt.trim().slice(0, 40) : '';
  try {
    await updateDoc(ref, {
      status: nextStatus,
      publishedAt:
        nextStatus === 'published'
          ? existingPublishedAt || new Date().toISOString()
          : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `articles/${article.id}`);
  }
}

export async function deleteArticleFromFirestore(articleId: string): Promise<void> {
  try {
    const artRef = doc(db, 'articles', articleId);
    const snap = await getDoc(artRef).catch(() => null);
    const prevAffiliateIds =
      snap && snap.exists() && Array.isArray(snap.data().affiliateIds)
        ? snap.data().affiliateIds.map(String)
        : [];
    await deleteDoc(artRef);
    await syncPublicAffiliateLinksForArticleChange(prevAffiliateIds);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `articles/${articleId}`);
  }
}

export async function seedInitialLaunchDraftsToFirestore(): Promise<{
  createdCount: number;
  existingCount: number;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  let createdCount = 0;
  let existingCount = 0;

  for (const item of INITIAL_LAUNCH_DRAFTS) {
    const existingRef = doc(db, 'articles', item.fixedDocId);
    const snap = await getDoc(existingRef);
    if (snap.exists()) {
      existingCount += 1;
      continue;
    }

    await saveArticleToFirestore({
      ...item.payload,
      createWithId: item.fixedDocId,
      authorName: item.payload.authorName,
      status: 'draft',
    });
    createdCount += 1;
  }

  return { createdCount, existingCount };
}

// --- Tag Management ---
export async function fetchAdminTags(): Promise<TagRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'tags'));
    return snap.docs
      .map((d) => ({
        id: d.id,
        name: String(d.data().name || ''),
        slug: String(d.data().slug || ''),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tags');
  }
}

export async function saveTagToFirestore(name: string): Promise<TagRecord> {
  const cleanName = sanitizePlainText(name, 60);
  const cleanSlug = sanitizeSlug(cleanName).slice(0, 80);
  if (!cleanName || !cleanSlug) {
    throw new Error('Enter a valid tag name.');
  }
  const tagId = sanitizeId(`tag-${cleanSlug}`);
  try {
    await setDoc(doc(db, 'tags', tagId), {
      name: cleanName,
      slug: cleanSlug,
      createdAt: serverTimestamp(),
    });
    return { id: tagId, name: cleanName, slug: cleanSlug };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tags/${tagId}`);
  }
}

export async function deleteTagFromFirestore(tagId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tags', tagId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tags/${tagId}`);
  }
}

// --- Resources CRUD ---
export async function fetchAllAdminResources(): Promise<ResourceRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'resources'));
    return snap.docs
      .map((d) => mapResourceDoc(d.id, d.data()))
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'resources');
  }
}

export interface UpsertResourceInput {
  id?: string;
  title: string;
  slug: string;
  summary: string;
  descriptionHtml: string;
  categorySlug: ResourceCategorySlug;
  subcategorySlug: string | null;
  resourceType?: string;
  pricingTier: 'free' | 'premium';
  licenseSummary: string;
  externalUrl: string;
  affiliateId?: string;
  tags?: string[];
  relatedArticleSlugs?: string[];
  coverImageUrl: string;
  coverImageAlt: string;
  coverImageCreditName?: string;
  coverImageCreditUrl?: string;
  coverImageUnsplashUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  status: ArticleStatusValue;
  isFeatured: boolean;
}

export async function saveResourceToFirestore(input: UpsertResourceInput): Promise<string> {
  const cleanTitle = sanitizePlainText(input.title, 180);
  const cleanSlug = sanitizeSlug(input.slug || input.title);
  const cleanSummary = sanitizePlainText(input.summary, 400);
  if (cleanTitle.length < 2) throw new Error('Resource title must be at least 2 characters.');
  if (cleanSlug.length < 2) throw new Error('Resource slug must be at least 2 characters.');
  if (cleanSummary.length < 5) throw new Error('Resource summary must be at least 5 characters.');

  const docId = input.id || sanitizeId(`res-${Date.now()}-${cleanSlug}`);

  // Duplicate slug check
  const dupSnap = await getDocs(query(collection(db, 'resources'), where('slug', '==', cleanSlug)));
  const conflict = dupSnap.docs.find((d) => d.id !== docId);
  if (conflict) {
    throw new Error(`Slug "/resources/${cleanSlug}" already exists on another resource.`);
  }

  const payload: Record<string, unknown> = {
    title: cleanTitle,
    slug: cleanSlug,
    summary: cleanSummary,
    descriptionHtml: sanitizeRichHtml(input.descriptionHtml).slice(0, 50000),
    categorySlug: input.categorySlug,
    subcategorySlug: input.subcategorySlug ? sanitizeSlug(input.subcategorySlug) : null,
    resourceType: sanitizePlainText(input.resourceType || '', 80),
    pricingTier: input.pricingTier,
    licenseSummary: sanitizePlainText(input.licenseSummary || 'See official license', 160),
    externalUrl: isSafeUrl(input.externalUrl) ? input.externalUrl.slice(0, 1000) : '',
    affiliateId: input.affiliateId ? sanitizeId(input.affiliateId) : '',
    tags: (input.tags || []).map((t) => sanitizePlainText(t, 60)).filter(Boolean).slice(0, 10),
    relatedArticleSlugs: (input.relatedArticleSlugs || [])
      .map((s) => sanitizeSlug(s))
      .filter(Boolean)
      .slice(0, 6),
    coverImageUrl: isSafeUrl(input.coverImageUrl) ? input.coverImageUrl.slice(0, 1000) : '',
    coverImageAlt: sanitizePlainText(input.coverImageAlt || cleanTitle, 240),
    coverImageCreditName: sanitizePlainText(input.coverImageCreditName || '', 140),
    coverImageCreditUrl: isSafeUrl(input.coverImageCreditUrl || '')
      ? addUnsplashUtmParams(input.coverImageCreditUrl || '').slice(0, 1000)
      : '',
    coverImageUnsplashUrl: isSafeUrl(input.coverImageUnsplashUrl || '')
      ? addUnsplashUtmParams(input.coverImageUnsplashUrl || '').slice(0, 1000)
      : '',
    seoTitle: sanitizePlainText(input.seoTitle || '', 180),
    seoDescription: sanitizePlainText(input.seoDescription || '', 320),
    status: input.status,
    isFeatured: Boolean(input.isFeatured),
    updatedAt: serverTimestamp(),
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, 'resources', docId), payload);
    } else {
      await setDoc(doc(db, 'resources', docId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, `resources/${docId}`);
  }
}

export async function updateResourceStatusInFirestore(
  resourceId: string,
  nextStatus: ArticleStatusValue,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'resources', resourceId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `resources/${resourceId}`);
  }
}

export async function deleteResourceFromFirestore(resourceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'resources', resourceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `resources/${resourceId}`);
  }
}

// --- Affiliate Manager CRUD ---
export async function fetchAllAffiliateLinks(): Promise<AffiliateLinkRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'affiliateLinks'));
    return snap.docs
      .map((d) => mapAffiliateDoc(d.id, d.data()))
      .sort((a, b) => a.platform.localeCompare(b.platform) || a.productName.localeCompare(b.productName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'affiliateLinks');
  }
}

export interface UpsertAffiliateInput {
  id?: string;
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

async function collectLinkedArticleIdsForAffiliate(affiliateId: string): Promise<string[]> {
  const cleanAffId = sanitizeId(affiliateId, '');
  if (!cleanAffId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'articles'), where('affiliateIds', 'array-contains', cleanAffId)),
    );
    return snap.docs.map((d) => d.id).slice(0, 100);
  } catch {
    const user = auth.currentUser;
    if (!user) return [];
    const [pubSnap, ownSnap] = await Promise.all([
      getDocs(query(collection(db, 'articles'), where('status', '==', 'published'))).catch(() => null),
      getDocs(query(collection(db, 'articles'), where('authorId', '==', user.uid))).catch(() => null),
    ]);
    const ids = new Set<string>();
    pubSnap?.docs.forEach((d) => {
      const affs = d.data().affiliateIds;
      if (Array.isArray(affs) && affs.includes(cleanAffId)) ids.add(d.id);
    });
    ownSnap?.docs.forEach((d) => {
      const affs = d.data().affiliateIds;
      if (Array.isArray(affs) && affs.includes(cleanAffId)) ids.add(d.id);
    });
    return Array.from(ids).slice(0, 100);
  }
}

async function syncPublicAffiliateLinksForArticleChange(affiliateIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(affiliateIds.map((id) => sanitizeId(id, '')).filter(Boolean)));
  for (const affId of uniqueIds) {
    try {
      const pubRef = doc(db, 'publicAffiliates', affId);
      const pubSnap = await getDoc(pubRef);
      if (!pubSnap.exists()) continue;
      const linkedArticleIds = await collectLinkedArticleIdsForAffiliate(affId);
      await updateDoc(pubRef, { linkedArticleIds });
    } catch {
      // Non-fatal if projection doc does not exist or rules disallow
    }
  }
}

export async function saveAffiliateLinkToFirestore(input: UpsertAffiliateInput): Promise<string> {
  const merchantName = sanitizePlainText(input.merchantName, 140);
  const productName = sanitizePlainText(input.productName, 160);
  const affiliateUrl = sanitizePlainText(input.affiliateUrl, 1000);
  if (!merchantName || !productName) {
    throw new Error('Merchant name and product name are required.');
  }
  if (input.approvalStatus === 'approved' && !isValidRealHttpsAffiliateUrl(affiliateUrl)) {
    throw new Error(
      `Cannot approve "${merchantName} — ${productName}" unless the affiliate URL is a valid public https:// URL (not empty or a placeholder).`,
    );
  }

  const docId =
    input.id ||
    sanitizeId(`aff-${sanitizeSlug(input.platform)}-${sanitizeSlug(productName)}-${Date.now()}`);

  const cleanDescription = sanitizePlainText(input.description, 500);
  const cleanCtaText = sanitizePlainText(input.ctaText || `Explore ${productName}`, 80) || `Explore ${productName}`;
  const cleanDisclosureText =
    sanitizePlainText(
      input.disclosureText ||
        'Editorial affiliate partner link. Folio & Form earns commissions on qualifying referrals.',
      400,
    ) || 'Editorial affiliate partner link. Folio & Form earns commissions on qualifying referrals.';
  const cleanLastVerifiedDate = sanitizePlainText(input.lastVerifiedDate, 40);

  const payload = {
    platform: input.platform,
    merchantName,
    productName,
    productCategory: sanitizePlainText(input.productCategory, 120),
    standardUrl: isSafeUrl(input.standardUrl) ? input.standardUrl.slice(0, 1000) : '',
    affiliateUrl,
    description: cleanDescription,
    ctaText: cleanCtaText,
    placement: input.placement,
    disclosureText: cleanDisclosureText,
    approvalStatus: input.approvalStatus,
    lastVerifiedDate: cleanLastVerifiedDate,
    notes: sanitizePlainText(input.notes, 2000),
    updatedAt: serverTimestamp(),
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, 'affiliateLinks', docId), payload);
    } else {
      await setDoc(doc(db, 'affiliateLinks', docId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    const pubRef = doc(db, 'publicAffiliates', docId);
    if (input.approvalStatus === 'approved') {
      const linkedArticleIds = await collectLinkedArticleIdsForAffiliate(docId);
      const projection = toPublicAffiliateProjection(
        {
          id: docId,
          platform: input.platform,
          merchantName,
          productName,
          productCategory: payload.productCategory,
          standardUrl: payload.standardUrl,
          affiliateUrl,
          description: cleanDescription,
          ctaText: cleanCtaText,
          placement: input.placement,
          disclosureText: cleanDisclosureText,
          approvalStatus: input.approvalStatus,
          lastVerifiedDate: cleanLastVerifiedDate,
        },
        linkedArticleIds,
      );
      if (projection) {
        await setDoc(pubRef, projection);
      } else {
        await deleteDoc(pubRef);
      }
    } else {
      await deleteDoc(pubRef);
    }

    return docId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, `affiliateLinks/${docId}`);
  }
}

export async function deleteAffiliateLinkFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'affiliateLinks', id));
    await deleteDoc(doc(db, 'publicAffiliates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `affiliateLinks/${id}`);
  }
}

export async function seedDefaultAffiliatePlaceholdersToFirestore(): Promise<number> {
  const presets: Array<{ docId: string; data: UpsertAffiliateInput }> = [
    {
      docId: 'preset-adobe-creative-cloud',
      data: {
        platform: 'Adobe',
        merchantName: 'Adobe',
        productName: 'Adobe Creative Cloud All Apps',
        productCategory: 'Design Software',
        standardUrl: 'https://www.adobe.com/creativecloud.html',
        affiliateUrl: '[INSERT ADOBE AFFILIATE LINK]',
        description:
          'Industry-standard desktop applications for vector logo precision, layout systems, and photo retouching.',
        ctaText: 'View Adobe Plans',
        placement: 'in-article',
        disclosureText:
          'Affiliate disclosure: Folio & Form may earn a referral fee if you subscribe through our partner link.',
        approvalStatus: 'pending',
        lastVerifiedDate: '',
        notes: 'Replace [INSERT ADOBE AFFILIATE LINK] with your approved partner URL before changing status to approved.',
      },
    },
    {
      docId: 'preset-elementor-pro',
      data: {
        platform: 'Elementor',
        merchantName: 'Elementor',
        productName: 'Elementor Website Builder',
        productCategory: 'WordPress & Portfolio Builders',
        standardUrl: 'https://elementor.com/',
        affiliateUrl: '[INSERT ELEMENTOR AFFILIATE LINK]',
        description:
          'Visual WordPress layout builder suited for studio portfolios and editorial small business sites.',
        ctaText: 'Explore Elementor',
        placement: 'in-article',
        disclosureText:
          'Affiliate disclosure: Qualifying subscriptions support Folio & Form at no added cost.',
        approvalStatus: 'pending',
        lastVerifiedDate: '',
        notes: 'Admin placeholder only; hidden publicly until real affiliate URL is entered and approved.',
      },
    },
    {
      docId: 'preset-envato-elements',
      data: {
        platform: 'Envato',
        merchantName: 'Envato',
        productName: 'Envato Elements Creative Library',
        productCategory: 'Fonts, Mockups & Graphics',
        standardUrl: 'https://elements.envato.com/',
        affiliateUrl: '[INSERT ENVATO AFFILIATE LINK]',
        description:
          'Commercial-licensed subscription spanning packaging mockups, web templates, and display fonts.',
        ctaText: 'Browse Envato Library',
        placement: 'comparison-box',
        disclosureText:
          'Affiliate disclosure: Folio & Form receives a commission on qualifying Envato referrals.',
        approvalStatus: 'pending',
        lastVerifiedDate: '',
        notes: 'Admin placeholder only; hidden publicly until verified partner URL is set.',
      },
    },
    {
      docId: 'preset-hostinger-web',
      data: {
        platform: 'Hostinger',
        merchantName: 'Hostinger',
        productName: 'Hostinger Web & Portfolio Hosting',
        productCategory: 'Domains & Hosting',
        standardUrl: 'https://www.hostinger.com/',
        affiliateUrl: '[INSERT HOSTINGER AFFILIATE LINK]',
        description:
          'Accessible shared and cloud hosting for portfolio websites and independent creative studios.',
        ctaText: 'View Hosting Options',
        placement: 'footer-resource',
        disclosureText:
          'Affiliate disclosure: Partner referral links fund independent creative guides.',
        approvalStatus: 'pending',
        lastVerifiedDate: '',
        notes: 'Replace placeholder URL and set approvalStatus to approved when ready.',
      },
    },
  ];

  let added = 0;
  for (const preset of presets) {
    const snap = await getDoc(doc(db, 'affiliateLinks', preset.docId));
    if (!snap.exists()) {
      await setDoc(doc(db, 'affiliateLinks', preset.docId), {
        ...preset.data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      added += 1;
    }
  }
  return added;
}

// --- Settings & Redirects ---
export async function fetchSiteSettingsForAdmin(): Promise<SiteSettingsRecord> {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'global'));
    if (snap.exists()) {
      return mapSiteSettingsDoc(snap.id, snap.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'siteSettings/global');
  }
  return {
    id: 'global',
    brandName: DEFAULT_SITE_CONFIG.brandName,
    tagline: DEFAULT_SITE_CONFIG.tagline,
    description: DEFAULT_SITE_CONFIG.description,
    accentColor: DEFAULT_SITE_CONFIG.accentColor,
    editorialEmail: DEFAULT_SITE_CONFIG.editorialEmail,
    heroHeadline: 'Visual craft, honest tools, and enduring studio practice.',
    heroSubheadline: DEFAULT_SITE_CONFIG.description,
    adsEnabled: false,
    adInContentEnabled: true,
    adLowerArticleEnabled: true,
    adDesktopRailEnabled: false,
    adgetPromoEnabled: false,
    adgetPromoUrl: '',
    adgetPromoHeadline: '',
    adgetPromoDescription: '',
    adNetworkLabel: '',
    canonicalBaseUrl: '',
    seoTitleSuffix: DEFAULT_SITE_CONFIG.brandName,
    defaultOgImageUrl: '',
    googleSiteVerification: '',
    pinterestDomainVerify: '',
    gaMeasurementId: '',
    analyticsConsentRequired: true,
    robotsExtraRules: '',
    updatedAt: '',
  };
}

export async function saveSiteSettingsToFirestore(
  input: Omit<SiteSettingsRecord, 'id' | 'updatedAt'>,
): Promise<void> {
  const accent = /^#[0-9a-fA-F]{6}$/.test(input.accentColor)
    ? input.accentColor
    : '#1B3B6F';
  const rawGaId = sanitizePlainText(input.gaMeasurementId || '', 40).toUpperCase();
  if (rawGaId && !/^G-[A-Z0-9]{4,20}$/.test(rawGaId)) {
    throw new Error('Google Analytics 4 Measurement ID must start with "G-" (e.g. G-ABCDE12345) or be left blank.');
  }
  try {
    await setDoc(doc(db, 'siteSettings', 'global'), {
      brandName: sanitizePlainText(input.brandName, 120) || DEFAULT_SITE_CONFIG.brandName,
      tagline: sanitizePlainText(input.tagline, 240),
      description: sanitizePlainText(input.description, 500),
      accentColor: accent,
      editorialEmail: sanitizePlainText(input.editorialEmail, 160),
      heroHeadline: sanitizePlainText(input.heroHeadline, 200),
      heroSubheadline: sanitizePlainText(input.heroSubheadline, 500),
      adsEnabled: Boolean(input.adsEnabled),
      adInContentEnabled: input.adInContentEnabled !== false,
      adLowerArticleEnabled: input.adLowerArticleEnabled !== false,
      adDesktopRailEnabled: Boolean(input.adDesktopRailEnabled),
      adgetPromoEnabled: Boolean(input.adgetPromoEnabled),
      adgetPromoUrl: isSafeUrl(input.adgetPromoUrl || '') ? (input.adgetPromoUrl || '').slice(0, 500) : '',
      adgetPromoHeadline: sanitizePlainText(input.adgetPromoHeadline || '', 160),
      adgetPromoDescription: sanitizePlainText(input.adgetPromoDescription || '', 360),
      adNetworkLabel: sanitizePlainText(input.adNetworkLabel || '', 120),
      canonicalBaseUrl: isSafeUrl(input.canonicalBaseUrl || '')
        ? (input.canonicalBaseUrl || '').replace(/\/+$/, '').slice(0, 240)
        : '',
      seoTitleSuffix: sanitizePlainText(input.seoTitleSuffix || '', 120),
      defaultOgImageUrl: isSafeUrl(input.defaultOgImageUrl || '')
        ? (input.defaultOgImageUrl || '').slice(0, 1000)
        : '',
      googleSiteVerification: sanitizePlainText(input.googleSiteVerification || '', 160),
      pinterestDomainVerify: sanitizePlainText(input.pinterestDomainVerify || '', 160),
      gaMeasurementId: rawGaId,
      analyticsConsentRequired: input.analyticsConsentRequired !== false,
      robotsExtraRules: sanitizePlainText(input.robotsExtraRules || '', 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteSettings/global');
  }
}

export async function fetchAdminRedirects(): Promise<RedirectRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'redirects'));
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
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'redirects');
  }
}

export async function saveRedirectToFirestore(input: {
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
}): Promise<void> {
  const fromPath = sanitizePlainText(input.fromPath, 300);
  const toPath = sanitizePlainText(input.toPath, 300);
  if (!fromPath.startsWith('/') || !toPath.startsWith('/')) {
    throw new Error('Redirect paths must start with "/".');
  }
  const docId = sanitizeId(`redir-${sanitizeSlug(fromPath)}-${Date.now()}`);
  try {
    await setDoc(doc(db, 'redirects', docId), {
      fromPath,
      toPath,
      statusCode: input.statusCode,
      active: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `redirects/${docId}`);
  }
}

export async function deleteRedirectFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'redirects', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `redirects/${id}`);
  }
}

// --- Unsplash Search & Media Library ---
export async function searchUnsplashForArticle(
  topic: string,
  keywords: string[],
): Promise<UnsplashSearchResultPayload> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/admin/unsplash/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ topic, keywords }),
  });

  const data = (await resp.json().catch(() => ({}))) as Partial<UnsplashSearchResultPayload> & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `Unsplash search failed (${resp.status}).`);
  }

  return {
    heroCandidates: Array.isArray(data.heroCandidates) ? data.heroCandidates : [],
    supportingCandidates: Array.isArray(data.supportingCandidates) ? data.supportingCandidates : [],
    pinterestCandidates: Array.isArray(data.pinterestCandidates) ? data.pinterestCandidates : [],
    cached: Boolean(data.cached),
    rateLimitRemaining: data.rateLimitRemaining ?? null,
  };
}

export async function triggerUnsplashDownloadTracking(downloadLocation: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !downloadLocation) return false;
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/admin/unsplash/download', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ downloadLocation }),
  });
  return resp.ok;
}

export async function fetchAllAdminMedia(): Promise<MediaRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];

  try {
    const snap = await getDocs(collection(db, 'media'));
    return snap.docs
      .map((d) => mapMediaDoc(d.id, d.data()))
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  } catch {
    try {
      const [ownSnap, approvedSnap] = await Promise.all([
        getDocs(query(collection(db, 'media'), where('createdBy', '==', user.uid))),
        getDocs(query(collection(db, 'media'), where('approvalStatus', '==', 'approved'))),
      ]);
      const byId = new Map<string, MediaRecord>();
      ownSnap.docs.forEach((d) => byId.set(d.id, mapMediaDoc(d.id, d.data())));
      approvedSnap.docs.forEach((d) => byId.set(d.id, mapMediaDoc(d.id, d.data())));
      return Array.from(byId.values()).sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'media');
    }
  }
}

export async function fetchArticleMediaRecords(articleId: string): Promise<MediaRecord[]> {
  if (!articleId) return [];
  const all = await fetchAllAdminMedia();
  return all.filter((m) => m.articleId === articleId);
}

export async function updateMediaRecordInFirestore(input: {
  media: MediaRecord;
  altText: string;
  approvalStatus: MediaApprovalStatus;
  slot?: MediaSlot;
}): Promise<MediaRecord> {
  const cleanAlt = sanitizePlainText(input.altText, 240);
  let downloadTriggered = input.media.downloadTriggered;
  if (input.approvalStatus === 'approved' && !downloadTriggered) {
    downloadTriggered = await triggerUnsplashDownloadTracking(input.media.downloadLocation);
  }

  try {
    await updateDoc(doc(db, 'media', input.media.id), {
      slot: input.slot || input.media.slot,
      imageUrl: input.media.imageUrl.slice(0, 1000),
      altText: cleanAlt,
      approvalStatus: input.approvalStatus,
      downloadTriggered,
      updatedAt: serverTimestamp(),
    });
    return {
      ...input.media,
      slot: input.slot || input.media.slot,
      altText: cleanAlt,
      approvalStatus: input.approvalStatus,
      downloadTriggered,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `media/${input.media.id}`);
  }
}

export async function saveArticleMediaToFirestore(input: {
  existingMediaId?: string;
  articleId: string;
  slot: MediaSlot;
  candidate: UnsplashCandidate;
  altText: string;
  approvalStatus: MediaApprovalStatus;
  downloadTriggered: boolean;
}): Promise<MediaRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const cleanArticleId = sanitizeId(input.articleId);
  const cleanPhotoId = input.candidate.unsplashPhotoId.slice(0, 80).replace(/[^a-zA-Z0-9_-]/g, '-');
  const mediaId =
    input.existingMediaId ||
    `med-${cleanArticleId}-${input.slot}-${cleanPhotoId}`.slice(0, 128);
  const ref = doc(db, 'media', mediaId);

  const cleanAlt = sanitizePlainText(input.altText || input.candidate.altText, 240);
  const cleanWidth = Math.max(1, Math.min(20000, Math.round(Number(input.candidate.width) || 1200)));
  const cleanHeight = Math.max(1, Math.min(20000, Math.round(Number(input.candidate.height) || 800)));
  const cleanPhotographerUrl = addUnsplashUtmParams(input.candidate.photographerUrl).slice(0, 1000);
  const cleanPhotoPageUrl = addUnsplashUtmParams(input.candidate.unsplashPhotoUrl).slice(0, 1000);

  let downloadTriggered = Boolean(input.downloadTriggered);
  if (input.approvalStatus === 'approved' && !downloadTriggered) {
    downloadTriggered = await triggerUnsplashDownloadTracking(input.candidate.downloadLocation);
  }

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        slot: input.slot,
        imageUrl: input.candidate.imageUrl.slice(0, 1000),
        altText: cleanAlt,
        approvalStatus: input.approvalStatus,
        downloadTriggered,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        articleId: cleanArticleId,
        slot: input.slot,
        unsplashPhotoId: cleanPhotoId,
        imageUrl: input.candidate.imageUrl.slice(0, 1000),
        downloadLocation: input.candidate.downloadLocation.slice(0, 1000),
        photographerName: sanitizePlainText(input.candidate.photographerName, 140) || 'Unsplash Photographer',
        photographerUrl: cleanPhotographerUrl,
        unsplashPhotoUrl: cleanPhotoPageUrl,
        altText: cleanAlt,
        width: cleanWidth,
        height: cleanHeight,
        aspectRatio: sanitizePlainText(input.candidate.aspectRatio, 20) || '16:9',
        approvalStatus: input.approvalStatus,
        downloadTriggered,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: mediaId,
      articleId: cleanArticleId,
      slot: input.slot,
      unsplashPhotoId: cleanPhotoId,
      imageUrl: input.candidate.imageUrl.slice(0, 1000),
      downloadLocation: input.candidate.downloadLocation.slice(0, 1000),
      photographerName: sanitizePlainText(input.candidate.photographerName, 140) || 'Unsplash Photographer',
      photographerUrl: cleanPhotographerUrl,
      unsplashPhotoUrl: cleanPhotoPageUrl,
      altText: cleanAlt,
      width: cleanWidth,
      height: cleanHeight,
      aspectRatio: sanitizePlainText(input.candidate.aspectRatio, 20) || '16:9',
      approvalStatus: input.approvalStatus,
      downloadTriggered,
      createdBy: user.uid,
      createdAt: '',
      updatedAt: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `media/${mediaId}`);
  }
}

export async function deleteArticleMediaFromFirestore(mediaId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'media', mediaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `media/${mediaId}`);
  }
}

// --- Bulk Import, URL Recheck, Affiliate Quick-Approve & Guarded Publish ---
export async function runAdminBulkImport(payload: unknown): Promise<BulkImportExecutionReport> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/admin/bulk-import', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await resp.json().catch(() => ({}))) as BulkImportExecutionReport & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `Bulk import failed (${resp.status}).`);
  }
  return data;
}

export async function approveAffiliateByProductViaApi(input: {
  merchantName: string;
  productName: string;
  affiliateUrl: string;
  lastVerifiedDate?: string;
}): Promise<{ id: string; merchantName: string; productName: string; affiliateUrl: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/admin/affiliates/approve-by-product', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(input),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    id?: string;
    merchantName?: string;
    productName?: string;
    affiliateUrl?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `Unable to approve affiliate partner (${resp.status}).`);
  }
  return {
    id: String(data.id || ''),
    merchantName: String(data.merchantName || input.merchantName),
    productName: String(data.productName || input.productName),
    affiliateUrl: String(data.affiliateUrl || input.affiliateUrl),
  };
}

export async function recheckArticleUrlsViaApi(articleId: string): Promise<{
  flaggedBrokenUrls: FlaggedUrlIssue[];
  checkedCount: number;
  skippedManualUrls?: string[];
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch(`/api/admin/articles/${encodeURIComponent(articleId)}/check-urls`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  });

  const data = (await resp.json().catch(() => ({}))) as {
    flaggedBrokenUrls?: FlaggedUrlIssue[];
    checkedCount?: number;
    skippedManualUrls?: string[];
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `URL check failed (${resp.status}).`);
  }
  return {
    flaggedBrokenUrls: Array.isArray(data.flaggedBrokenUrls) ? data.flaggedBrokenUrls : [],
    checkedCount: Number(data.checkedCount || 0),
    skippedManualUrls: Array.isArray(data.skippedManualUrls) ? data.skippedManualUrls : [],
  };
}

export async function markUrlManuallyVerifiedViaApi(input: {
  articleId: string;
  url: string;
  note: string;
  verifiedDate?: string;
}): Promise<{
  flaggedBrokenUrls: FlaggedUrlIssue[];
  manuallyVerifiedUrls: import('./contentTypes.ts').ManuallyVerifiedUrlRecord[];
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch(
    `/api/admin/articles/${encodeURIComponent(input.articleId)}/verify-url`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        url: input.url,
        note: input.note,
        verifiedDate: input.verifiedDate,
      }),
    },
  );

  const data = (await resp.json().catch(() => ({}))) as {
    flaggedBrokenUrls?: FlaggedUrlIssue[];
    manuallyVerifiedUrls?: import('./contentTypes.ts').ManuallyVerifiedUrlRecord[];
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `Manual URL verification failed (${resp.status}).`);
  }
  return {
    flaggedBrokenUrls: Array.isArray(data.flaggedBrokenUrls) ? data.flaggedBrokenUrls : [],
    manuallyVerifiedUrls: Array.isArray(data.manuallyVerifiedUrls) ? data.manuallyVerifiedUrls : [],
  };
}

export async function autoApproveImagesViaApi(
  articleIds: string[],
): Promise<{ reports: import('./contentTypes.ts').AutoApproveArticleReport[] }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/admin/articles/auto-approve-images', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ articleIds }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    reports?: import('./contentTypes.ts').AutoApproveArticleReport[];
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `Auto-approve images failed (${resp.status}).`);
  }
  return {
    reports: Array.isArray(data.reports) ? data.reports : [],
  };
}

export async function publishSelectedArticlesViaApi(articleIds: string[]): Promise<{
  published: Array<{ id: string; title: string; slug: string }>;
  refused: Array<{ id: string; title: string; slug: string; reasons: string[] }>;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/admin/articles/publish-selected', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ articleIds }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    published?: Array<{ id: string; title: string; slug: string }>;
    refused?: Array<{ id: string; title: string; slug: string; reasons: string[] }>;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `Bulk publish failed (${resp.status}).`);
  }
  return {
    published: Array.isArray(data.published) ? data.published : [],
    refused: Array.isArray(data.refused) ? data.refused : [],
  };
}

export async function triggerSiteDeployViaApi(): Promise<{
  ok: boolean;
  status: number;
  message: string;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const idToken = await user.getIdToken();

  const resp = await fetch('/api/admin/deploy-site', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    status?: number;
    message?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || `Publish site failed (${resp.status}).`);
  }
  return {
    ok: true,
    status: Number(data.status || resp.status),
    message: data.message || `Static site rebuild triggered (HTTP ${resp.status}).`,
  };
}

