import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AffiliateLinkRecord,
  ArticleRecord,
  ArticleStatusValue,
  AutoApproveArticleReport,
  CategoryRecord,
  FaqItem,
  FlaggedUrlIssue,
  ManuallyVerifiedUrlRecord,
  MediaRecord,
  MediaSlot,
  ResourceRecord,
  SourceReference,
  SupportingImageItem,
  TagRecord,
  UnsplashCandidate,
  UnsplashSearchResultPayload,
} from '../../lib/contentTypes.ts';
import { ArticleStatus } from '../../lib/contentTypes.ts';
import { validateArticlePublishEligibility } from '../../lib/bulkImport.ts';
import { SECTION_4_TAXONOMY } from '../../lib/categoriesTaxonomy.ts';
import {
  buildPinterestCopyPack,
  extractTocAndDecorateHtml,
  isAffiliateReadyForPublic,
} from '../../lib/editorial.ts';
import {
  autoApproveImagesViaApi,
  deleteArticleFromFirestore,
  fetchArticleMediaRecords,
  markUrlManuallyVerifiedViaApi,
  recheckArticleUrlsViaApi,
  saveArticleMediaToFirestore,
  saveArticleToFirestore,
  searchUnsplashForArticle,
} from '../../lib/firestoreAdminActions.ts';
import { escapeAttr, sanitizeRichHtml, sanitizeSlug } from '../../lib/sanitize.ts';
import { addUnsplashUtmParams, buildUnsplashImageUrl } from '../../lib/unsplash.ts';
import {
  suggestRelatedArticles,
  suggestRelatedResources,
} from '../../lib/internalLinks.ts';
import { auth } from '../../lib/firebaseClient.ts';

interface AdminArticleEditorProps {
  article: ArticleRecord | null;
  categories: CategoryRecord[];
  allArticles?: ArticleRecord[];
  resources?: ResourceRecord[];
  affiliates?: AffiliateLinkRecord[];
  availableTags?: TagRecord[];
  onSaved: (savedId: string) => Promise<void>;
  onDeleted: () => Promise<void>;
  onCancel: () => void;
}

type EditorTab = 'content' | 'seo' | 'pinterest' | 'workflow';

export function AdminArticleEditor({
  article,
  categories,
  allArticles = [],
  resources = [],
  affiliates = [],
  availableTags = [],
  onSaved,
  onDeleted,
  onCancel,
}: AdminArticleEditorProps) {
  const mainCategories = useMemo(() => {
    const dbMain = categories.filter((c) => c.parentId === null);
    if (dbMain.length > 0) return dbMain;
    return SECTION_4_TAXONOMY.map((c, idx) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      parentId: null,
      parentSlug: null,
      sortOrder: idx + 1,
      isFeatured: true,
    }));
  }, [categories]);

  const [draftArticleId] = useState<string>(
    () => article?.id || `art-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );
  const effectiveArticleId = article?.id || draftArticleId;

  const [activeTab, setActiveTab] = useState<EditorTab>('content');

  // Core editorial fields
  const [title, setTitle] = useState(article?.title || '');
  const [slug, setSlug] = useState(article?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(article));
  const [subtitle, setSubtitle] = useState(article?.subtitle || '');
  const [excerpt, setExcerpt] = useState(article?.excerpt || '');
  const [introduction, setIntroduction] = useState(article?.introduction || '');
  const [bodyHtml, setBodyHtml] = useState(article?.bodyHtml || '<p></p>');

  // Images
  const [coverImageUrl, setCoverImageUrl] = useState(article?.coverImageUrl || '');
  const [coverImageAlt, setCoverImageAlt] = useState(article?.coverImageAlt || '');
  const [coverImageCreditName, setCoverImageCreditName] = useState(
    article?.coverImageCreditName || '',
  );
  const [coverImageCreditUrl, setCoverImageCreditUrl] = useState(
    article?.coverImageCreditUrl || '',
  );
  const [coverImageUnsplashUrl, setCoverImageUnsplashUrl] = useState(
    article?.coverImageUnsplashUrl || '',
  );
  const [coverImageWidth, setCoverImageWidth] = useState<number>(article?.coverImageWidth || 0);
  const [coverImageHeight, setCoverImageHeight] = useState<number>(article?.coverImageHeight || 0);
  const [supportingImages, setSupportingImages] = useState<SupportingImageItem[]>(
    article?.supportingImages || [],
  );

  // Pinterest fields
  const [pinterestImageUrl, setPinterestImageUrl] = useState(article?.pinterestImageUrl || '');
  const [pinterestImageAlt, setPinterestImageAlt] = useState(article?.pinterestImageAlt || '');
  const [pinterestImageCreditName, setPinterestImageCreditName] = useState(
    article?.pinterestImageCreditName || '',
  );
  const [pinterestImageCreditUrl, setPinterestImageCreditUrl] = useState(
    article?.pinterestImageCreditUrl || '',
  );
  const [pinterestImageUnsplashUrl, setPinterestImageUnsplashUrl] = useState(
    article?.pinterestImageUnsplashUrl || '',
  );
  const [pinterestTitle, setPinterestTitle] = useState(article?.pinterestTitle || '');
  const [pinterestDescription, setPinterestDescription] = useState(
    article?.pinterestDescription || '',
  );
  const [pinterestKeywordsText, setPinterestKeywordsText] = useState(
    (article?.pinterestKeywords || []).join(', '),
  );
  const [pinterestOverlayText, setPinterestOverlayText] = useState(
    article?.pinterestOverlayText || '',
  );

  // Classification, authorship & relations
  const [categorySlug, setCategorySlug] = useState(
    article?.categorySlug || mainCategories[0]?.slug || 'inspiration',
  );
  const [subcategorySlug, setSubcategorySlug] = useState(article?.subcategorySlug || '');
  const [tagsText, setTagsText] = useState(article?.tags.join(', ') || '');
  const [authorName, setAuthorName] = useState(
    article?.authorName || auth.currentUser?.displayName || 'Editorial Desk',
  );
  const [authorProfile, setAuthorProfile] = useState(article?.authorProfile || '');
  const [isFeatured, setIsFeatured] = useState(Boolean(article?.isFeatured));
  const [isEditorPick, setIsEditorPick] = useState(Boolean(article?.isEditorPick));
  const [showAdPlacements, setShowAdPlacements] = useState(article?.showAdPlacements !== false);

  const [relatedArticleSlugs, setRelatedArticleSlugs] = useState<string[]>(
    article?.relatedArticleSlugs || [],
  );
  const [relatedResourceSlugs, setRelatedResourceSlugs] = useState<string[]>(
    article?.relatedResourceSlugs || [],
  );
  const [affiliateIds, setAffiliateIds] = useState<string[]>(article?.affiliateIds || []);

  // SEO & Schema
  const [focusKeyword, setFocusKeyword] = useState(article?.focusKeyword || '');
  const [secondaryKeywordsText, setSecondaryKeywordsText] = useState(
    (article?.secondaryKeywords || []).join(', '),
  );
  const [relatedTopicsText, setRelatedTopicsText] = useState(
    (article?.relatedTopics || []).join(', '),
  );
  const [seoTitle, setSeoTitle] = useState(article?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(article?.seoDescription || '');
  const [canonicalUrl, setCanonicalUrl] = useState(article?.canonicalUrl || '');
  const [ogTitle, setOgTitle] = useState(article?.ogTitle || '');
  const [ogDescription, setOgDescription] = useState(article?.ogDescription || '');
  const [ogImage, setOgImage] = useState(article?.ogImage || '');
  const [schemaType, setSchemaType] = useState<
    'Article' | 'BlogPosting' | 'HowTo' | 'FAQPage' | 'Review'
  >(article?.schemaType || 'Article');

  // Takeaways, Quick Answer & FAQs
  const [quickAnswer, setQuickAnswer] = useState(article?.quickAnswer || '');
  const [keyTakeaways, setKeyTakeaways] = useState<string[]>(article?.keyTakeaways || []);
  const [faqItems, setFaqItems] = useState<FaqItem[]>(article?.faqItems || []);
  const [sourceReferences, setSourceReferences] = useState<SourceReference[]>(
    article?.sourceReferences || [],
  );

  // AI-assisted editorial workflow
  const [searchIntent, setSearchIntent] = useState(article?.searchIntent || '');
  const [researchSummary, setResearchSummary] = useState(article?.researchSummary || '');
  const [outlinePlan, setOutlinePlan] = useState(article?.outlinePlan || '');
  const [editorialReviewNotes, setEditorialReviewNotes] = useState(
    article?.editorialReviewNotes || '',
  );
  const [aiAssistedDraft, setAiAssistedDraft] = useState(Boolean(article?.aiAssistedDraft));

  // URL audit status
  const [flaggedBrokenUrls, setFlaggedBrokenUrls] = useState<FlaggedUrlIssue[]>(
    article?.flaggedBrokenUrls || [],
  );
  const [manuallyVerifiedUrls, setManuallyVerifiedUrls] = useState<ManuallyVerifiedUrlRecord[]>(
    article?.manuallyVerifiedUrls || [],
  );
  const [recheckingUrls, setRecheckingUrls] = useState(false);
  const [manualVerifyTargetUrl, setManualVerifyTargetUrl] = useState<string | null>(null);
  const [manualVerifyNote, setManualVerifyNote] = useState(
    'Verified manually in browser; automated server check blocked by host.',
  );
  const [manualVerifyDate, setManualVerifyDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [verifyingManualUrl, setVerifyingManualUrl] = useState(false);

  // Unsplash curation state
  const [imageQueryTopic, setImageQueryTopic] = useState(
    article?.focusKeyword || article?.title || '',
  );
  const [unsplashPanelOpen, setUnsplashPanelOpen] = useState(false);
  const [searchingImages, setSearchingImages] = useState(false);
  const [autoApprovingImages, setAutoApprovingImages] = useState(false);
  const [autoApproveReport, setAutoApproveReport] = useState<AutoApproveArticleReport | null>(
    null,
  );
  const [imageSearchError, setImageSearchError] = useState('');
  const [searchResults, setSearchResults] = useState<UnsplashSearchResultPayload | null>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [pinterestIndex, setPinterestIndex] = useState(0);
  const [altOverrides, setAltOverrides] = useState<Record<string, string>>({});
  const [savedMedia, setSavedMedia] = useState<MediaRecord[]>([]);
  const [approvingKey, setApprovingKey] = useState<string | null>(null);

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setFlaggedBrokenUrls(article?.flaggedBrokenUrls || []);
    setManuallyVerifiedUrls(article?.manuallyVerifiedUrls || []);
  }, [article?.flaggedBrokenUrls, article?.manuallyVerifiedUrls]);

  useEffect(() => {
    if (!article?.id) return;
    let active = true;
    fetchArticleMediaRecords(article.id)
      .then((records) => {
        if (active) setSavedMedia(records);
      })
      .catch(() => {
        // Non-blocking if media query has no docs yet
      });
    return () => {
      active = false;
    };
  }, [article?.id]);

  const availableSubcategories = useMemo(() => {
    const dbSubs = categories.filter((c) => c.parentSlug === categorySlug);
    if (dbSubs.length > 0) return dbSubs;
    const taxMain = SECTION_4_TAXONOMY.find((c) => c.slug === categorySlug);
    return (
      taxMain?.subcategories.map((s, idx) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        description: s.description,
        parentId: taxMain.id,
        parentSlug: taxMain.slug,
        sortOrder: idx + 1,
        isFeatured: false,
      })) || []
    );
  }, [categories, categorySlug]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(sanitizeSlug(val));
    }
    if (!imageQueryTopic) {
      setImageQueryTopic(val);
    }
  };

  const insertHtmlSnippet = (snippet: string) => {
    setBodyHtml((prev) => `${prev.trim()}\n${snippet}\n`);
  };

  const handleFindImages = async () => {
    setUnsplashPanelOpen(true);
    setImageSearchError('');
    setSearchingImages(true);
    try {
      const topic = (
        imageQueryTopic ||
        focusKeyword ||
        title ||
        categorySlug.replace(/-/g, ' ')
      ).trim();
      const keywords = [
        ...tagsText.split(','),
        ...secondaryKeywordsText.split(','),
      ]
        .map((t) => t.trim())
        .filter(Boolean);
      const data = await searchUnsplashForArticle(topic, keywords);
      setSearchResults(data);
      setHeroIndex(0);
      setPinterestIndex(0);
      const initialAlts: Record<string, string> = {};
      [...data.heroCandidates, ...data.supportingCandidates, ...data.pinterestCandidates].forEach(
        (c) => {
          if (c.altText) initialAlts[c.unsplashPhotoId] = c.altText;
        },
      );
      setAltOverrides((prev) => ({ ...initialAlts, ...prev }));
    } catch (err) {
      setImageSearchError(err instanceof Error ? err.message : 'Unable to search Unsplash.');
    } finally {
      setSearchingImages(false);
    }
  };

  const handleApproveCandidate = async (
    slot: MediaSlot,
    candidate: UnsplashCandidate,
    insertIntoBody = false,
  ) => {
    const key = `${slot}-${candidate.unsplashPhotoId}`;
    setApprovingKey(key);
    setImageSearchError('');
    try {
      const editedAlt = (
        altOverrides[candidate.unsplashPhotoId] ||
        candidate.altText ||
        'Editorial studio photograph'
      ).trim();

      const existing = savedMedia.find(
        (m) => m.slot === slot && m.unsplashPhotoId === candidate.unsplashPhotoId,
      );

      const saved = await saveArticleMediaToFirestore({
        existingMediaId: existing?.id,
        articleId: effectiveArticleId,
        slot,
        candidate,
        altText: editedAlt,
        approvalStatus: 'approved',
        downloadTriggered: existing?.downloadTriggered || false,
      });

      setSavedMedia((prev) => {
        const filtered = prev.filter((m) => m.id !== saved.id);
        return [...filtered, saved];
      });

      if (slot === 'hero') {
        const optimizedHero = buildUnsplashImageUrl(candidate.imageUrl, {
          width: 1400,
          aspectRatio: '16:9',
          quality: 80,
        });
        setCoverImageUrl(optimizedHero);
        setCoverImageAlt(editedAlt);
        setCoverImageCreditName(saved.photographerName);
        setCoverImageCreditUrl(saved.photographerUrl);
        setCoverImageUnsplashUrl(saved.unsplashPhotoUrl);
        setCoverImageWidth(1400);
        setCoverImageHeight(788);
        setStatusMsg(
          `Hero image approved (Photo by ${saved.photographerName} on Unsplash). Save Draft or Publish to update the article.`,
        );
      } else if (slot === 'pinterest') {
        const optimizedPin = buildUnsplashImageUrl(candidate.imageUrl, {
          width: 1000,
          aspectRatio: '2:3',
          quality: 80,
        });
        setPinterestImageUrl(optimizedPin);
        setPinterestImageAlt(editedAlt);
        setPinterestImageCreditName(saved.photographerName);
        setPinterestImageCreditUrl(saved.photographerUrl);
        setPinterestImageUnsplashUrl(saved.unsplashPhotoUrl);
        setStatusMsg(
          `Pinterest 2:3 image approved (Photo by ${saved.photographerName} on Unsplash).`,
        );
      } else {
        const optimizedSupporting = buildUnsplashImageUrl(candidate.imageUrl, {
          width: 1000,
          quality: 80,
        });
        const targetHeight = Math.max(
          1,
          Math.round((1000 * (candidate.height || 800)) / (candidate.width || 1200)),
        );

        // Save in supportingImages array on article as well
        setSupportingImages((prev) => {
          const withoutDup = prev.filter((item) => item.url !== optimizedSupporting);
          return [
            ...withoutDup,
            {
              url: optimizedSupporting,
              alt: editedAlt,
              creditName: saved.photographerName,
              creditUrl: saved.photographerUrl,
              unsplashUrl: saved.unsplashPhotoUrl,
              width: 1000,
              height: targetHeight,
            },
          ].slice(0, 6);
        });

        if (insertIntoBody) {
          const figureHtml = `\n<figure>\n  <img src="${escapeAttr(optimizedSupporting)}" alt="${escapeAttr(editedAlt)}" width="1000" height="${targetHeight}" loading="lazy" />\n  <figcaption>Photo by <a href="${escapeAttr(addUnsplashUtmParams(saved.photographerUrl))}" target="_blank" rel="noopener noreferrer">${escapeAttr(saved.photographerName)}</a> on <a href="${escapeAttr(addUnsplashUtmParams(saved.unsplashPhotoUrl))}" target="_blank" rel="noopener noreferrer">Unsplash</a></figcaption>\n</figure>\n`;
          setBodyHtml((prev) => `${prev.trim()}\n${figureHtml}`.trim());
        }
        setStatusMsg('Supporting image approved and added to supporting gallery & article body.');
      }
    } catch (err) {
      setImageSearchError(err instanceof Error ? err.message : 'Failed to approve image.');
    } finally {
      setApprovingKey(null);
    }
  };

  const handleRejectCandidate = async (slot: MediaSlot, candidate: UnsplashCandidate) => {
    const key = `${slot}-${candidate.unsplashPhotoId}`;
    setApprovingKey(key);
    try {
      const existing = savedMedia.find(
        (m) => m.slot === slot && m.unsplashPhotoId === candidate.unsplashPhotoId,
      );
      const saved = await saveArticleMediaToFirestore({
        existingMediaId: existing?.id,
        articleId: effectiveArticleId,
        slot,
        candidate,
        altText: altOverrides[candidate.unsplashPhotoId] || candidate.altText || 'Rejected candidate',
        approvalStatus: 'rejected',
        downloadTriggered: existing?.downloadTriggered || false,
      });
      setSavedMedia((prev) => [...prev.filter((m) => m.id !== saved.id), saved]);
    } catch {
      // Non-fatal
    } finally {
      setApprovingKey(null);
    }
  };

  const approvedSupportingCount = Math.max(
    supportingImages.length,
    savedMedia.filter((m) => m.slot === 'supporting' && m.approvalStatus === 'approved').length,
  );

  const activeHeroCandidate =
    searchResults && searchResults.heroCandidates.length > 0
      ? searchResults.heroCandidates[heroIndex % searchResults.heroCandidates.length]
      : null;

  const activePinterestCandidate =
    searchResults && searchResults.pinterestCandidates.length > 0
      ? searchResults.pinterestCandidates[
          pinterestIndex % searchResults.pinterestCandidates.length
        ]
      : null;

  const toggleItem = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
    max: number,
  ) => {
    setter(
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value].slice(0, max),
    );
  };

  const addQuickTag = (tagName: string) => {
    const current = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (!current.some((t) => t.toLowerCase() === tagName.toLowerCase())) {
      setTagsText([...current, tagName].slice(0, 10).join(', '));
    }
  };

  const handleAutoSuggestLinks = () => {
    const draftContext = {
      id: effectiveArticleId,
      slug: slug || sanitizeSlug(title),
      categorySlug,
      subcategorySlug: subcategorySlug || null,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      focusKeyword,
      secondaryKeywords: secondaryKeywordsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      relatedTopics: relatedTopicsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };

    const suggestedArts = suggestRelatedArticles(draftContext, allArticles, 3).map((a) => a.slug);
    const suggestedRes = suggestRelatedResources(draftContext, resources, 3).map((r) => r.slug);

    if (suggestedArts.length > 0) {
      setRelatedArticleSlugs((prev) =>
        Array.from(new Set([...prev, ...suggestedArts])).slice(0, 6),
      );
    }
    if (suggestedRes.length > 0) {
      setRelatedResourceSlugs((prev) =>
        Array.from(new Set([...prev, ...suggestedRes])).slice(0, 6),
      );
    }
    setStatusMsg(
      suggestedArts.length > 0 || suggestedRes.length > 0
        ? `Suggested ${suggestedArts.length} related article(s) and ${suggestedRes.length} resource(s) from topical clusters.`
        : 'No published topical matches found yet for auto-suggestion. You can select links manually.',
    );
  };

  const handleAutoApproveImages = async () => {
    if (!article?.id) {
      setErrorMsg('Save the article draft first so pending Unsplash media candidates exist.');
      return;
    }
    setAutoApprovingImages(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const { reports } = await autoApproveImagesViaApi([article.id]);
      const report = reports[0] || null;
      setAutoApproveReport(report);

      const refreshedMedia = await fetchArticleMediaRecords(article.id);
      setSavedMedia(refreshedMedia);

      if (report) {
        const heroItem = report.approved.find((a) => a.slot === 'hero');
        if (heroItem) {
          const heroMedia = refreshedMedia.find((m) => m.id === heroItem.mediaId);
          setCoverImageUrl(heroItem.imageUrl);
          setCoverImageAlt(heroItem.altText);
          setCoverImageCreditName(heroItem.photographerName);
          if (heroMedia) {
            setCoverImageCreditUrl(heroMedia.photographerUrl);
            setCoverImageUnsplashUrl(heroMedia.unsplashPhotoUrl);
          }
          setCoverImageWidth(1400);
          setCoverImageHeight(788);
        }

        const pinItem = report.approved.find((a) => a.slot === 'pinterest');
        if (pinItem) {
          const pinMedia = refreshedMedia.find((m) => m.id === pinItem.mediaId);
          setPinterestImageUrl(pinItem.imageUrl);
          setPinterestImageAlt(pinItem.altText);
          setPinterestImageCreditName(pinItem.photographerName);
          if (pinMedia) {
            setPinterestImageCreditUrl(pinMedia.photographerUrl);
            setPinterestImageUnsplashUrl(pinMedia.unsplashPhotoUrl);
          }
        }

        const supItems = report.approved.filter((a) => a.slot === 'supporting');
        if (supItems.length > 0) {
          setSupportingImages((prev) => {
            const existingKeys = new Set(prev.map((i) => i.url.split('?')[0]));
            const additions: SupportingImageItem[] = [];
            for (const s of supItems) {
              const base = s.imageUrl.split('?')[0];
              if (existingKeys.has(base)) continue;
              existingKeys.add(base);
              const med = refreshedMedia.find((m) => m.id === s.mediaId);
              const targetH = med
                ? Math.max(1, Math.round((1000 * (med.height || 800)) / (med.width || 1200)))
                : 667;
              additions.push({
                url: s.imageUrl,
                alt: s.altText,
                creditName: s.photographerName,
                ...(med?.photographerUrl ? { creditUrl: med.photographerUrl } : {}),
                ...(med?.unsplashPhotoUrl ? { unsplashUrl: med.unsplashPhotoUrl } : {}),
                width: 1000,
                height: targetH,
              });
            }
            return [...prev, ...additions].slice(0, 6);
          });
        }

        setStatusMsg(
          `Auto-approved ${report.approved.length} image(s) (${report.skipped.length} skipped). Article remains ${article.status} until published manually.`,
        );
      }

      await onSaved(article.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to auto-approve images.');
    } finally {
      setAutoApprovingImages(false);
    }
  };

  const handleMarkUrlManuallyVerified = async (targetUrl: string) => {
    if (!article?.id) return;
    setVerifyingManualUrl(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await markUrlManuallyVerifiedViaApi({
        articleId: article.id,
        url: targetUrl,
        note: manualVerifyNote,
        verifiedDate: manualVerifyDate,
      });
      setFlaggedBrokenUrls(res.flaggedBrokenUrls);
      setManuallyVerifiedUrls(res.manuallyVerifiedUrls);
      setManualVerifyTargetUrl(null);
      setStatusMsg(`Marked ${targetUrl} as manually verified (${manualVerifyDate}).`);
      await onSaved(article.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to mark URL as manually verified.',
      );
    } finally {
      setVerifyingManualUrl(false);
    }
  };

  const handleRecheckUrls = async () => {
    if (!article?.id) return;
    setRecheckingUrls(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await recheckArticleUrlsViaApi(article.id);
      setFlaggedBrokenUrls(res.flaggedBrokenUrls);
      const manualSuffix =
        res.skippedManualUrls && res.skippedManualUrls.length > 0
          ? ` (${res.skippedManualUrls.length} manually verified URL preserved)`
          : '';
      if (res.flaggedBrokenUrls.length === 0) {
        setStatusMsg(
          `Checked ${res.checkedCount} external URL(s): all returned HTTP 200${manualSuffix}.`,
        );
      } else {
        setErrorMsg(
          `Checked ${res.checkedCount} URL(s): ${res.flaggedBrokenUrls.length} still failed to return HTTP 200${manualSuffix}.`,
        );
      }
      await onSaved(article.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to re-check article URLs.');
    } finally {
      setRecheckingUrls(false);
    }
  };

  const handleSave = async (targetStatus: ArticleStatusValue) => {
    setErrorMsg('');
    setStatusMsg('');

    if (targetStatus === ArticleStatus.PUBLISHED) {
      const linkedAffs = affiliates.filter((a) => affiliateIds.includes(a.id));
      const check = validateArticlePublishEligibility(
        {
          id: effectiveArticleId,
          title: title || 'Untitled Article',
          coverImageUrl,
          coverImageAlt,
          flaggedBrokenUrls,
          affiliateIds,
        },
        savedMedia,
        linkedAffs,
      );
      if (!check.eligible) {
        setErrorMsg(`Cannot publish article yet: ${check.reasons.join(' ')}`);
        return;
      }
    }

    setSaving(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const secondaryKeywords = secondaryKeywordsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const relatedTopics = relatedTopicsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const pinterestKeywords = pinterestKeywordsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const savedId = await saveArticleToFirestore({
        id: article?.id,
        createWithId: article?.id ? undefined : draftArticleId,
        previousSlug: article?.slug,
        title,
        slug: slug || sanitizeSlug(title),
        subtitle,
        excerpt,
        introduction,
        bodyHtml,
        coverImageUrl,
        coverImageAlt,
        coverImageCreditName,
        coverImageCreditUrl,
        coverImageUnsplashUrl,
        coverImageWidth,
        coverImageHeight,
        supportingImages,
        pinterestImageUrl,
        pinterestImageAlt,
        pinterestImageCreditName,
        pinterestImageCreditUrl,
        pinterestImageUnsplashUrl,
        pinterestTitle,
        pinterestDescription,
        pinterestKeywords,
        pinterestOverlayText,
        categorySlug,
        subcategorySlug: subcategorySlug || null,
        tags,
        focusKeyword,
        secondaryKeywords,
        relatedTopics,
        authorName,
        authorProfile,
        status: targetStatus,
        isFeatured,
        isEditorPick,
        showAdPlacements,
        seoTitle,
        seoDescription,
        canonicalUrl,
        ogTitle,
        ogDescription,
        ogImage,
        schemaType,
        quickAnswer,
        keyTakeaways: keyTakeaways.map((k) => k.trim()).filter(Boolean),
        faqItems: faqItems.filter((f) => f.question.trim() && f.answer.trim()),
        sourceReferences: sourceReferences
          .map((s) => ({
            label: s.label.trim(),
            url: s.url.trim(),
            ...(s.publisher?.trim() ? { publisher: s.publisher.trim() } : {}),
          }))
          .filter((s) => s.label && s.url),
        relatedArticleSlugs,
        relatedResourceSlugs,
        affiliateIds,
        searchIntent,
        researchSummary,
        outlinePlan,
        editorialReviewNotes,
        aiAssistedDraft,
        existingPublishedAt: article?.publishedAt,
      });
      setStatusMsg(`Saved as ${targetStatus.replace('_', ' ')}.`);
      await onSaved(savedId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save article.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!article) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await deleteArticleFromFirestore(article.id);
      setConfirmDelete(false);
      await onDeleted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete article.');
    } finally {
      setSaving(false);
    }
  };

  const copyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback ignored in restricted environments
    }
  };

  const originBase =
    typeof window !== 'undefined' ? window.location.origin : 'https://folioandform.press';
  const pinPack = buildPinterestCopyPack(
    {
      title: title || 'Untitled Article',
      slug: slug || sanitizeSlug(title),
      excerpt,
      pinterestTitle,
      pinterestDescription,
      pinterestKeywords: pinterestKeywordsText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      pinterestOverlayText,
      pinterestImageUrl,
      pinterestImageCreditName,
      pinterestImageCreditUrl,
      pinterestImageUnsplashUrl,
    },
    originBase,
  );

  const duplicateHeroAndPinterest =
    Boolean(coverImageUrl && pinterestImageUrl) &&
    coverImageUrl.split('?')[0] === pinterestImageUrl.split('?')[0];

  const readinessChecks = [
    { label: 'Research summary filled', done: researchSummary.trim().length > 10 },
    { label: 'Structured outline planned', done: outlinePlan.trim().length > 10 },
    { label: 'Introduction written', done: introduction.trim().length > 15 },
    { label: 'Approved Unsplash 16:9 hero photo', done: Boolean(coverImageUrl) },
    { label: 'Approved supporting photos (3–6)', done: approvedSupportingCount >= 3 },
    { label: 'Distinct 2:3 Pinterest image chosen', done: Boolean(pinterestImageUrl) && !duplicateHeroAndPinterest },
    { label: 'Focus keyword & SEO title/desc set', done: Boolean(focusKeyword.trim() && seoTitle.trim() && seoDescription.trim()) },
    { label: 'Editorial review notes updated', done: editorialReviewNotes.trim().length > 5 },
  ];

  const previewHtml = sanitizeRichHtml(bodyHtml);
  const previewToc = extractTocAndDecorateHtml(previewHtml);
  const unapprovedSelectedAffiliates = affiliateIds
    .map((id) => affiliates.find((a) => a.id === id))
    .filter((a): a is AffiliateLinkRecord => Boolean(a && !isAffiliateReadyForPublic(a)));

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E3DDD3] pb-5">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#625D56]">
            {article ? `Editing · ${article.status}` : 'New Editorial Dispatch'}
          </p>
          <h2 className="font-serif text-2xl font-medium text-[#1A1917] mt-1">
            {title || (article ? article.title : 'Create Article')}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {article?.id && (
            <button
              type="button"
              onClick={handleAutoApproveImages}
              disabled={autoApprovingImages}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#1A1917] bg-[#FFFFFF] text-[#1A1917] hover:bg-[#F2EEE6] transition-colors disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              {autoApprovingImages ? 'Auto-approving…' : 'Auto-approve images'}
            </button>
          )}
          <button
            type="button"
            onClick={handleFindImages}
            disabled={searchingImages}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#1B3B6F] bg-[#FFFFFF] text-[#1B3B6F] hover:bg-[#1B3B6F] hover:text-[#FBF9F5] transition-colors disabled:opacity-50"
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            {searchingImages ? 'Searching Unsplash…' : 'Find images'}
          </button>
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917]"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            Preview
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-medium border border-[#E3DDD3] bg-[#FFFFFF] text-[#625D56] hover:text-[#1A1917]"
          >
            Back to List
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="border border-red-300 bg-red-50 p-4 text-xs text-red-900">
          {errorMsg}
        </div>
      )}
      {flaggedBrokenUrls.length > 0 && (
        <div
          role="alert"
          className="border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-800" aria-hidden="true" />
              {flaggedBrokenUrls.length} External URL(s) Did Not Return HTTP 200 (Publishing Blocked)
            </p>
            {article?.id && (
              <button
                type="button"
                disabled={recheckingUrls}
                onClick={handleRecheckUrls}
                className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold border border-amber-800 bg-[#FFFFFF] text-amber-950 hover:bg-amber-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${recheckingUrls ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {recheckingUrls ? 'Re-checking…' : 'Re-check URLs'}
              </button>
            )}
          </div>
          <ul className="space-y-2 text-[11px]">
            {flaggedBrokenUrls.map((item) => (
              <li key={item.url} className="border border-amber-200 bg-[#FFFFFF]/70 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono break-all">
                    {item.url} — {item.status !== null ? `HTTP ${item.status}` : item.error || 'Request failed'}
                  </span>
                  {article?.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualVerifyTargetUrl((prev) => (prev === item.url ? null : item.url));
                        setManualVerifyDate(new Date().toISOString().slice(0, 10));
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold border border-amber-800 bg-[#FFFFFF] text-amber-950 hover:bg-amber-100 shrink-0"
                    >
                      Mark URL as manually verified
                    </button>
                  )}
                </div>
                {manualVerifyTargetUrl === item.url && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-amber-200">
                    <input
                      type="text"
                      aria-label={`Verification note for ${item.url}`}
                      value={manualVerifyNote}
                      onChange={(e) => setManualVerifyNote(e.target.value)}
                      placeholder="Short note (e.g., Opens in browser; host returns 403 to bots)"
                      className="sm:col-span-7 px-2.5 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917]"
                    />
                    <input
                      type="date"
                      aria-label={`Verification date for ${item.url}`}
                      value={manualVerifyDate}
                      onChange={(e) => setManualVerifyDate(e.target.value)}
                      className="sm:col-span-3 px-2.5 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917]"
                    />
                    <button
                      type="button"
                      disabled={verifyingManualUrl || manualVerifyNote.trim().length < 2}
                      onClick={() => handleMarkUrlManuallyVerified(item.url)}
                      className="sm:col-span-2 px-3 py-1.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
                    >
                      {verifyingManualUrl ? 'Saving…' : 'Confirm'}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {manuallyVerifiedUrls.length > 0 && (
        <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[#1A1917]">
              Manually Verified URL Override(s) ({manuallyVerifiedUrls.length})
            </p>
            {article?.id && (
              <button
                type="button"
                disabled={recheckingUrls}
                onClick={handleRecheckUrls}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917] hover:border-[#1A1917] disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${recheckingUrls ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {recheckingUrls ? 'Re-checking other URLs…' : 'Re-check Other URLs'}
              </button>
            )}
          </div>
          <ul className="space-y-1 text-[11px] text-[#625D56]">
            {manuallyVerifiedUrls.map((entry) => (
              <li key={entry.url} className="font-mono">
                <span className="text-[#1A1917]">{entry.url}</span> — {entry.note} ({entry.verifiedDate})
              </li>
            ))}
          </ul>
        </div>
      )}
      {statusMsg && (
        <div role="status" className="border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
          {statusMsg}
        </div>
      )}
      {autoApproveReport && (
        <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-[#1A1917]">
              Auto-approve Images Report ({autoApproveReport.approved.length} approved · {autoApproveReport.skipped.length} skipped)
            </p>
            <button
              type="button"
              onClick={() => setAutoApproveReport(null)}
              className="text-[11px] text-[#625D56] hover:text-[#1A1917]"
            >
              Dismiss
            </button>
          </div>
          {autoApproveReport.approved.length > 0 && (
            <ul className="space-y-1.5 text-[11px]">
              {autoApproveReport.approved.map((item) => (
                <li key={item.mediaId} className="border-l-2 border-emerald-600 pl-2.5">
                  <span className="font-mono uppercase text-[#1B3B6F]">{item.slot}</span> ·{' '}
                  <strong>{item.unsplashPhotoId}</strong> (Photo by {item.photographerName}) —{' '}
                  <span className="text-[#625D56]">Alt:</span> “{item.altText}”
                </li>
              ))}
            </ul>
          )}
          {autoApproveReport.skipped.length > 0 && (
            <div className="pt-1 border-t border-[#E3DDD3] space-y-1 text-[11px] text-[#625D56]">
              <p className="font-semibold text-[#1A1917]">Skipped candidates:</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {autoApproveReport.skipped.map((sk) => (
                  <li key={sk.mediaId}>
                    [{sk.slot}] {sk.unsplashPhotoId}: {sk.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {autoApproveReport.warnings.length > 0 && (
            <p className="text-[11px] text-amber-800">{autoApproveReport.warnings.join(' ')}</p>
          )}
        </div>
      )}

      {/* Unsplash Image Curation Panel */}
      {unsplashPanelOpen && (
        <section
          aria-label="Unsplash Image Search and Approval"
          className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3DDD3] pb-4">
            <div>
              <h3 className="font-serif text-xl font-medium text-[#1A1917]">
                Unsplash Editorial Image Curation
              </h3>
              <p className="text-xs text-[#625D56] mt-1">
                Hotlinked directly from Unsplash CDN. Preview, edit alt text, and explicitly approve 1 hero (16:9), 3–6 supporting images, and 1 portrait (2:3) for Pinterest. Nothing is auto-published.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUnsplashPanelOpen(false)}
              aria-label="Close image curation panel"
              className="p-1.5 text-[#625D56] hover:text-[#1A1917]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label htmlFor="unsplash-topic" className="sr-only">
                Focus topic for Unsplash search
              </label>
              <input
                id="unsplash-topic"
                type="text"
                value={imageQueryTopic}
                onChange={(e) => setImageQueryTopic(e.target.value)}
                placeholder="Focus topic (e.g., typography studio desk, packaging paper)"
                className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
              />
            </div>
            <button
              type="button"
              onClick={handleFindImages}
              disabled={searchingImages}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              {searchingImages ? 'Searching…' : 'Search Unsplash'}
            </button>
          </div>

          <p className="text-[11px] text-[#625D56] bg-[#FBF9F5] border border-[#E3DDD3] px-3.5 py-2">
            <strong>Editorial Accuracy Check:</strong> Edit alt text to describe what the photograph genuinely shows. Never claim a stock photo depicts a specific product, tool, or brand unless it truly does.
          </p>

          {imageSearchError && (
            <div role="alert" className="border border-red-300 bg-red-50 p-3 text-xs text-red-900">
              {imageSearchError}
            </div>
          )}

          {searchResults && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#625D56]">
                <span>
                  {searchResults.cached ? 'Served from 20m server cache' : 'Live Unsplash response'}
                  {searchResults.rateLimitRemaining !== null
                    ? ` · Rate limit remaining: ${searchResults.rateLimitRemaining}`
                    : ''}
                </span>
                <span>
                  Approved supporting images: {approvedSupportingCount} (recommended 3–6)
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 border border-[#E3DDD3] p-4 space-y-3 bg-[#FBF9F5]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#1A1917]">
                      1. Landscape Hero (16:9)
                    </span>
                    {searchResults.heroCandidates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setHeroIndex((i) => i + 1)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B6F] hover:underline"
                      >
                        <RefreshCw className="w-3 h-3" aria-hidden="true" />
                        Replace Candidate
                      </button>
                    )}
                  </div>

                  {activeHeroCandidate ? (
                    <>
                      <div className="aspect-[16/9] overflow-hidden border border-[#E3DDD3] bg-[#F2EEE6]">
                        <img
                          src={buildUnsplashImageUrl(activeHeroCandidate.imageUrl, {
                            width: 900,
                            aspectRatio: '16:9',
                            quality: 80,
                          })}
                          alt={
                            altOverrides[activeHeroCandidate.unsplashPhotoId] ||
                            activeHeroCandidate.altText
                          }
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="text-[11px] text-[#625D56]">
                        Photo by{' '}
                        <a
                          href={activeHeroCandidate.photographerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          {activeHeroCandidate.photographerName}
                        </a>{' '}
                        on{' '}
                        <a
                          href={activeHeroCandidate.unsplashPhotoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          Unsplash
                        </a>{' '}
                        ({activeHeroCandidate.width}×{activeHeroCandidate.height})
                      </p>
                      <input
                        type="text"
                        aria-label="Hero image alt text"
                        value={altOverrides[activeHeroCandidate.unsplashPhotoId] || ''}
                        onChange={(e) =>
                          setAltOverrides((prev) => ({
                            ...prev,
                            [activeHeroCandidate.unsplashPhotoId]: e.target.value,
                          }))
                        }
                        placeholder="Describe what the photo depicts…"
                        className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                      />
                      <button
                        type="button"
                        disabled={
                          approvingKey === `hero-${activeHeroCandidate.unsplashPhotoId}`
                        }
                        onClick={() => handleApproveCandidate('hero', activeHeroCandidate)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        {approvingKey === `hero-${activeHeroCandidate.unsplashPhotoId}`
                          ? 'Approving…'
                          : 'Approve as Hero (16:9)'}
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-[#625D56]">No landscape candidates returned.</p>
                  )}
                </div>

                <div className="lg:col-span-5 border border-[#E3DDD3] p-4 space-y-3 bg-[#FBF9F5]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#1A1917]">
                      3. Portrait for Pinterest (2:3)
                    </span>
                    {searchResults.pinterestCandidates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPinterestIndex((i) => i + 1)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B6F] hover:underline"
                      >
                        <RefreshCw className="w-3 h-3" aria-hidden="true" />
                        Replace Candidate
                      </button>
                    )}
                  </div>

                  {activePinterestCandidate ? (
                    <>
                      <div className="aspect-[2/3] max-h-64 mx-auto overflow-hidden border border-[#E3DDD3] bg-[#F2EEE6]">
                        <img
                          src={buildUnsplashImageUrl(activePinterestCandidate.imageUrl, {
                            width: 600,
                            aspectRatio: '2:3',
                            quality: 80,
                          })}
                          alt={
                            altOverrides[activePinterestCandidate.unsplashPhotoId] ||
                            activePinterestCandidate.altText
                          }
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="text-[11px] text-[#625D56]">
                        Photo by{' '}
                        <a
                          href={activePinterestCandidate.photographerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          {activePinterestCandidate.photographerName}
                        </a>{' '}
                        on{' '}
                        <a
                          href={activePinterestCandidate.unsplashPhotoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          Unsplash
                        </a>
                      </p>
                      <input
                        type="text"
                        aria-label="Pinterest portrait image alt text"
                        value={altOverrides[activePinterestCandidate.unsplashPhotoId] || ''}
                        onChange={(e) =>
                          setAltOverrides((prev) => ({
                            ...prev,
                            [activePinterestCandidate.unsplashPhotoId]: e.target.value,
                          }))
                        }
                        placeholder="Describe what the photo depicts…"
                        className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                      />
                      <button
                        type="button"
                        disabled={
                          approvingKey === `pinterest-${activePinterestCandidate.unsplashPhotoId}`
                        }
                        onClick={() =>
                          handleApproveCandidate('pinterest', activePinterestCandidate)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        {approvingKey ===
                        `pinterest-${activePinterestCandidate.unsplashPhotoId}`
                          ? 'Approving…'
                          : 'Approve for Pinterest (2:3)'}
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-[#625D56]">No portrait candidates returned.</p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1A1917]">
                  2. Supporting Article Images (Preview &amp; Approve 3–6)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {searchResults.supportingCandidates.slice(0, 6).map((cand) => {
                    const savedRec = savedMedia.find(
                      (m) =>
                        m.slot === 'supporting' && m.unsplashPhotoId === cand.unsplashPhotoId,
                    );
                    const isApproved = savedRec?.approvalStatus === 'approved';
                    const isRejected = savedRec?.approvalStatus === 'rejected';
                    const isBusy =
                      approvingKey === `supporting-${cand.unsplashPhotoId}`;

                    return (
                      <div
                        key={cand.unsplashPhotoId}
                        className={`border p-3 space-y-2.5 ${
                          isApproved
                            ? 'border-emerald-400 bg-emerald-50/40'
                            : isRejected
                              ? 'border-[#E3DDD3] opacity-55 bg-[#FBF9F5]'
                              : 'border-[#E3DDD3] bg-[#FBF9F5]'
                        }`}
                      >
                        <div className="aspect-[4/3] overflow-hidden border border-[#E3DDD3] bg-[#F2EEE6]">
                          <img
                            src={buildUnsplashImageUrl(cand.imageUrl, {
                              width: 600,
                              aspectRatio: '4:3',
                              quality: 80,
                            })}
                            alt={altOverrides[cand.unsplashPhotoId] || cand.altText}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <p className="text-[11px] text-[#625D56] truncate">
                          Photo by{' '}
                          <a
                            href={cand.photographerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                          >
                            {cand.photographerName}
                          </a>{' '}
                          on{' '}
                          <a
                            href={cand.unsplashPhotoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                          >
                            Unsplash
                          </a>
                        </p>
                        <input
                          type="text"
                          aria-label={`Alt text for ${cand.photographerName} photo`}
                          value={altOverrides[cand.unsplashPhotoId] || ''}
                          onChange={(e) =>
                            setAltOverrides((prev) => ({
                              ...prev,
                              [cand.unsplashPhotoId]: e.target.value,
                            }))
                          }
                          placeholder="Editable alt text…"
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleApproveCandidate('supporting', cand, true)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            {isApproved ? 'Approved · Add Again' : 'Approve & Add'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRejectCandidate('supporting', cand)}
                            className="px-2 py-1.5 text-[11px] text-[#625D56] hover:text-red-700"
                          >
                            Skip
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Segmented Workspace Tabs */}
      <div className="border-b border-[#E3DDD3] flex flex-wrap gap-1">
        {(
          [
            { key: 'content', label: '1. Draft & Article Structure' },
            { key: 'seo', label: '2. SEO, Open Graph & Schema' },
            { key: 'pinterest', label: '3. Pinterest Studio' },
            { key: 'workflow', label: '4. AI Workflow & Checklist' },
          ] as Array<{ key: EditorTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2.5 text-xs font-medium border-t border-x transition-colors ${
              activeTab === tab.key
                ? 'border-[#E3DDD3] bg-[#FFFFFF] text-[#1B3B6F] font-semibold -mb-px pb-[11px]'
                : 'border-transparent text-[#625D56] hover:text-[#1A1917]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-6">
          {activeTab === 'content' && (
            <div className="space-y-5 border border-[#E3DDD3] bg-[#FFFFFF] p-6">
              <div>
                <label htmlFor="art-title" className="block text-xs font-medium text-[#1A1917] mb-1.5">
                  Headline (H1) *
                </label>
                <input
                  id="art-title"
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g., 20 Hand-Drawn Logo Design Ideas That Make Brands Feel Human"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="art-slug" className="block text-xs font-medium text-[#1A1917] mb-1.5">
                    URL Slug * (slug edits create a 301 redirect automatically)
                  </label>
                  <input
                    id="art-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(sanitizeSlug(e.target.value));
                    }}
                    placeholder="hand-drawn-logo-design-ideas"
                    className="w-full px-3.5 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
                  />
                </div>

                <div>
                  <label htmlFor="art-author" className="block text-xs font-medium text-[#1A1917] mb-1.5">
                    Author Byline *
                  </label>
                  <input
                    id="art-author"
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="art-author-profile" className="block text-xs font-medium text-[#1A1917] mb-1.5">
                  Author Profile / Studio Role
                </label>
                <input
                  id="art-author-profile"
                  type="text"
                  value={authorProfile}
                  onChange={(e) => setAuthorProfile(e.target.value)}
                  placeholder="e.g., Editorial Brand & Identity Research Desk"
                  className="w-full px-3.5 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
                />
              </div>

              <div>
                <label htmlFor="art-subtitle" className="block text-xs font-medium text-[#1A1917] mb-1.5">
                  Editorial Subtitle / Deck
                </label>
                <input
                  id="art-subtitle"
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
                />
              </div>

              <div>
                <label htmlFor="art-excerpt" className="block text-xs font-medium text-[#1A1917] mb-1.5">
                  Short Card Description / Excerpt * (10–500 chars)
                </label>
                <textarea
                  id="art-excerpt"
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
                />
              </div>

              <div>
                <label htmlFor="art-intro" className="block text-xs font-medium text-[#1A1917] mb-1.5">
                  Lead Introduction Paragraph
                </label>
                <textarea
                  id="art-intro"
                  rows={3}
                  value={introduction}
                  onChange={(e) => setIntroduction(e.target.value)}
                  placeholder="Short, clear opening paragraph introducing reader value before H2 sections."
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="art-body" className="text-xs font-medium text-[#1A1917]">
                    Main Article Content HTML * (TOC builds automatically from H2/H3)
                  </label>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                    {[
                      { label: '+ H2', code: '<h2>Section Heading</h2>' },
                      { label: '+ H3', code: '<h3>Subheading</h3>' },
                      { label: '+ List', code: '<ul>\n  <li>Practical studio point</li>\n</ul>' },
                      { label: '+ Quote', code: '<blockquote><p>Editorial insight here.</p></blockquote>' },
                      {
                        label: '+ Table',
                        code: '<table>\n  <thead><tr><th>Option</th><th>Best For</th></tr></thead>\n  <tbody><tr><td>Example</td><td>Studio teams</td></tr></tbody>\n</table>',
                      },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => insertHtmlSnippet(btn.code)}
                        className="px-2 py-0.5 border border-[#E3DDD3] bg-[#FBF9F5] hover:border-[#1A1917]"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  id="art-body"
                  rows={14}
                  value={bodyHtml}
                  onChange={(e) => setBodyHtml(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917] leading-relaxed"
                />
              </div>

              {/* Quick Answer & Key Takeaways */}
              <div className="pt-5 border-t border-[#E3DDD3] space-y-4">
                <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                  Quick Answer &amp; Key Takeaways Box
                </h3>
                <div>
                  <label htmlFor="art-quick-ans" className="block text-xs font-medium text-[#1A1917] mb-1">
                    Quick Answer (2–3 concise sentences shown above the article)
                  </label>
                  <textarea
                    id="art-quick-ans"
                    rows={2}
                    value={quickAnswer}
                    onChange={(e) => setQuickAnswer(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#1A1917]">
                      Key Takeaways ({keyTakeaways.length}/8)
                    </span>
                    {keyTakeaways.length < 8 && (
                      <button
                        type="button"
                        onClick={() => setKeyTakeaways((prev) => [...prev, ''])}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B3B6F] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Add Takeaway
                      </button>
                    )}
                  </div>
                  {keyTakeaways.map((point, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={point}
                        aria-label={`Key takeaway ${idx + 1}`}
                        onChange={(e) =>
                          setKeyTakeaways((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item)),
                          )
                        }
                        className="flex-1 px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                      />
                      <button
                        type="button"
                        aria-label="Remove takeaway"
                        onClick={() =>
                          setKeyTakeaways((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-xs text-[#625D56] hover:text-red-700 p-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Approved Supporting Images Gallery */}
              {supportingImages.length > 0 && (
                <div className="pt-5 border-t border-[#E3DDD3] space-y-3">
                  <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                    Approved Supporting Gallery Plates ({supportingImages.length}/6)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {supportingImages.map((img, idx) => (
                      <div key={idx} className="border border-[#E3DDD3] bg-[#FBF9F5] p-3 space-y-2">
                        <img
                          src={img.url}
                          alt={img.alt}
                          className="w-full aspect-[4/3] object-cover border border-[#E3DDD3]"
                        />
                        <input
                          type="text"
                          value={img.alt}
                          aria-label={`Alt text for supporting image ${idx + 1}`}
                          onChange={(e) =>
                            setSupportingImages((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, alt: e.target.value } : item,
                              ),
                            )
                          }
                          className="w-full px-2.5 py-1 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                        />
                        <div className="flex items-center justify-between text-[11px] text-[#625D56]">
                          <span className="truncate">
                            {img.creditName ? `Photo by ${img.creditName}` : 'Unsplash Plate'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSupportingImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-red-700 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* FAQ Questions & Answers Builder */}
              <div className="pt-5 border-t border-[#E3DDD3] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                    FAQ Questions &amp; Answers ({faqItems.length}/12)
                  </h3>
                  {faqItems.length < 12 && (
                    <button
                      type="button"
                      onClick={() =>
                        setFaqItems((prev) => [...prev, { question: '', answer: '' }])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B3B6F] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add FAQ
                    </button>
                  )}
                </div>
                {faqItems.map((faq, idx) => (
                  <div key={idx} className="border border-[#E3DDD3] bg-[#FBF9F5] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Reader question…"
                        value={faq.question}
                        onChange={(e) =>
                          setFaqItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, question: e.target.value } : item,
                            ),
                          )
                        }
                        className="flex-1 px-3 py-1.5 text-xs font-medium border border-[#E3DDD3] bg-[#FFFFFF]"
                      />
                      <button
                        type="button"
                        onClick={() => setFaqItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-red-700 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Clear, honest editorial answer…"
                      value={faq.answer}
                      onChange={(e) =>
                        setFaqItems((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, answer: e.target.value } : item,
                          ),
                        )
                      }
                      className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'seo' && (
            <div className="space-y-5 border border-[#E3DDD3] bg-[#FFFFFF] p-6">
              <h3 className="font-serif text-xl font-medium text-[#1A1917]">
                SEO, Keywords, Open Graph &amp; Structured Schema
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="art-focus-kw" className="block text-xs font-medium text-[#1A1917] mb-1">
                    Focus Keyword / Topic
                  </label>
                  <input
                    id="art-focus-kw"
                    type="text"
                    value={focusKeyword}
                    onChange={(e) => setFocusKeyword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                  />
                </div>

                <div>
                  <label htmlFor="art-schema-type" className="block text-xs font-medium text-[#1A1917] mb-1">
                    Article Schema Type
                  </label>
                  <select
                    id="art-schema-type"
                    value={schemaType}
                    onChange={(e) =>
                      setSchemaType(
                        e.target.value as
                          | 'Article'
                          | 'BlogPosting'
                          | 'HowTo'
                          | 'FAQPage'
                          | 'Review',
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                  >
                    <option value="BlogPosting">BlogPosting (Editorial Standard)</option>
                    <option value="Article">Article (General)</option>
                    <option value="HowTo">HowTo (Step-by-Step Guide)</option>
                    <option value="FAQPage">FAQPage</option>
                    <option value="Review">Review / Hardware Comparison</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="art-sec-kw" className="block text-xs font-medium text-[#1A1917] mb-1">
                    Secondary Keywords (comma-separated)
                  </label>
                  <input
                    id="art-sec-kw"
                    type="text"
                    value={secondaryKeywordsText}
                    onChange={(e) => setSecondaryKeywordsText(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                  />
                </div>
                <div>
                  <label htmlFor="art-rel-topics" className="block text-xs font-medium text-[#1A1917] mb-1">
                    Related Topics (comma-separated)
                  </label>
                  <input
                    id="art-rel-topics"
                    type="text"
                    value={relatedTopicsText}
                    onChange={(e) => setRelatedTopicsText(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="art-seo-title" className="block text-xs font-medium text-[#1A1917] mb-1">
                  SEO Title ({seoTitle.length} chars)
                </label>
                <input
                  id="art-seo-title"
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              <div>
                <label htmlFor="art-seo-desc" className="block text-xs font-medium text-[#1A1917] mb-1">
                  SEO Meta Description ({seoDescription.length} chars)
                </label>
                <textarea
                  id="art-seo-desc"
                  rows={2}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              <div>
                <label htmlFor="art-canonical" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Canonical URL Override (leave blank for automatic /blog/{slug || 'slug'})
                </label>
                <input
                  id="art-canonical"
                  type="text"
                  value={canonicalUrl}
                  onChange={(e) => setCanonicalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              <div className="pt-4 border-t border-[#E3DDD3] space-y-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#625D56]">
                  Open Graph Metadata
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="art-og-title" className="block text-xs font-medium text-[#1A1917] mb-1">
                      Open Graph Title
                    </label>
                    <input
                      id="art-og-title"
                      type="text"
                      value={ogTitle}
                      onChange={(e) => setOgTitle(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                    />
                  </div>
                  <div>
                    <label htmlFor="art-og-img" className="block text-xs font-medium text-[#1A1917] mb-1">
                      Open Graph Image URL (defaults to Hero 16:9)
                    </label>
                    <input
                      id="art-og-img"
                      type="text"
                      value={ogImage}
                      onChange={(e) => setOgImage(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="art-og-desc" className="block text-xs font-medium text-[#1A1917] mb-1">
                    Open Graph Description
                  </label>
                  <textarea
                    id="art-og-desc"
                    rows={2}
                    value={ogDescription}
                    onChange={(e) => setOgDescription(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pinterest' && (
            <div className="space-y-5 border border-[#E3DDD3] bg-[#FFFFFF] p-6">
              <div>
                <h3 className="font-serif text-xl font-medium text-[#1A1917]">
                  Pinterest Content &amp; 2:3 Portrait Pin System
                </h3>
                <p className="text-xs text-[#625D56] mt-1">
                  Prepare Pinterest-optimized copy, distinct 2:3 vertical Unsplash photography, and copy-ready metadata linking cleanly back to <code className="font-mono">/blog/{slug || 'slug'}</code>.
                </p>
              </div>

              {duplicateHeroAndPinterest && (
                <div role="alert" className="border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>Heads up:</strong> Your Pinterest portrait URL currently matches the hero landscape photo. Use “Find images” → “Replace Candidate” in the Portrait panel to approve a separate 2:3 vertical photograph.
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-7 space-y-4">
                  <div>
                    <label htmlFor="pin-title" className="block text-xs font-medium text-[#1A1917] mb-1">
                      Pinterest Title
                    </label>
                    <input
                      id="pin-title"
                      type="text"
                      value={pinterestTitle}
                      onChange={(e) => setPinterestTitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                    />
                  </div>
                  <div>
                    <label htmlFor="pin-desc" className="block text-xs font-medium text-[#1A1917] mb-1">
                      Pinterest Description
                    </label>
                    <textarea
                      id="pin-desc"
                      rows={3}
                      value={pinterestDescription}
                      onChange={(e) => setPinterestDescription(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                    />
                  </div>
                  <div>
                    <label htmlFor="pin-kw" className="block text-xs font-medium text-[#1A1917] mb-1">
                      Pinterest Keywords (comma-separated)
                    </label>
                    <input
                      id="pin-kw"
                      type="text"
                      value={pinterestKeywordsText}
                      onChange={(e) => setPinterestKeywordsText(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                    />
                  </div>
                  <div>
                    <label htmlFor="pin-overlay" className="block text-xs font-medium text-[#1A1917] mb-1">
                      Recommended Pin Graphic Text Overlay
                    </label>
                    <input
                      id="pin-overlay"
                      type="text"
                      value={pinterestOverlayText}
                      onChange={(e) => setPinterestOverlayText(e.target.value)}
                      placeholder="Short editorial hook for cover overlay"
                      className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                    />
                  </div>

                  {/* Quick Copy-Ready Kit */}
                  <div className="border border-[#E3DDD3] bg-[#FBF9F5] p-4 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#625D56]">
                      One-Click Copy Pin Metadata
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { key: 'title', label: 'Copy Pin Title', val: pinPack.pinTitle },
                        { key: 'desc', label: 'Copy Description', val: pinPack.pinDescription },
                        { key: 'kw', label: 'Copy Keywords', val: pinPack.pinKeywordsText },
                        { key: 'url', label: 'Copy Destination URL', val: pinPack.destinationUrl },
                        { key: 'img', label: 'Copy Image URL', val: pinPack.imageUrl },
                        ...(pinPack.photographerCredit
                          ? [{ key: 'credit', label: 'Copy Credit', val: pinPack.photographerCredit }]
                          : []),
                      ].map((btn) => (
                        <button
                          key={btn.key}
                          type="button"
                          disabled={!btn.val}
                          onClick={() => copyText(btn.key, btn.val)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[#E3DDD3] bg-[#FFFFFF] hover:border-[#1A1917] disabled:opacity-40"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          {copiedField === btn.key ? 'Copied!' : btn.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live 2:3 Portrait Pin Preview Card */}
                <div className="md:col-span-5 border border-[#E3DDD3] bg-[#FBF9F5] p-4 space-y-3">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#625D56]">
                    2:3 Pin Preview
                  </p>
                  <div className="aspect-[2/3] relative overflow-hidden border border-[#E3DDD3] bg-[#F2EEE6]">
                    {pinterestImageUrl ? (
                      <img
                        src={pinterestImageUrl}
                        alt={pinterestImageAlt || pinterestTitle || title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-[#625D56]">
                        Approve a 2:3 portrait via “Find images”
                      </div>
                    )}
                    {pinterestOverlayText && (
                      <div className="absolute inset-x-0 bottom-0 bg-[#1A1917]/80 text-[#FBF9F5] p-3">
                        <p className="font-serif text-sm font-medium leading-snug">
                          {pinterestOverlayText}
                        </p>
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-[#625D56] break-all">
                    Destination: {pinPack.destinationUrl}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'workflow' && (
            <div className="space-y-5 border border-[#E3DDD3] bg-[#FFFFFF] p-6">
              <div>
                <h3 className="font-serif text-xl font-medium text-[#1A1917]">
                  AI-Assisted Editorial Planning &amp; Review Workflow
                </h3>
                <p className="text-xs text-[#625D56] mt-1">
                  Track research context, outline structure, human review notes, and readiness checks cleanly—works completely manually without any external AI dependency.
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#1A1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiAssistedDraft}
                  onChange={(e) => setAiAssistedDraft(e.target.checked)}
                />
                Article includes AI-assisted structuring (requires human editorial verification prior to Publish)
              </label>

              <div>
                <label htmlFor="wf-intent" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Target Search Intent
                </label>
                <input
                  id="wf-intent"
                  type="text"
                  value={searchIntent}
                  onChange={(e) => setSearchIntent(e.target.value)}
                  placeholder="e.g., Curated Resource Guide / Inspiration Showcase / Hardware Buying Framework"
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              <div>
                <label htmlFor="wf-research" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Topic Research Summary &amp; Source Notes
                </label>
                <textarea
                  id="wf-research"
                  rows={3}
                  value={researchSummary}
                  onChange={(e) => setResearchSummary(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              <div>
                <label htmlFor="wf-outline" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Planned Editorial Outline
                </label>
                <textarea
                  id="wf-outline"
                  rows={4}
                  value={outlinePlan}
                  onChange={(e) => setOutlinePlan(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              <div>
                <label htmlFor="wf-review" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Editorial Review &amp; Fact-Check Notes
                </label>
                <textarea
                  id="wf-review"
                  rows={3}
                  value={editorialReviewNotes}
                  onChange={(e) => setEditorialReviewNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              {/* Credible Source References (GEO Citations) */}
              <div className="border-t border-[#E3DDD3] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#625D56]">
                      Credible Source References ({sourceReferences.length}/10)
                    </p>
                    <p className="text-[11px] text-[#625D56]">
                      Cite verifiable documentation, specifications, or primary publications used during research. Emitted in Schema.org citation metadata.
                    </p>
                  </div>
                  {sourceReferences.length < 10 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSourceReferences((prev) => [
                          ...prev,
                          { label: '', publisher: '', url: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B3B6F] hover:underline shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add Source
                    </button>
                  )}
                </div>

                {sourceReferences.map((src, idx) => (
                  <div key={idx} className="border border-[#E3DDD3] bg-[#FBF9F5] p-3 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        aria-label={`Source reference ${idx + 1} title`}
                        placeholder="Source title (e.g., W3C Typography Specification)"
                        value={src.label}
                        onChange={(e) =>
                          setSourceReferences((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item,
                            ),
                          )
                        }
                        className="px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                      />
                      <input
                        type="text"
                        aria-label={`Source reference ${idx + 1} publisher`}
                        placeholder="Publisher (optional, e.g., W3C)"
                        value={src.publisher || ''}
                        onChange={(e) =>
                          setSourceReferences((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, publisher: e.target.value } : item,
                            ),
                          )
                        }
                        className="px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        aria-label={`Source reference ${idx + 1} URL`}
                        placeholder="https://..."
                        value={src.url}
                        onChange={(e) =>
                          setSourceReferences((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, url: e.target.value } : item,
                            ),
                          )
                        }
                        className="flex-1 px-3 py-1.5 text-xs font-mono border border-[#E3DDD3] bg-[#FFFFFF]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSourceReferences((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-xs text-red-700 hover:underline px-2"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-[#E3DDD3] pt-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#625D56]">
                  Pre-Publication Readiness Checklist
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {readinessChecks.map((chk) => (
                    <li
                      key={chk.label}
                      className={`px-3 py-2 border ${
                        chk.done
                          ? 'border-emerald-300 bg-emerald-50/40 text-[#1A1917]'
                          : 'border-[#E3DDD3] bg-[#FBF9F5] text-[#625D56]'
                      }`}
                    >
                      {chk.done ? '✓ ' : '○ '}
                      {chk.label}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Metadata, Connections & Workflow Actions Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-4">
            <h3 className="font-serif text-lg font-medium text-[#1A1917]">
              Classification &amp; Tags
            </h3>

            <div>
              <label htmlFor="art-cat" className="block text-xs font-medium text-[#1A1917] mb-1">
                Main Category
              </label>
              <select
                id="art-cat"
                value={categorySlug}
                onChange={(e) => {
                  setCategorySlug(e.target.value);
                  setSubcategorySlug('');
                }}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
              >
                {mainCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="art-subcat" className="block text-xs font-medium text-[#1A1917] mb-1">
                Subcategory
              </label>
              <select
                id="art-subcat"
                value={subcategorySlug}
                onChange={(e) => setSubcategorySlug(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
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
              <label htmlFor="art-tags" className="block text-xs font-medium text-[#1A1917] mb-1">
                Tags (comma-separated, max 10)
              </label>
              <input
                id="art-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
              />
              {availableTags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {availableTags.slice(0, 10).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => addQuickTag(t.name)}
                      className="text-[11px] px-2 py-0.5 border border-[#E3DDD3] bg-[#FBF9F5] hover:border-[#1A1917]"
                    >
                      + {t.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="art-cover" className="block text-xs font-medium text-[#1A1917] mb-1">
                Hero Image URL (16:9, Unsplash hotlink)
              </label>
              <input
                id="art-cover"
                type="text"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
              {coverImageCreditName && (
                <p className="text-[11px] text-[#625D56] mt-1">
                  Credit: Photo by {coverImageCreditName} on Unsplash
                </p>
              )}
            </div>

            <div>
              <label htmlFor="art-cover-alt" className="block text-xs font-medium text-[#1A1917] mb-1">
                Hero Image Alt Text
              </label>
              <input
                id="art-cover-alt"
                type="text"
                value={coverImageAlt}
                onChange={(e) => setCoverImageAlt(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div>
              <label htmlFor="art-pinterest" className="block text-xs font-medium text-[#1A1917] mb-1">
                Pinterest Portrait URL (2:3, Unsplash hotlink)
              </label>
              <input
                id="art-pinterest"
                type="text"
                value={pinterestImageUrl}
                onChange={(e) => setPinterestImageUrl(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-[#E3DDD3]">
              <label className="flex items-center gap-2.5 text-xs text-[#1A1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                Feature as Homepage Lead Story
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[#1A1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isEditorPick}
                  onChange={(e) => setIsEditorPick(e.target.checked)}
                />
                Include in Editor-Selected Reading List
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[#1A1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAdPlacements}
                  onChange={(e) => setShowAdPlacements(e.target.checked)}
                />
                Allow Controlled Ad Slots (when globally enabled)
              </label>
            </div>
          </div>

          {/* Linked Articles, Resources & Affiliates */}
          <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                Linked Resources &amp; Affiliates
              </h3>
              <button
                type="button"
                onClick={handleAutoSuggestLinks}
                className="text-[11px] font-semibold text-[#1B3B6F] hover:underline shrink-0"
              >
                Auto-Suggest Links
              </button>
            </div>

            {resources.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#1A1917]">
                  Referenced Resources ({relatedResourceSlugs.length}/6)
                </p>
                <div className="max-h-28 overflow-y-auto border border-[#E3DDD3] bg-[#FBF9F5] p-2.5 space-y-1.5">
                  {resources.map((res) => (
                    <label key={res.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={relatedResourceSlugs.includes(res.slug)}
                        onChange={() =>
                          toggleItem(
                            relatedResourceSlugs,
                            setRelatedResourceSlugs,
                            res.slug,
                            6,
                          )
                        }
                      />
                      <span className="truncate">{res.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {affiliates.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#1A1917]">
                  Contextual Affiliate Recommendations ({affiliateIds.length}/4)
                </p>
                <div className="max-h-28 overflow-y-auto border border-[#E3DDD3] bg-[#FBF9F5] p-2.5 space-y-1.5">
                  {affiliates.map((aff) => {
                    const ready = isAffiliateReadyForPublic(aff);
                    return (
                      <label key={aff.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={affiliateIds.includes(aff.id)}
                          onChange={() =>
                            toggleItem(affiliateIds, setAffiliateIds, aff.id, 4)
                          }
                        />
                        <span className="truncate">
                          {aff.merchantName} · {aff.productName}{' '}
                          <span className="font-mono text-[10px] text-[#625D56]">
                            ({ready ? 'live' : 'hidden'})
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {unapprovedSelectedAffiliates.length > 0 && (
                  <p className="text-[11px] text-[#625D56]">
                    Note: {unapprovedSelectedAffiliates.length} linked affiliate item(s) still contain placeholder URLs or pending status and will remain hidden publicly.
                  </p>
                )}
              </div>
            )}

            {allArticles.filter((a) => a.slug !== slug).length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#1A1917]">
                  Curated Related Articles ({relatedArticleSlugs.length}/6)
                </p>
                <div className="max-h-28 overflow-y-auto border border-[#E3DDD3] bg-[#FBF9F5] p-2.5 space-y-1.5">
                  {allArticles
                    .filter((a) => a.slug !== slug)
                    .map((other) => (
                      <label key={other.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={relatedArticleSlugs.includes(other.slug)}
                          onChange={() =>
                            toggleItem(
                              relatedArticleSlugs,
                              setRelatedArticleSlugs,
                              other.slug,
                              6,
                            )
                          }
                        />
                        <span className="truncate">{other.title}</span>
                      </label>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Workflow Actions */}
          <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(ArticleStatus.DRAFT)}
              className="w-full px-4 py-2.5 text-xs font-semibold border border-[#1A1917] bg-[#FFFFFF] text-[#1A1917] hover:bg-[#F2EEE6] disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Draft'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(ArticleStatus.IN_REVIEW)}
              className="w-full px-4 py-2.5 text-xs font-semibold border border-[#E3DDD3] bg-[#F2EEE6] text-[#1A1917] hover:border-[#1A1917] disabled:opacity-50"
            >
              Submit for Review
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(ArticleStatus.PUBLISHED)}
              className="w-full px-4 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
            >
              Publish Article
            </button>

            {article && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave(ArticleStatus.ARCHIVED)}
                  className="w-full px-4 py-2 text-xs font-medium text-[#625D56] hover:text-[#1A1917]"
                >
                  Archive Article
                </button>
                <div className="pt-3 border-t border-[#E3DDD3]">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete Article
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Article Preview"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-[#FBF9F5] border border-[#E3DDD3] max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-10 space-y-6">
            <div className="flex items-center justify-between border-b border-[#E3DDD3] pb-4">
              <span className="text-xs font-mono uppercase tracking-wider text-[#625D56]">
                Editorial Preview · /blog/{slug || 'slug'}
              </span>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setShowPreview(false)}
                className="p-2 text-[#1A1917] hover:bg-[#F2EEE6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1A1917]">
              {title || 'Untitled Article'}
            </h1>
            {subtitle && (
              <p className="font-serif italic text-lg text-[#625D56]">{subtitle}</p>
            )}
            {introduction && (
              <p className="text-base text-[#1A1917]/90 leading-relaxed">{introduction}</p>
            )}
            {coverImageUrl && (
              <img
                src={coverImageUrl}
                alt={coverImageAlt || title}
                className="w-full aspect-[16/9] object-cover border border-[#E3DDD3]"
              />
            )}
            {(quickAnswer || keyTakeaways.length > 0) && (
              <div className="border border-[#E3DDD3] bg-[#F2EEE6]/60 p-5 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#1B3B6F]">
                  Quick Summary &amp; Key Takeaways
                </p>
                {quickAnswer && <p className="text-sm font-medium">{quickAnswer}</p>}
                {keyTakeaways.length > 0 && (
                  <ul className="list-disc pl-5 text-xs space-y-1">
                    {keyTakeaways.filter(Boolean).map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {previewToc.toc.length >= 2 && (
              <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 text-xs">
                <p className="font-semibold uppercase tracking-wider text-[#625D56] mb-2">
                  Generated Table of Contents
                </p>
                <ol className="space-y-1">
                  {previewToc.toc.map((t) => (
                    <li key={t.id} className={t.level === 3 ? 'pl-4 text-[#625D56]' : ''}>
                      {t.text}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div
              className="editorial-prose text-base leading-[1.8] text-[#1A1917] space-y-5"
              dangerouslySetInnerHTML={{ __html: previewToc.htmlWithAnchors }}
            />
            {faqItems.filter((f) => f.question && f.answer).length > 0 && (
              <div className="border-t border-[#E3DDD3] pt-5 space-y-3">
                <h2 className="font-serif text-xl font-medium">Frequently Asked Questions</h2>
                {faqItems
                  .filter((f) => f.question && f.answer)
                  .map((faq, i) => (
                    <div key={i} className="border-b border-[#E3DDD3] pb-3">
                      <p className="font-serif font-medium text-base">{faq.question}</p>
                      <p className="text-xs text-[#625D56] mt-1">{faq.answer}</p>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDelete && article && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm article deletion"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] border border-[#E3DDD3] max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif text-xl font-medium text-[#1A1917]">
              Delete “{article.title}”?
            </h3>
            <p className="text-sm text-[#625D56]">
              This permanently removes the article document from Firestore and cannot be undone.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 text-xs font-medium border border-[#E3DDD3] text-[#1A1917]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="px-4 py-2 text-xs font-semibold bg-red-700 text-white hover:bg-red-800"
              >
                {saving ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
