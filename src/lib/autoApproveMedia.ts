import type {
  ArticleRecord,
  MediaRecord,
  MediaSlot,
} from './contentTypes.ts';
import { sanitizePlainText } from './sanitize.ts';

const TOPIC_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'your',
  'into',
  'over',
  'under',
  'best',
  'free',
  'projects',
  'project',
  'creative',
  'guide',
  'article',
  'design',
  'editorial',
  'beautiful',
]);

const UNUSABLE_DESCRIPTIONS = new Set([
  '',
  'editorial studio photograph',
  'editorial image',
  'rejected candidate',
  'unsplash photo',
  'unsplash image',
  'untitled',
  'no description',
  'none',
  'n/a',
  'na',
  'photo',
  'image',
]);

// Neutral hardware brand -> plain generic visual noun mappings so descriptive photo captions remain accurate
const HARDWARE_GENERIC_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\b(?:apple\s+)?macbook(?:\s+(?:pro|air))?\b/gi, 'laptop'],
  [/\b(?:apple\s+)?imac\b/gi, 'desktop computer'],
  [/\b(?:apple\s+)?ipad(?:\s+(?:pro|air|mini))?\b/gi, 'tablet'],
  [/\b(?:apple\s+)?iphone(?:\s+\d+(?:\s+(?:pro|max|plus|mini))?)?\b/gi, 'smartphone'],
  [/\b(?:apple\s+)?airpods(?:\s+(?:pro|max))?\b/gi, 'wireless earbuds'],
  [/\bwacom(?:\s+cintiq|\s+intuos)?\b/gi, 'drawing tablet'],
];

// Specific fonts, brands, software tools, platforms, or products that must NEVER appear in auto-generated alt text
const BANNED_BRAND_FONT_TOOL_PRODUCT_REGEX = new RegExp(
  [
    // Brands, tools, affiliate platforms & software
    '\\b(?:adobe|photoshop|illustrator|indesign|lightroom|figma|canva|sketch|procreate|coreldraw|affinity|inkscape)\\b',
    '\\b(?:envato|elements|elementor|hostinger|clickbank|wordpress|webflow|framer|shopify|squarespace|wix|notion)\\b',
    '\\b(?:google\\s+fonts|typekit|monotype|linotype|fontshare|dafont|myfonts|creative\\s+cloud)\\b',
    '\\b(?:apple|macbook|imac|ipad|iphone|airpods|microsoft|windows|surface|dell|lenovo|samsung|sony|canon|nikon|fujifilm|leica|logitech|wacom|cintiq)\\b',
    '\\b(?:pinterest|instagram|youtube|dribbble|behance|github|twitter|facebook|tiktok)\\b',
    // Specific typeface / font names
    '\\b(?:helvetica|garamond|futura|baskerville|bodoni|times\\s+new\\s+roman|comic\\s+sans|courier\\s+new|arial|georgia|verdana)\\b',
    '\\b(?:roboto|poppins|montserrat|open\\s+sans|playfair\\s+display|source\\s+serif|dm\\s+sans|plus\\s+jakarta|space\\s+grotesk|instrument\\s+serif|fraunces|work\\s+sans|ibm\\s+plex|merriweather|cormorant|libre\\s+baskerville|syne|figtree|crimson\\s+pro|fira\\s+code|jetbrains\\s+mono)\\b',
  ].join('|'),
  'i',
);

const PROMO_OR_NON_VISUAL_REGEX = /(?:https?:\/\/|www\.|@[a-z0-9_]+|#[a-z0-9_]+|\bfree\s+download\b|\bsubscribe\b|\bclick\s+here\b)/i;

function tokenizeWords(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !TOPIC_STOPWORDS.has(w));
}

export function buildBaseUnsplashUrlKey(rawUrl: string): string {
  return (rawUrl || '').split('?')[0].trim();
}

export function evaluateAndFormatUnsplashAltText(
  rawDescription: string,
): { usable: true; altText: string } | { usable: false; reason: string } {
  const cleanedRaw = sanitizePlainText(rawDescription || '', 240)
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanedRaw || UNUSABLE_DESCRIPTIONS.has(cleanedRaw.toLowerCase())) {
    return { usable: false, reason: 'No Unsplash description or alt description present.' };
  }

  if (PROMO_OR_NON_VISUAL_REGEX.test(rawDescription || '')) {
    return { usable: false, reason: 'Unsplash description contains non-visual links or promotional text.' };
  }

  let normalized = cleanedRaw;
  for (const [pattern, replacement] of HARDWARE_GENERIC_REPLACEMENTS) {
    normalized = normalized.replace(pattern, replacement);
  }
  normalized = normalized
    .replace(/\ba\s+photo\s+of\s+/i, '')
    .replace(/\bclose-?up\s+photography\s+of\s+/i, 'Close-up of ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:-]+|[\s,;:-]+$/g, '')
    .trim();

  if (!normalized || UNUSABLE_DESCRIPTIONS.has(normalized.toLowerCase())) {
    return { usable: false, reason: 'Description is empty after cleanup.' };
  }

  // Must contain enough descriptive words
  const alphaWords = normalized.match(/[a-zA-Z]{2,}/g) || [];
  if (normalized.length < 10 || alphaWords.length < 2) {
    return { usable: false, reason: 'Description too short to describe the scene clearly.' };
  }

  // Must never name a specific font, brand, tool, or product
  if (BANNED_BRAND_FONT_TOOL_PRODUCT_REGEX.test(normalized)) {
    return {
      usable: false,
      reason: 'Description references a specific font, brand, tool, or product.',
    };
  }

  // Capitalize first letter cleanly
  const sentence = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  return {
    usable: true,
    altText: sentence.slice(0, 240),
  };
}

export function extractArticleTopicWeights(
  article: Pick<
    ArticleRecord,
    'title' | 'focusKeyword' | 'tags' | 'secondaryKeywords' | 'categorySlug' | 'subcategorySlug' | 'unsplashSearchTerms'
  >,
  slot: MediaSlot,
): Map<string, number> {
  const weights = new Map<string, number>();
  const addTokens = (text: string, weight: number) => {
    for (const token of tokenizeWords(text)) {
      weights.set(token, Math.max(weights.get(token) || 0, weight));
    }
  };

  if (article.focusKeyword) addTokens(article.focusKeyword, 4);
  for (const t of article.tags || []) addTokens(t, 3);
  for (const k of article.secondaryKeywords || []) addTokens(k, 3);
  if (article.title) addTokens(article.title, 2);
  if (article.categorySlug) addTokens(article.categorySlug, 2);
  if (article.subcategorySlug) addTokens(article.subcategorySlug, 2);

  const slotTerms = article.unsplashSearchTerms?.[slot] || [];
  for (const term of slotTerms) addTokens(term, 3);

  return weights;
}

export function scoreCandidateForArticleTopic(
  altText: string,
  topicWeights: Map<string, number>,
): number {
  const candidateTokens = new Set(tokenizeWords(altText));
  let score = 0;
  for (const [token, weight] of topicWeights.entries()) {
    if (candidateTokens.has(token)) {
      score += weight;
    }
  }
  const wordCount = altText.split(/\s+/).filter(Boolean).length;
  if (wordCount >= 4 && wordCount <= 22) {
    score += 1;
  }
  return score;
}

export interface AutoPickSelectionResult {
  chosenHero: { media: MediaRecord; altText: string; score: number } | null;
  chosenSupporting: Array<{ media: MediaRecord; altText: string; score: number }>;
  chosenPinterest: { media: MediaRecord; altText: string; score: number } | null;
  skipped: Array<{
    slot: MediaSlot;
    mediaId: string;
    unsplashPhotoId: string;
    reason: string;
  }>;
  warnings: string[];
}

export function selectBestPendingMediaForArticle(
  article: Pick<
    ArticleRecord,
    | 'id'
    | 'title'
    | 'focusKeyword'
    | 'tags'
    | 'secondaryKeywords'
    | 'categorySlug'
    | 'subcategorySlug'
    | 'unsplashSearchTerms'
    | 'coverImageUrl'
  >,
  allArticleMedia: MediaRecord[],
  options?: {
    maxSupporting?: number;
  },
): AutoPickSelectionResult {
  const maxSupporting = options?.maxSupporting ?? 3;
  const skipped: AutoPickSelectionResult['skipped'] = [];
  const warnings: string[] = [];

  const forArticle = allArticleMedia.filter((m) => m.articleId === article.id);

  const existingApprovedHero = forArticle.find(
    (m) => m.slot === 'hero' && m.approvalStatus === 'approved',
  );
  const existingApprovedPinterest = forArticle.find(
    (m) => m.slot === 'pinterest' && m.approvalStatus === 'approved',
  );
  const existingApprovedSupporting = forArticle.filter(
    (m) => m.slot === 'supporting' && m.approvalStatus === 'approved',
  );

  const usedPhotoIds = new Set<string>(
    forArticle
      .filter((m) => m.approvalStatus === 'approved')
      .map((m) => m.unsplashPhotoId)
      .filter(Boolean),
  );
  const usedBaseUrls = new Set<string>(
    forArticle
      .filter((m) => m.approvalStatus === 'approved')
      .map((m) => buildBaseUnsplashUrlKey(m.imageUrl))
      .filter(Boolean),
  );

  if (article.coverImageUrl) {
    usedBaseUrls.add(buildBaseUnsplashUrlKey(article.coverImageUrl));
  }

  const rankPendingSlot = (slot: MediaSlot) => {
    const weights = extractArticleTopicWeights(article, slot);
    const pending = forArticle.filter(
      (m) => m.slot === slot && m.approvalStatus === 'pending',
    );
    const valid: Array<{ media: MediaRecord; altText: string; score: number }> = [];

    for (const cand of pending) {
      const altCheck = evaluateAndFormatUnsplashAltText(cand.altText);
      if (!altCheck.usable) {
        skipped.push({
          slot,
          mediaId: cand.id,
          unsplashPhotoId: cand.unsplashPhotoId,
          reason: altCheck.reason,
        });
        continue;
      }
      const score = scoreCandidateForArticleTopic(altCheck.altText, weights);
      valid.push({
        media: cand,
        altText: altCheck.altText,
        score,
      });
    }

    valid.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.altText.length - a.altText.length;
    });
    return valid;
  };

  // 1. Hero (16:9)
  let chosenHero: AutoPickSelectionResult['chosenHero'] = null;
  if (existingApprovedHero) {
    warnings.push('Hero slot already has an approved image; existing hero preserved.');
  } else {
    const rankedHero = rankPendingSlot('hero');
    const heroMatch = rankedHero.find(
      (item) =>
        item.media.width >= item.media.height &&
        !usedPhotoIds.has(item.media.unsplashPhotoId) &&
        !usedBaseUrls.has(buildBaseUnsplashUrlKey(item.media.imageUrl)),
    ) || rankedHero.find(
      (item) =>
        !usedPhotoIds.has(item.media.unsplashPhotoId) &&
        !usedBaseUrls.has(buildBaseUnsplashUrlKey(item.media.imageUrl)),
    );

    if (heroMatch) {
      chosenHero = heroMatch;
      usedPhotoIds.add(heroMatch.media.unsplashPhotoId);
      usedBaseUrls.add(buildBaseUnsplashUrlKey(heroMatch.media.imageUrl));
    } else {
      warnings.push('No eligible pending hero candidate with a usable description was found.');
    }
  }

  // 2. Pinterest (2:3) — MUST differ from Hero photo
  let chosenPinterest: AutoPickSelectionResult['chosenPinterest'] = null;
  if (existingApprovedPinterest) {
    warnings.push('Pinterest slot already has an approved image; existing Pinterest photo preserved.');
  } else {
    const rankedPinterest = rankPendingSlot('pinterest');
    const heroIdToAvoid =
      chosenHero?.media.unsplashPhotoId || existingApprovedHero?.unsplashPhotoId || '';
    const heroUrlToAvoid = buildBaseUnsplashUrlKey(
      chosenHero?.media.imageUrl || existingApprovedHero?.imageUrl || article.coverImageUrl || '',
    );

    for (const item of rankedPinterest) {
      const candBase = buildBaseUnsplashUrlKey(item.media.imageUrl);
      if (
        item.media.unsplashPhotoId === heroIdToAvoid ||
        (heroUrlToAvoid && candBase === heroUrlToAvoid)
      ) {
        skipped.push({
          slot: 'pinterest',
          mediaId: item.media.id,
          unsplashPhotoId: item.media.unsplashPhotoId,
          reason: 'Matches hero photo ID/URL; Pinterest portrait must be a distinct photo.',
        });
        continue;
      }
      chosenPinterest = item;
      usedPhotoIds.add(item.media.unsplashPhotoId);
      usedBaseUrls.add(candBase);
      break;
    }

    if (!chosenPinterest) {
      warnings.push(
        'No eligible pending Pinterest (2:3) candidate distinct from hero with a usable description was found.',
      );
    }
  }

  // 3. Supporting (up to 3 total)
  const chosenSupporting: AutoPickSelectionResult['chosenSupporting'] = [];
  const neededSupporting = Math.max(0, maxSupporting - existingApprovedSupporting.length);
  if (neededSupporting === 0) {
    warnings.push(
      `Article already has ${existingApprovedSupporting.length} approved supporting image(s).`,
    );
  } else {
    const rankedSupporting = rankPendingSlot('supporting');
    for (const item of rankedSupporting) {
      if (chosenSupporting.length >= neededSupporting) break;
      const candBase = buildBaseUnsplashUrlKey(item.media.imageUrl);
      if (
        usedPhotoIds.has(item.media.unsplashPhotoId) ||
        usedBaseUrls.has(candBase)
      ) {
        skipped.push({
          slot: 'supporting',
          mediaId: item.media.id,
          unsplashPhotoId: item.media.unsplashPhotoId,
          reason: 'Duplicate of already selected hero, Pinterest, or supporting photo.',
        });
        continue;
      }
      chosenSupporting.push(item);
      usedPhotoIds.add(item.media.unsplashPhotoId);
      usedBaseUrls.add(candBase);
    }

    if (chosenSupporting.length === 0 && neededSupporting > 0) {
      warnings.push('No eligible pending supporting candidates with usable descriptions were found.');
    }
  }

  return {
    chosenHero,
    chosenSupporting,
    chosenPinterest,
    skipped,
    warnings,
  };
}
