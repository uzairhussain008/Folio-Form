import type {
  ArticleRecord,
  CategoryRecord,
  ResourceRecord,
} from './contentTypes.ts';
import { matchRoute, normalizePathname } from './router.ts';

export interface BrokenInternalLinkIssue {
  articleId: string;
  articleTitle: string;
  articleSlug: string;
  href: string;
  source: 'body' | 'related_article' | 'related_resource';
  reason: string;
}

export interface ArticleHealthAudit {
  articleId: string;
  title: string;
  slug: string;
  status: ArticleRecord['status'];
  categorySlug: string;
  inboundLinksCount: number;
  outboundLinksCount: number;
  issues: string[];
  warnings: string[];
  pinterestReady: boolean;
}

export interface ContentHealthReport {
  summary: {
    totalArticles: number;
    publishedArticles: number;
    healthyArticles: number;
    articlesWithWarnings: number;
    articlesWithIssues: number;
    orphanPublishedCount: number;
    brokenLinksCount: number;
    pinterestReadyCount: number;
  };
  orphanArticles: ArticleRecord[];
  brokenInternalLinks: BrokenInternalLinkIssue[];
  articleAudits: ArticleHealthAudit[];
}

export function extractInternalLinksFromHtml(html: string): string[] {
  if (!html) return [];
  const matches: string[] = [];
  const hrefRegex = /href=["'](\/[^"'#?\s]*)[^"']*["']/gi;
  let match: RegExpExecArray | null = hrefRegex.exec(html);
  while (match !== null) {
    const clean = normalizePathname(match[1]);
    if (clean && !matches.includes(clean)) {
      matches.push(clean);
    }
    match = hrefRegex.exec(html);
  }
  return matches;
}

function tokenizeKeywords(values: Array<string | undefined>): Set<string> {
  const tokens = new Set<string>();
  for (const val of values) {
    if (!val) continue;
    val
      .toLowerCase()
      .split(/[\s,;/|]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3)
      .forEach((t) => tokens.add(t));
  }
  return tokens;
}

/**
 * Bounded topical-cluster recommender linking articles that genuinely share
 * subcategory, category, tags, or focus/related topics without linking everything to everything.
 */
export function suggestRelatedArticles(
  target: Pick<
    ArticleRecord,
    'id' | 'slug' | 'categorySlug' | 'subcategorySlug' | 'tags' | 'focusKeyword' | 'secondaryKeywords' | 'relatedTopics'
  >,
  candidates: ArticleRecord[],
  maxCount = 3,
): ArticleRecord[] {
  const targetTags = new Set(target.tags.map((t) => t.toLowerCase().trim()).filter(Boolean));
  const targetKeywords = tokenizeKeywords([
    target.focusKeyword,
    ...(target.secondaryKeywords || []),
    ...(target.relatedTopics || []),
  ]);

  const scored = candidates
    .filter((c) => c.status === 'published' && c.id !== target.id && c.slug !== target.slug)
    .map((candidate) => {
      let score = 0;
      if (
        target.subcategorySlug &&
        candidate.subcategorySlug &&
        candidate.subcategorySlug === target.subcategorySlug
      ) {
        score += 6;
      }
      if (candidate.categorySlug === target.categorySlug) {
        score += 3;
      }

      for (const tag of candidate.tags) {
        if (targetTags.has(tag.toLowerCase().trim())) {
          score += 2;
        }
      }

      const candKw = tokenizeKeywords([
        candidate.focusKeyword,
        ...(candidate.secondaryKeywords || []),
        ...(candidate.relatedTopics || []),
      ]);
      for (const tok of candKw) {
        if (targetKeywords.has(tok)) {
          score += 1.5;
        }
      }

      return { candidate, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.candidate.publishedAt || b.candidate.updatedAt).localeCompare(
        a.candidate.publishedAt || a.candidate.updatedAt,
      );
    });

  return scored.slice(0, maxCount).map((s) => s.candidate);
}

export function suggestRelatedResources(
  target: Pick<
    ArticleRecord,
    'categorySlug' | 'subcategorySlug' | 'tags' | 'focusKeyword' | 'secondaryKeywords'
  >,
  resources: ResourceRecord[],
  maxCount = 3,
): ResourceRecord[] {
  const targetTags = new Set(target.tags.map((t) => t.toLowerCase().trim()).filter(Boolean));
  const targetKeywords = tokenizeKeywords([
    target.focusKeyword,
    ...(target.secondaryKeywords || []),
  ]);

  return resources
    .filter((r) => r.status === 'published')
    .map((res) => {
      let score = 0;
      if (target.subcategorySlug && res.subcategorySlug === target.subcategorySlug) {
        score += 5;
      }
      if (res.categorySlug === target.categorySlug) {
        score += 3;
      }
      for (const tag of res.tags || []) {
        if (targetTags.has(tag.toLowerCase().trim())) score += 2;
      }
      const resKw = tokenizeKeywords([res.title, res.resourceType, res.summary]);
      for (const tok of resKw) {
        if (targetKeywords.has(tok)) score += 1;
      }
      return { res, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCount)
    .map((entry) => entry.res);
}

/**
 * Inspects real Firestore collections to report orphaned articles, broken internal
 * links, missing SEO/alt/category metadata, and Pinterest 2:3 readiness.
 */
export function auditContentHealth(
  articles: ArticleRecord[],
  resources: ResourceRecord[],
  categories: CategoryRecord[],
): ContentHealthReport {
  const publishedArticles = articles.filter((a) => a.status === 'published');
  const publishedArticleSlugs = new Set(publishedArticles.map((a) => a.slug));
  const publishedResourceSlugs = new Set(
    resources.filter((r) => r.status === 'published').map((r) => r.slug),
  );
  const allArticleBySlug = new Map(articles.map((a) => [a.slug, a]));
  const allResourceBySlug = new Map(resources.map((r) => [r.slug, r]));
  const knownMainSlugs = new Set(
    categories.filter((c) => c.parentId === null).map((c) => c.slug),
  );

  // Track inbound internal links pointing to published articles
  const inboundCountMap = new Map<string, number>();
  for (const a of publishedArticles) {
    inboundCountMap.set(a.slug, 0);
  }

  for (const src of publishedArticles) {
    const referencedSlugs = new Set<string>(src.relatedArticleSlugs || []);
    const bodyLinks = extractInternalLinksFromHtml(src.bodyHtml);
    for (const link of bodyLinks) {
      if (link.startsWith('/blog/')) {
        referencedSlugs.add(link.slice('/blog/'.length));
      }
    }
    for (const targetSlug of referencedSlugs) {
      if (targetSlug !== src.slug && inboundCountMap.has(targetSlug)) {
        inboundCountMap.set(targetSlug, (inboundCountMap.get(targetSlug) || 0) + 1);
      }
    }
  }

  for (const res of resources.filter((r) => r.status === 'published')) {
    for (const artSlug of res.relatedArticleSlugs || []) {
      if (inboundCountMap.has(artSlug)) {
        inboundCountMap.set(artSlug, (inboundCountMap.get(artSlug) || 0) + 1);
      }
    }
  }

  const brokenInternalLinks: BrokenInternalLinkIssue[] = [];
  const articleAudits: ArticleHealthAudit[] = [];

  for (const art of articles) {
    const issues: string[] = [];
    const warnings: string[] = [];

    // 1. Validate category / subcategory assignment
    if (!art.categorySlug) {
      issues.push('Missing primary category.');
    } else if (knownMainSlugs.size > 0 && !knownMainSlugs.has(art.categorySlug)) {
      const routeCheck = matchRoute(`/${art.categorySlug}`, categories);
      if (routeCheck.kind === 'not_found') {
        issues.push(`Unknown category slug "/${art.categorySlug}".`);
      }
    }

    // 2. Validate SEO & AEO essentials
    if (!art.focusKeyword?.trim()) {
      warnings.push('Focus keyword is empty.');
    }
    if (!art.seoTitle?.trim()) {
      warnings.push('SEO title override is empty (using headline fallback).');
    } else if (art.seoTitle.length > 68) {
      warnings.push(`SEO title is long (${art.seoTitle.length} chars; aim <= 65).`);
    }
    if (!art.seoDescription?.trim()) {
      warnings.push('Meta description is empty (using excerpt fallback).');
    } else if (art.seoDescription.length > 165) {
      warnings.push(`Meta description is long (${art.seoDescription.length} chars; aim <= 160).`);
    }
    if (!art.quickAnswer?.trim() && (art.keyTakeaways || []).length === 0) {
      warnings.push('No Quick Answer or Key Takeaways box populated for AEO.');
    }

    // 3. Validate hero & supporting image alt text
    if (!art.coverImageUrl) {
      issues.push('Missing 16:9 hero photograph.');
    } else if (!art.coverImageAlt?.trim()) {
      issues.push('Missing descriptive alt text on hero photograph.');
    }
    const missingSupportAlt = (art.supportingImages || []).some((img) => !img.alt?.trim());
    if (missingSupportAlt) {
      issues.push('One or more supporting images are missing alt text.');
    }

    // 4. Validate Pinterest readiness & duplicate hero/pin check
    const hasPinImg = Boolean(art.pinterestImageUrl);
    const sameAsHero =
      Boolean(art.coverImageUrl && art.pinterestImageUrl) &&
      art.coverImageUrl.split('?')[0] === art.pinterestImageUrl?.split('?')[0];
    const hasPinCopy = Boolean(
      art.pinterestTitle?.trim() &&
        art.pinterestDescription?.trim() &&
        (art.pinterestKeywords || []).length > 0,
    );
    const pinterestReady = hasPinImg && !sameAsHero && hasPinCopy;

    if (sameAsHero) {
      warnings.push('Pinterest portrait URL duplicates the 16:9 hero photo.');
    } else if (!hasPinImg || !hasPinCopy) {
      warnings.push('Incomplete Pinterest 2:3 asset or pin metadata.');
    }

    // 5. Inspect internal links & detect broken links
    const bodyPaths = extractInternalLinksFromHtml(art.bodyHtml);
    for (const href of bodyPaths) {
      if (href === '/admin' || href.startsWith('/admin/')) {
        brokenInternalLinks.push({
          articleId: art.id,
          articleTitle: art.title,
          articleSlug: art.slug,
          href,
          source: 'body',
          reason: 'Public article body links to private /admin route.',
        });
        issues.push(`Body links to private admin path "${href}".`);
        continue;
      }
      const matched = matchRoute(href, categories);
      if (matched.kind === 'not_found') {
        brokenInternalLinks.push({
          articleId: art.id,
          articleTitle: art.title,
          articleSlug: art.slug,
          href,
          source: 'body',
          reason: 'Target path resolves to 404 Not Found.',
        });
        issues.push(`Broken internal link "${href}" (404).`);
      } else if (matched.kind === 'article' && !publishedArticleSlugs.has(matched.slug)) {
        const targetArt = allArticleBySlug.get(matched.slug);
        brokenInternalLinks.push({
          articleId: art.id,
          articleTitle: art.title,
          articleSlug: art.slug,
          href,
          source: 'body',
          reason: targetArt
            ? `Linked article "${targetArt.title}" is "${targetArt.status}" (not published).`
            : 'Target article slug does not exist.',
        });
        issues.push(`Broken or unpublished article link "${href}".`);
      } else if (matched.kind === 'resource' && !publishedResourceSlugs.has(matched.slug)) {
        const targetRes = allResourceBySlug.get(matched.slug);
        brokenInternalLinks.push({
          articleId: art.id,
          articleTitle: art.title,
          articleSlug: art.slug,
          href,
          source: 'body',
          reason: targetRes
            ? `Linked resource "${targetRes.title}" is "${targetRes.status}" (not published).`
            : 'Target resource slug does not exist.',
        });
        issues.push(`Broken or unpublished resource link "${href}".`);
      }
    }

    for (const relArtSlug of art.relatedArticleSlugs || []) {
      if (!publishedArticleSlugs.has(relArtSlug)) {
        const found = allArticleBySlug.get(relArtSlug);
        brokenInternalLinks.push({
          articleId: art.id,
          articleTitle: art.title,
          articleSlug: art.slug,
          href: `/blog/${relArtSlug}`,
          source: 'related_article',
          reason: found
            ? `Related article "${found.title}" is "${found.status}" (not published).`
            : 'Referenced related article slug does not exist.',
        });
        if (art.status === 'published') {
          issues.push(`Related article "/blog/${relArtSlug}" is unpublished or missing.`);
        }
      }
    }

    for (const relResSlug of art.relatedResourceSlugs || []) {
      if (!publishedResourceSlugs.has(relResSlug)) {
        const found = allResourceBySlug.get(relResSlug);
        brokenInternalLinks.push({
          articleId: art.id,
          articleTitle: art.title,
          articleSlug: art.slug,
          href: `/resources/${relResSlug}`,
          source: 'related_resource',
          reason: found
            ? `Related resource "${found.title}" is "${found.status}" (not published).`
            : 'Referenced resource slug does not exist.',
        });
        if (art.status === 'published') {
          issues.push(`Related resource "/resources/${relResSlug}" is unpublished or missing.`);
        }
      }
    }

    const outboundLinksCount =
      bodyPaths.length +
      (art.relatedArticleSlugs?.length || 0) +
      (art.relatedResourceSlugs?.length || 0);

    if (outboundLinksCount === 0) {
      warnings.push('No outbound internal links or related articles/resources assigned.');
    }

    const inboundLinksCount = inboundCountMap.get(art.slug) || 0;
    if (art.status === 'published' && inboundLinksCount === 0 && !art.isFeatured && !art.isEditorPick) {
      warnings.push('Orphaned article: 0 inbound links from other published entries.');
    }

    articleAudits.push({
      articleId: art.id,
      title: art.title,
      slug: art.slug,
      status: art.status,
      categorySlug: art.categorySlug,
      inboundLinksCount,
      outboundLinksCount,
      issues,
      warnings,
      pinterestReady,
    });
  }

  const orphanArticles = publishedArticles.filter(
    (a) => (inboundCountMap.get(a.slug) || 0) === 0 && !a.isFeatured && !a.isEditorPick,
  );

  const healthyArticles = articleAudits.filter(
    (a) => a.issues.length === 0 && a.warnings.length === 0,
  ).length;
  const articlesWithIssues = articleAudits.filter((a) => a.issues.length > 0).length;
  const articlesWithWarnings = articleAudits.filter(
    (a) => a.issues.length === 0 && a.warnings.length > 0,
  ).length;
  const pinterestReadyCount = articleAudits.filter((a) => a.pinterestReady).length;

  return {
    summary: {
      totalArticles: articles.length,
      publishedArticles: publishedArticles.length,
      healthyArticles,
      articlesWithWarnings,
      articlesWithIssues,
      orphanPublishedCount: orphanArticles.length,
      brokenLinksCount: brokenInternalLinks.length,
      pinterestReadyCount,
    },
    orphanArticles,
    brokenInternalLinks,
    articleAudits,
  };
}
