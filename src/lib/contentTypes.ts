export const ArticleStatus = {
  DRAFT: 'draft',
  IN_REVIEW: 'in_review',
  PUBLISHED: 'published',
  ARCHIVED: 'archived',
} as const;

export type ArticleStatusValue = (typeof ArticleStatus)[keyof typeof ArticleStatus];

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  parentSlug: string | null;
  sortOrder: number;
  isFeatured: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TagRecord {
  id: string;
  name: string;
  slug: string;
}

export interface AuthorRecord {
  id: string;
  displayName: string;
  role: string;
  bio: string;
  avatarUrl?: string;
}

export interface SupportingImageItem {
  url: string;
  alt: string;
  creditName?: string;
  creditUrl?: string;
  unsplashUrl?: string;
  width?: number;
  height?: number;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface SourceReference {
  label: string;
  url: string;
  publisher?: string;
}

export interface FlaggedUrlIssue {
  url: string;
  status: number | null;
  error?: string;
  checkedAt?: string;
}

export interface ManuallyVerifiedUrlRecord {
  url: string;
  note: string;
  verifiedDate: string;
  verifiedBy?: string;
}

export interface UnsplashSearchTerms {
  hero: string[];
  supporting: string[];
  pinterest: string[];
}

export interface ArticleRecord {
  id: string;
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
  authorId: string;
  authorName: string;
  authorProfile?: string;
  status: ArticleStatusValue;
  isFeatured: boolean;
  isEditorPick: boolean;
  readingTimeMinutes: number;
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
  flaggedBrokenUrls?: FlaggedUrlIssue[];
  manuallyVerifiedUrls?: ManuallyVerifiedUrlRecord[];
  lastUrlCheckAt?: string;
  unsplashSearchTerms?: UnsplashSearchTerms;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ResourceCategorySlug =
  | 'free-resources'
  | 'premium-resources'
  | 'design-tools'
  | 'creator-tools';

export interface ResourceRecord {
  id: string;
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
  createdAt: string;
  updatedAt: string;
}

export type AffiliatePlatform =
  | 'Adobe'
  | 'Elementor'
  | 'Envato'
  | 'ClickBank'
  | 'Hostinger';

export type AffiliateApprovalStatus = 'pending' | 'approved' | 'paused' | 'rejected';

export type AffiliatePlacement =
  | 'in-article'
  | 'sidebar'
  | 'comparison-box'
  | 'footer-resource';

export interface AffiliateLinkRecord {
  id: string;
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
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicAffiliateRecommendation {
  id: string;
  platform: AffiliatePlatform;
  merchantName: string;
  productName: string;
  productCategory: string;
  affiliateUrl: string;
  description: string;
  ctaText: string;
  placement: AffiliatePlacement;
  disclosureText: string;
  linkedArticleIds?: string[];
}

export interface PublicAffiliateProjectionDoc {
  merchant: string;
  platform: AffiliatePlatform;
  productName: string;
  description: string;
  ctaText: string;
  affiliateUrl: string;
  disclosure: string;
  placement: AffiliatePlacement;
  linkedArticleIds: string[];
}

export interface SiteSettingsRecord {
  id: string;
  brandName: string;
  tagline: string;
  description: string;
  accentColor: string;
  editorialEmail: string;
  instagramUrl?: string;
  pinterestUrl?: string;
  behanceUrl?: string;
  heroHeadline: string;
  heroSubheadline: string;
  adsEnabled?: boolean;
  adInContentEnabled?: boolean;
  adLowerArticleEnabled?: boolean;
  adDesktopRailEnabled?: boolean;
  adgetPromoEnabled?: boolean;
  adgetPromoUrl?: string;
  adgetPromoHeadline?: string;
  adgetPromoDescription?: string;
  adNetworkLabel?: string;
  canonicalBaseUrl?: string;
  seoTitleSuffix?: string;
  defaultOgImageUrl?: string;
  googleSiteVerification?: string;
  pinterestDomainVerify?: string;
  gaMeasurementId?: string;
  analyticsConsentRequired?: boolean;
  robotsExtraRules?: string;
  updatedAt: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  role: 'owner' | 'editor';
  displayName: string;
  active: boolean;
  createdAt: string;
}

export type MediaSlot = 'hero' | 'supporting' | 'pinterest';
export type MediaApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface MediaRecord {
  id: string;
  articleId: string;
  slot: MediaSlot;
  unsplashPhotoId: string;
  imageUrl: string;
  downloadLocation: string;
  photographerName: string;
  photographerUrl: string;
  unsplashPhotoUrl: string;
  altText: string;
  width: number;
  height: number;
  aspectRatio: string;
  approvalStatus: MediaApprovalStatus;
  downloadTriggered: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UnsplashCandidate {
  unsplashPhotoId: string;
  imageUrl: string;
  previewUrl: string;
  downloadLocation: string;
  photographerName: string;
  photographerUrl: string;
  unsplashPhotoUrl: string;
  altText: string;
  width: number;
  height: number;
  aspectRatio: string;
}

export interface UnsplashSearchResultPayload {
  heroCandidates: UnsplashCandidate[];
  supportingCandidates: UnsplashCandidate[];
  pinterestCandidates: UnsplashCandidate[];
  cached: boolean;
  rateLimitRemaining: string | null;
}

export interface RedirectRecord {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  active: boolean;
}

export interface AutoApproveApprovedPhotoSummary {
  slot: MediaSlot;
  mediaId: string;
  unsplashPhotoId: string;
  photographerName: string;
  imageUrl: string;
  altText: string;
  downloadTriggered: boolean;
}

export interface AutoApproveSkippedPhotoSummary {
  slot: MediaSlot;
  mediaId: string;
  unsplashPhotoId: string;
  reason: string;
}

export interface AutoApproveArticleReport {
  articleId: string;
  slug: string;
  title: string;
  approved: AutoApproveApprovedPhotoSummary[];
  skipped: AutoApproveSkippedPhotoSummary[];
  warnings: string[];
}

export interface PublicSitePayload {
  configured: boolean;
  databaseStatus: 'connected' | 'not_provisioned' | 'error';
  databaseMessage?: string;
  siteSettings: SiteSettingsRecord | null;
  categories: CategoryRecord[];
  articles: ArticleRecord[];
  resources: ResourceRecord[];
  approvedAffiliates?: PublicAffiliateRecommendation[];
}
