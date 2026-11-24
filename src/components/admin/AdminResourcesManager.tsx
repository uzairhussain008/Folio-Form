import { useMemo, useState } from 'react';
import { Check, Image as ImageIcon, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  AffiliateLinkRecord,
  ArticleRecord,
  ArticleStatusValue,
  CategoryRecord,
  ResourceCategorySlug,
  ResourceRecord,
  UnsplashCandidate,
} from '../../lib/contentTypes.ts';
import { ArticleStatus } from '../../lib/contentTypes.ts';
import { SECTION_4_TAXONOMY } from '../../lib/categoriesTaxonomy.ts';
import {
  deleteResourceFromFirestore,
  saveResourceToFirestore,
  searchUnsplashForArticle,
  triggerUnsplashDownloadTracking,
  updateResourceStatusInFirestore,
} from '../../lib/firestoreAdminActions.ts';
import { sanitizeSlug } from '../../lib/sanitize.ts';
import { buildUnsplashImageUrl } from '../../lib/unsplash.ts';

interface AdminResourcesManagerProps {
  resources: ResourceRecord[];
  categories: CategoryRecord[];
  articles: ArticleRecord[];
  affiliates: AffiliateLinkRecord[];
  onRefresh: () => Promise<void>;
}

const RESOURCE_CATEGORIES: Array<{ slug: ResourceCategorySlug; label: string }> = [
  { slug: 'free-resources', label: 'Free Resources' },
  { slug: 'premium-resources', label: 'Premium Resources' },
  { slug: 'design-tools', label: 'Design Tools' },
  { slug: 'creator-tools', label: 'Creator Tools' },
];

export function AdminResourcesManager({
  resources,
  categories,
  articles,
  affiliates,
  onRefresh,
}: AdminResourcesManagerProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [editing, setEditing] = useState<ResourceRecord | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Editor form states
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [summary, setSummary] = useState('');
  const [descriptionHtml, setDescriptionHtml] = useState('<p></p>');
  const [categorySlug, setCategorySlug] = useState<ResourceCategorySlug>('free-resources');
  const [subcategorySlug, setSubcategorySlug] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [pricingTier, setPricingTier] = useState<'free' | 'premium'>('free');
  const [licenseSummary, setLicenseSummary] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [affiliateId, setAffiliateId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [relatedArticleSlugs, setRelatedArticleSlugs] = useState<string[]>([]);
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverImageAlt, setCoverImageAlt] = useState('');
  const [coverImageCreditName, setCoverImageCreditName] = useState('');
  const [coverImageCreditUrl, setCoverImageCreditUrl] = useState('');
  const [coverImageUnsplashUrl, setCoverImageUnsplashUrl] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);

  // Unsplash thumbnail finder
  const [unsplashOpen, setUnsplashOpen] = useState(false);
  const [unsplashQuery, setUnsplashQuery] = useState('');
  const [unsplashCandidates, setUnsplashCandidates] = useState<UnsplashCandidate[]>([]);
  const [searchingImages, setSearchingImages] = useState(false);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const startNew = () => {
    setIsCreating(true);
    setEditing(null);
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setSummary('');
    setDescriptionHtml('<p></p>');
    setCategorySlug('free-resources');
    setSubcategorySlug('');
    setResourceType('');
    setPricingTier('free');
    setLicenseSummary('SIL Open Font License / Commercial-Free');
    setExternalUrl('');
    setAffiliateId('');
    setTagsText('');
    setRelatedArticleSlugs([]);
    setCoverImageUrl('');
    setCoverImageAlt('');
    setCoverImageCreditName('');
    setCoverImageCreditUrl('');
    setCoverImageUnsplashUrl('');
    setSeoTitle('');
    setSeoDescription('');
    setIsFeatured(false);
    setUnsplashOpen(false);
    setUnsplashCandidates([]);
    setErrMsg('');
    setMsg('');
  };

  const startEdit = (res: ResourceRecord) => {
    setIsCreating(false);
    setEditing(res);
    setTitle(res.title);
    setSlug(res.slug);
    setSlugTouched(true);
    setSummary(res.summary);
    setDescriptionHtml(res.descriptionHtml || '<p></p>');
    setCategorySlug(res.categorySlug);
    setSubcategorySlug(res.subcategorySlug || '');
    setResourceType(res.resourceType || '');
    setPricingTier(res.pricingTier);
    setLicenseSummary(res.licenseSummary);
    setExternalUrl(res.externalUrl);
    setAffiliateId(res.affiliateId || '');
    setTagsText((res.tags || []).join(', '));
    setRelatedArticleSlugs(res.relatedArticleSlugs || []);
    setCoverImageUrl(res.coverImageUrl);
    setCoverImageAlt(res.coverImageAlt);
    setCoverImageCreditName(res.coverImageCreditName || '');
    setCoverImageCreditUrl(res.coverImageCreditUrl || '');
    setCoverImageUnsplashUrl(res.coverImageUnsplashUrl || '');
    setSeoTitle(res.seoTitle || '');
    setSeoDescription(res.seoDescription || '');
    setIsFeatured(res.isFeatured);
    setUnsplashOpen(false);
    setUnsplashCandidates([]);
    setUnsplashQuery(res.title);
    setErrMsg('');
    setMsg('');
  };

  const closeEditor = () => {
    setIsCreating(false);
    setEditing(null);
  };

  const availableSubcategories = useMemo(() => {
    const dbSubs = categories.filter((c) => c.parentSlug === categorySlug);
    if (dbSubs.length > 0) return dbSubs;
    const taxMain = SECTION_4_TAXONOMY.find((c) => c.slug === categorySlug);
    return (
      taxMain?.subcategories.map((s) => ({
        slug: s.slug,
        name: s.name,
      })) || []
    );
  }, [categories, categorySlug]);

  const filteredResources = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return resources.filter((r) => {
      const statusOk = statusFilter === 'all' || r.status === statusFilter;
      const tierOk = tierFilter === 'all' || r.pricingTier === tierFilter;
      const searchOk =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        (r.resourceType || '').toLowerCase().includes(q);
      return statusOk && tierOk && searchOk;
    });
  }, [resources, statusFilter, tierFilter, searchTerm]);

  const handleFindThumbnails = async () => {
    setErrMsg('');
    setUnsplashOpen(true);
    setSearchingImages(true);
    try {
      const topic = (unsplashQuery || title || categorySlug.replace(/-/g, ' ')).trim();
      const kws = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const data = await searchUnsplashForArticle(topic, kws);
      setUnsplashCandidates(
        [...data.heroCandidates, ...data.supportingCandidates].slice(0, 6),
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to search Unsplash.');
    } finally {
      setSearchingImages(false);
    }
  };

  const handleSelectThumbnail = async (cand: UnsplashCandidate) => {
    const optimized = buildUnsplashImageUrl(cand.imageUrl, {
      width: 1000,
      aspectRatio: '4:3',
      quality: 80,
    });
    setCoverImageUrl(optimized);
    if (!coverImageAlt.trim()) {
      setCoverImageAlt(cand.altText || title || 'Editorial resource photography');
    }
    setCoverImageCreditName(cand.photographerName);
    setCoverImageCreditUrl(cand.photographerUrl);
    setCoverImageUnsplashUrl(cand.unsplashPhotoUrl);
    setUnsplashOpen(false);
    await triggerUnsplashDownloadTracking(cand.downloadLocation).catch(() => false);
    setMsg(`Selected Unsplash photo by ${cand.photographerName}. Save resource to persist.`);
  };

  const handleSave = async (targetStatus: ArticleStatusValue) => {
    setSaving(true);
    setErrMsg('');
    setMsg('');
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      await saveResourceToFirestore({
        id: editing?.id,
        title,
        slug: slug || sanitizeSlug(title),
        summary,
        descriptionHtml,
        categorySlug,
        subcategorySlug: subcategorySlug || null,
        resourceType,
        pricingTier,
        licenseSummary,
        externalUrl,
        affiliateId,
        tags,
        relatedArticleSlugs,
        coverImageUrl,
        coverImageAlt,
        coverImageCreditName,
        coverImageCreditUrl,
        coverImageUnsplashUrl,
        seoTitle,
        seoDescription,
        status: targetStatus,
        isFeatured,
      });
      await onRefresh();
      setMsg(`Resource saved as ${targetStatus.replace('_', ' ')}.`);
      closeEditor();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save resource.');
    } finally {
      setSaving(false);
    }
  };

  const toggleRelatedArticle = (artSlug: string) => {
    setRelatedArticleSlugs((prev) =>
      prev.includes(artSlug) ? prev.filter((s) => s !== artSlug) : [...prev, artSlug].slice(0, 6),
    );
  };

  return (
    <div className="space-y-6">
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-medium text-[#1A1917]">
            Creative Resource Library
          </h1>
          <p className="text-sm text-[#625D56] mt-1">
            Manage free &amp; commercial fonts, mockups, vector kits, and creator tools stored in Firestore. Public readers browse published entries at <code className="font-mono text-xs">/resources</code>.
          </p>
        </div>
        {!isCreating && !editing && (
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New Resource
          </button>
        )}
      </div>

      {errMsg && (
        <div role="alert" className="border border-red-300 bg-red-50 p-4 text-xs text-red-900">
          {errMsg}
        </div>
      )}
      {msg && (
        <div role="status" className="border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
          {msg}
        </div>
      )}

      {(isCreating || editing) && (
        <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#E3DDD3] pb-4">
            <h2 className="font-serif text-xl font-medium text-[#1A1917]">
              {editing ? `Editing Resource · ${editing.title}` : 'New Resource Entry'}
            </h2>
            <button
              type="button"
              onClick={closeEditor}
              className="text-xs font-medium text-[#625D56] hover:text-[#1A1917]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="res-title" className="block text-xs font-medium text-[#1A1917] mb-1">
                Resource Title *
              </label>
              <input
                id="res-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!slugTouched) setSlug(sanitizeSlug(e.target.value));
                  if (!unsplashQuery) setUnsplashQuery(e.target.value);
                }}
                placeholder="e.g., Fraunces Optical Serif Family"
                className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div>
              <label htmlFor="res-slug" className="block text-xs font-medium text-[#1A1917] mb-1">
                URL Slug * (/resources/…)
              </label>
              <input
                id="res-slug"
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(sanitizeSlug(e.target.value));
                }}
                className="w-full px-3.5 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label htmlFor="res-cat" className="block text-xs font-medium text-[#1A1917] mb-1">
                Department
              </label>
              <select
                id="res-cat"
                value={categorySlug}
                onChange={(e) => {
                  setCategorySlug(e.target.value as ResourceCategorySlug);
                  setSubcategorySlug('');
                }}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="res-sub" className="block text-xs font-medium text-[#1A1917] mb-1">
                Subcategory
              </label>
              <select
                id="res-sub"
                value={subcategorySlug}
                onChange={(e) => setSubcategorySlug(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              >
                <option value="">None</option>
                {availableSubcategories.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="res-tier" className="block text-xs font-medium text-[#1A1917] mb-1">
                Pricing Tier
              </label>
              <select
                id="res-tier"
                value={pricingTier}
                onChange={(e) => setPricingTier(e.target.value === 'premium' ? 'premium' : 'free')}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              >
                <option value="free">Free</option>
                <option value="premium">Premium / Paid</option>
              </select>
            </div>

            <div>
              <label htmlFor="res-type" className="block text-xs font-medium text-[#1A1917] mb-1">
                Format / Resource Type
              </label>
              <input
                id="res-type"
                type="text"
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value)}
                placeholder="e.g., Variable Font / PSD Mockup"
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="res-license" className="block text-xs font-medium text-[#1A1917] mb-1">
                License Summary *
              </label>
              <input
                id="res-license"
                type="text"
                value={licenseSummary}
                onChange={(e) => setLicenseSummary(e.target.value)}
                placeholder="SIL Open Font License 1.1"
                className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div>
              <label htmlFor="res-ext-url" className="block text-xs font-medium text-[#1A1917] mb-1">
                Official Source URL
              </label>
              <input
                id="res-ext-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://fonts.google.com/..."
                className="w-full px-3.5 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="res-aff" className="block text-xs font-medium text-[#1A1917] mb-1">
                Optional Linked Affiliate Record
              </label>
              <select
                id="res-aff"
                value={affiliateId}
                onChange={(e) => setAffiliateId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              >
                <option value="">None (use Official Source URL)</option>
                {affiliates.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.platform} — {a.productName} ({a.approvalStatus})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="res-tags" className="block text-xs font-medium text-[#1A1917] mb-1">
                Tags (comma-separated)
              </label>
              <input
                id="res-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="serif, typography, commercial-free"
                className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="res-summary" className="block text-xs font-medium text-[#1A1917] mb-1">
              Short Editorial Summary *
            </label>
            <textarea
              id="res-summary"
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          <div>
            <label htmlFor="res-body" className="block text-xs font-medium text-[#1A1917] mb-1">
              Detailed Review / Usage Notes (Sanitized HTML)
            </label>
            <textarea
              id="res-body"
              rows={5}
              value={descriptionHtml}
              onChange={(e) => setDescriptionHtml(e.target.value)}
              className="w-full px-3.5 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          {/* Unsplash Thumbnail Picker */}
          <div className="border border-[#E3DDD3] bg-[#FBF9F5] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1A1917]">
                  Thumbnail Photography (Unsplash Hotlink)
                </h3>
                <p className="text-[11px] text-[#625D56]">
                  Never claim a stock photo shows a specific branded UI unless it genuinely does.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={unsplashQuery}
                  onChange={(e) => setUnsplashQuery(e.target.value)}
                  placeholder="Photo search topic…"
                  className="px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                />
                <button
                  type="button"
                  onClick={handleFindThumbnails}
                  disabled={searchingImages}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold border border-[#1B3B6F] text-[#1B3B6F] bg-[#FFFFFF] hover:bg-[#1B3B6F] hover:text-[#FBF9F5]"
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  {searchingImages ? 'Searching…' : 'Find Image'}
                </button>
              </div>
            </div>

            {unsplashOpen && (
              <div className="space-y-3 border-t border-[#E3DDD3] pt-3">
                <div className="flex justify-between items-center text-xs text-[#625D56]">
                  <span>Select an approved Unsplash thumbnail (triggers official download tracking):</span>
                  <button type="button" onClick={() => setUnsplashOpen(false)} aria-label="Close">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {unsplashCandidates.map((cand) => (
                    <div key={cand.unsplashPhotoId} className="border border-[#E3DDD3] bg-[#FFFFFF] p-2.5 space-y-2">
                      <img
                        src={buildUnsplashImageUrl(cand.imageUrl, { width: 500, aspectRatio: '4:3', quality: 80 })}
                        alt={cand.altText}
                        className="w-full aspect-[4/3] object-cover border border-[#E3DDD3]"
                      />
                      <p className="text-[11px] text-[#625D56] truncate">
                        Photo by {cand.photographerName}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSelectThumbnail(cand)}
                        className="w-full inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-semibold bg-[#1B3B6F] text-[#FBF9F5]"
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Use Thumbnail
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="res-cover" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Cover Image URL
                </label>
                <input
                  id="res-cover"
                  type="text"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-[#E3DDD3] bg-[#FFFFFF]"
                />
                {coverImageCreditName && (
                  <p className="text-[11px] text-[#625D56] mt-1">
                    Credit: Photo by {coverImageCreditName} on Unsplash
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="res-cover-alt" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Cover Image Alt Text
                </label>
                <input
                  id="res-cover-alt"
                  type="text"
                  value={coverImageAlt}
                  onChange={(e) => setCoverImageAlt(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                />
              </div>
            </div>
          </div>

          {/* Related Articles Picker */}
          {articles.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#1A1917]">
                Referenced Inside Articles (up to 6)
              </p>
              <div className="max-h-36 overflow-y-auto border border-[#E3DDD3] bg-[#FBF9F5] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {articles.map((art) => (
                  <label key={art.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={relatedArticleSlugs.includes(art.slug)}
                      onChange={() => toggleRelatedArticle(art.slug)}
                    />
                    <span className="truncate">{art.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="res-seo-title" className="block text-xs font-medium text-[#1A1917] mb-1">
                SEO Title Override
              </label>
              <input
                id="res-seo-title"
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
            <div>
              <label htmlFor="res-seo-desc" className="block text-xs font-medium text-[#1A1917] mb-1">
                SEO Description Override
              </label>
              <input
                id="res-seo-desc"
                type="text"
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#1A1917] cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
            />
            Feature in homepage curated highlights
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E3DDD3]">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(ArticleStatus.DRAFT)}
              className="px-4 py-2 text-xs font-semibold border border-[#1A1917] text-[#1A1917] hover:bg-[#F2EEE6]"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(ArticleStatus.IN_REVIEW)}
              className="px-4 py-2 text-xs font-semibold border border-[#E3DDD3] bg-[#F2EEE6] text-[#1A1917]"
            >
              Submit for Review
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(ArticleStatus.PUBLISHED)}
              className="px-5 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52]"
            >
              Publish Resource
            </button>
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {['all', 'draft', 'in_review', 'published', 'archived'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium capitalize ${
                statusFilter === st
                  ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                  : 'bg-[#F2EEE6] text-[#1A1917] hover:bg-[#E3DDD3]'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
          <select
            aria-label="Filter by pricing tier"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
          >
            <option value="all">All Tiers</option>
            <option value="free">Free</option>
            <option value="premium">Premium</option>
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="w-4 h-4 text-[#625D56] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search resources"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search resource title or type…"
            className="w-full pl-9 pr-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
          />
        </div>
      </div>

      {/* Resource List */}
      <div className="border border-[#E3DDD3] bg-[#FFFFFF]">
        {filteredResources.length === 0 ? (
          <div className="p-8 text-sm text-[#625D56]">
            No resource items match your filters. Use “New Resource” to add verified free or commercial studio tools.
          </div>
        ) : (
          <div className="divide-y divide-[#E3DDD3]">
            {filteredResources.map((res) => (
              <div
                key={res.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-0.5">
                  <h3 className="font-serif text-lg font-medium text-[#1A1917] truncate">
                    {res.title}
                  </h3>
                  <p className="text-xs text-[#625D56]">
                    <span className="font-mono uppercase">{res.status}</span> ·{' '}
                    <span className="uppercase">{res.pricingTier}</span> · {res.categorySlug} ·{' '}
                    /resources/{res.slug}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={() => startEdit(res)}
                    className="font-semibold text-[#1B3B6F] hover:underline"
                  >
                    Edit
                  </button>
                  {res.status !== ArticleStatus.PUBLISHED ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await updateResourceStatusInFirestore(res.id, ArticleStatus.PUBLISHED);
                        await onRefresh();
                      }}
                      className="text-[#1A1917] hover:text-[#1B3B6F]"
                    >
                      Publish
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await updateResourceStatusInFirestore(res.id, ArticleStatus.DRAFT);
                        await onRefresh();
                      }}
                      className="text-[#625D56] hover:text-[#1A1917]"
                    >
                      Unpublish
                    </button>
                  )}

                  {confirmDeleteId === res.id ? (
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteResourceFromFirestore(res.id);
                          setConfirmDeleteId(null);
                          await onRefresh();
                        }}
                        className="font-semibold text-red-700"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[#625D56]"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(res.id)}
                      className="text-red-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
