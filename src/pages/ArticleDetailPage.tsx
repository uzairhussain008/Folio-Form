import { useEffect, useRef } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import type { PublicSitePayload } from '../lib/contentTypes.ts';
import {
  extractTocAndDecorateHtml,
  isValidRealHttpsAffiliateUrl,
  normalizePublicImageAlt,
  planInlineSupportingPlates,
} from '../lib/editorial.ts';
import { suggestRelatedArticles } from '../lib/internalLinks.ts';
import { trackAffiliateClick, trackArticleEngagement } from '../lib/analytics.ts';
import { toTrailingSlashUrlPath } from '../lib/router.ts';
import { isSafeUrl, sanitizeRichHtml } from '../lib/sanitize.ts';
import { EditorialPlate } from '../components/EditorialPlate.tsx';
import { ArticleEntryCard } from '../components/ArticleEntryCard.tsx';
import { AdPlacementSlot } from '../components/AdPlacementSlot.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

interface ArticleDetailPageProps {
  slug: string;
  payload: PublicSitePayload;
  onNavigate: (path: string) => void;
}

export function ArticleDetailPage({ slug, payload, onNavigate }: ArticleDetailPageProps) {
  const article = payload.articles.find(
    (a) => a.slug === slug && a.status === 'published',
  );

  if (!article) {
    return (
      <NotFoundPage
        missingPath={toTrailingSlashUrlPath(`/blog/${slug}`)}
        payload={payload}
        onNavigate={onNavigate}
        customHeadline="This article has not been published or moved."
      />
    );
  }

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  const sanitizedBody = sanitizeRichHtml(article.bodyHtml);
  const { htmlWithAnchors, toc } = extractTocAndDecorateHtml(sanitizedBody);

  const formattedPublished = article.publishedAt
    ? new Date(article.publishedAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';

  const formattedUpdated = article.updatedAt
    ? new Date(article.updatedAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';

  const categoryRecord = payload.categories.find(
    (c) => c.slug === article.categorySlug && c.parentId === null,
  );
  const subcategoryRecord = article.subcategorySlug
    ? payload.categories.find(
        (c) => c.slug === article.subcategorySlug && c.parentSlug === article.categorySlug,
      )
    : undefined;

  const categoryLabel = categoryRecord?.name || article.categorySlug.replace(/-/g, ' ');
  const subcategoryLabel =
    subcategoryRecord?.name || article.subcategorySlug?.replace(/-/g, ' ') || '';
  const categoryHref = toTrailingSlashUrlPath(`/${article.categorySlug}`);
  const subcategoryHref = article.subcategorySlug
    ? toTrailingSlashUrlPath(`/${article.categorySlug}/${article.subcategorySlug}`)
    : '';

  const hasPublishedResources = payload.resources.some((r) => r.status === 'published');

  // Linked free/premium resources (published only)
  const linkedResources = (article.relatedResourceSlugs || [])
    .map((rSlug) =>
      payload.resources.find((r) => r.slug === rSlug && r.status === 'published'),
    )
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  // Approved affiliate recommendations (publicAffiliates projection + strict HTTPS & disclosure validation)
  const approvedAffiliatePool = (payload.approvedAffiliates || []).filter(
    (a) =>
      Boolean(
        a.id &&
          a.merchantName?.trim() &&
          a.productName?.trim() &&
          a.ctaText?.trim() &&
          a.disclosureText?.trim(),
      ) && isValidRealHttpsAffiliateUrl(a.affiliateUrl),
  );
  const directLinkedAffiliates = (article.affiliateIds || [])
    .map((affId) => approvedAffiliatePool.find((a) => a.id === affId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const projectionLinkedAffiliates = approvedAffiliatePool.filter(
    (a) =>
      a.linkedArticleIds?.includes(article.id) &&
      !directLinkedAffiliates.some((existing) => existing.id === a.id),
  );
  const linkedAffiliates = [...directLinkedAffiliates, ...projectionLinkedAffiliates];

  // Related articles: explicit editorial picks first, then same-category published articles
  const explicitRelated = (article.relatedArticleSlugs || [])
    .map((relSlug) =>
      payload.articles.find(
        (a) => a.slug === relSlug && a.id !== article.id && a.status === 'published',
      ),
    )
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const fallbackRelated = suggestRelatedArticles(
    article,
    payload.articles.filter((a) => !explicitRelated.some((e) => e.id === a.id)),
    3,
  );

  const relatedArticles = [...explicitRelated, ...fallbackRelated].slice(0, 3);
  const supportingImages = article.supportingImages || [];
  const { introHtml, sections: bodySections, remainingImages } = planInlineSupportingPlates(
    htmlWithAnchors,
    supportingImages,
    [article.coverImageUrl, article.pinterestImageUrl],
  );
  const keyTakeaways = article.keyTakeaways || [];
  const faqItems = article.faqItems || [];
  const sourceReferences = (article.sourceReferences || []).filter(
    (s) => s.label && isSafeUrl(s.url),
  );
  const hasQuickSummary = Boolean(article.quickAnswer || keyTakeaways.length > 0);
  const showDesktopRail =
    toc.length >= 2 ||
    (payload.siteSettings?.adsEnabled === true &&
      payload.siteSettings?.adDesktopRailEnabled === true &&
      article.showAdPlacements !== false);

  const trackedMilestonesRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    trackedMilestonesRef.current.clear();
    if (typeof window === 'undefined') return;

    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = (window.scrollY / docHeight) * 100;
      if (pct >= 50 && !trackedMilestonesRef.current.has(50)) {
        trackedMilestonesRef.current.add(50);
        trackArticleEngagement(article.slug, 50, payload.siteSettings);
      }
      if (pct >= 90 && !trackedMilestonesRef.current.has(90)) {
        trackedMilestonesRef.current.add(90);
        trackArticleEngagement(article.slug, 90, payload.siteSettings);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [article.slug, payload.siteSettings]);

  const coverAlt = article.coverImageAlt
    ? normalizePublicImageAlt(article.coverImageAlt)
    : article.title;

  return (
    <article className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">

      {/* 1. Breadcrumb & Category Header */}
      <header className="max-w-3xl mx-auto mb-10">
        <nav aria-label="Breadcrumb" className="text-xs text-[#625D56] mb-5">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <a
                href="/"
                onClick={(e) => handleLink(e, '/')}
                className="hover:text-[#1A1917] transition-colors"
              >
                Home
              </a>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <a
                href={categoryHref}
                onClick={(e) => handleLink(e, categoryHref)}
                className="uppercase tracking-widest font-semibold text-[#1B3B6F] hover:underline"
              >
                {categoryLabel}
              </a>
            </li>
            {article.subcategorySlug && (
              <>
                <li aria-hidden="true">/</li>
                <li>
                  <a
                    href={subcategoryHref}
                    onClick={(e) => handleLink(e, subcategoryHref)}
                    className="hover:text-[#1A1917] transition-colors"
                  >
                    {subcategoryLabel}
                  </a>
                </li>
              </>
            )}
            <li aria-hidden="true">·</li>
            <li className="tabular-nums">{article.readingTimeMinutes} min read</li>
          </ol>
        </nav>

        {/* 2. Single Editorial H1 */}
        <h1 className="font-serif text-3xl sm:text-5xl font-medium text-[#1A1917] leading-[1.12] mb-5">
          {article.title}
        </h1>

        {/* 3. Editorial Introduction / Deck */}
        {(article.subtitle || article.introduction) && (
          <div className="space-y-4 mb-6">
            {article.subtitle && (
              <p className="font-serif italic text-xl text-[#625D56] leading-relaxed">
                {article.subtitle}
              </p>
            )}
            {article.introduction && (
              <p className="text-base sm:text-[17px] text-[#1A1917]/90 leading-[1.75]">
                {article.introduction}
              </p>
            )}
          </div>
        )}

        {/* 4. Author, Profile & Dates */}
        <div className="pt-5 border-t border-[#E3DDD3] flex flex-wrap items-start sm:items-center justify-between gap-4 text-xs text-[#625D56]">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#1A1917]">By {article.authorName}</p>
            {article.authorProfile && (
              <p className="text-[11px] text-[#625D56]">{article.authorProfile}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            {formattedPublished && <span>Published {formattedPublished}</span>}
            {formattedUpdated && formattedUpdated !== formattedPublished && (
              <>
                <span aria-hidden="true">·</span>
                <span>Updated {formattedUpdated}</span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 5. 16:9 Editorial Hero Plate */}
      {article.coverImageUrl && (
        <div className="max-w-4xl mx-auto mb-12">
          <EditorialPlate
            src={article.coverImageUrl}
            alt={coverAlt}
            aspectClass="aspect-[16/9]"
            aspectRatio="16:9"
            width={article.coverImageWidth}
            height={article.coverImageHeight}
            creditName={article.coverImageCreditName}
            creditUrl={article.coverImageCreditUrl}
            unsplashUrl={article.coverImageUnsplashUrl}
            priority
          />
        </div>
      )}

      {/* 6. Reading Body + Single Responsive Table of Contents / Desktop Rail */}
      <div
        className={
          showDesktopRail
            ? 'max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-x-10 lg:gap-x-12 items-start'
            : 'max-w-2xl mx-auto'
        }
      >
        {/* Quick Answer & Key Takeaways */}
        {hasQuickSummary && (
          <div
            className={
              showDesktopRail
                ? 'lg:col-span-8 lg:col-start-1 max-w-2xl w-full mx-auto lg:mx-0'
                : ''
            }
          >
            <section
              aria-label="Key takeaways and quick answer"
              className="border border-[#E3DDD3] bg-[#F2EEE6]/55 p-6 mb-9 space-y-4"
            >
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#1B3B6F]">
                Quick Summary &amp; Key Takeaways
              </p>
              {article.quickAnswer && (
                <p className="text-sm sm:text-[15px] text-[#1A1917] leading-relaxed font-medium">
                  {article.quickAnswer}
                </p>
              )}
              {keyTakeaways.length > 0 && (
                <ul className="space-y-2 border-t border-[#E3DDD3] pt-3.5 text-sm text-[#1A1917]/90 list-disc pl-5">
                  {keyTakeaways.map((point, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {point}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* Single Responsive Table of Contents (Mobile inline above body / Sticky Desktop Rail) */}
        {showDesktopRail && (
          <aside className="lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-24 space-y-6 max-w-2xl w-full mx-auto lg:mx-0 mb-8 lg:mb-0">
            {toc.length >= 2 && (
              <nav
                aria-label="Table of contents"
                className="border border-[#E3DDD3] bg-[#FFFFFF] p-5 lg:p-6 space-y-3 lg:space-y-4"
              >
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#625D56]">
                  Table of Contents
                </p>
                <ol className="space-y-2 lg:space-y-2.5 text-xs border-t border-[#E3DDD3] pt-3 lg:pt-4">
                  {toc.map((heading) => (
                    <li key={heading.id} className={heading.level === 3 ? 'pl-3.5 text-[#625D56]' : ''}>
                      <a
                        href={`#${heading.id}`}
                        className="text-[#1A1917] hover:text-[#1B3B6F] underline decoration-[#E3DDD3] lg:no-underline underline-offset-4 transition-colors leading-snug block"
                      >
                        {heading.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            <div className="hidden lg:block">
              <AdPlacementSlot
                variant="desktop-rail"
                siteSettings={payload.siteSettings}
                articleShowAds={article.showAdPlacements}
              />
            </div>
          </aside>
        )}

        {/* Main 65-75ch Editorial Column */}
        <div
          className={
            showDesktopRail
              ? 'lg:col-span-8 lg:col-start-1 max-w-2xl w-full mx-auto lg:mx-0'
              : ''
          }
        >
          {/* Semantic Article Body with Inline Supporting Plates */}
          {introHtml && (
            <div
              className="text-[#1A1917] text-base sm:text-[17px] leading-[1.82] space-y-5 editorial-prose editorial-dropcap"
              dangerouslySetInnerHTML={{ __html: introHtml }}
            />
          )}

          {bodySections.map((section, idx) => (
            <div key={`body-section-${idx}`}>
              <div
                className={`text-[#1A1917] text-base sm:text-[17px] leading-[1.82] space-y-5 editorial-prose${
                  !introHtml && idx === 0 ? ' editorial-dropcap' : ''
                }`}
                dangerouslySetInnerHTML={{ __html: section.html }}
              />
              {section.plate && (
                <div className="my-8">
                  <EditorialPlate
                    src={section.plate.url}
                    alt={normalizePublicImageAlt(section.plate.alt)}
                    aspectClass="aspect-[4/3]"
                    aspectRatio="4:3"
                    width={section.plate.width}
                    height={section.plate.height}
                    creditName={section.plate.creditName}
                    creditUrl={section.plate.creditUrl}
                    unsplashUrl={section.plate.unsplashUrl}
                  />
                </div>
              )}
            </div>
          ))}

          {/* Controlled In-Content Ad / Partner Slot */}
          <AdPlacementSlot
            variant="in-content"
            siteSettings={payload.siteSettings}
            articleShowAds={article.showAdPlacements}
          />

          {/* Any Remaining Supporting Image Plates Beyond Body Sections */}
          {remainingImages.length > 0 && (
            <section
              aria-label="Supporting studio photography"
              className="mt-12 pt-8 border-t border-[#E3DDD3] space-y-8"
            >
              <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
                Visual Reference Plates
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {remainingImages.map((img, index) => (
                  <EditorialPlate
                    key={`${img.url}-${index}`}
                    src={img.url}
                    alt={normalizePublicImageAlt(img.alt)}
                    aspectClass="aspect-[4/3]"
                    aspectRatio="4:3"
                    width={img.width}
                    height={img.height}
                    creditName={img.creditName}
                    creditUrl={img.creditUrl}
                    unsplashUrl={img.unsplashUrl}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Linked Curated Free & Premium Resources */}
          {linkedResources.length > 0 && (
            <section
              aria-label="Referenced creative resources"
              className="mt-12 pt-8 border-t border-[#E3DDD3] space-y-5"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#1B3B6F] mb-1">
                  Curated Library Index
                </p>
                <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
                  Referenced Creative Resources
                </h2>
              </div>
              <div className="divide-y divide-[#E3DDD3] border border-[#E3DDD3] bg-[#FFFFFF]">
                {linkedResources.map((res) => {
                  const resHref = toTrailingSlashUrlPath(`/resources/${res.slug}`);
                  return (
                    <div
                      key={res.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-[11px] uppercase tracking-wider text-[#625D56]">
                          {res.pricingTier === 'free' ? 'Free Resource' : 'Premium Release'} ·{' '}
                          {res.licenseSummary}
                        </p>
                        <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                          <a
                            href={resHref}
                            onClick={(e) => handleLink(e, resHref)}
                            className="hover:text-[#1B3B6F] transition-colors"
                          >
                            {res.title}
                          </a>
                        </h3>
                        <p className="text-xs text-[#625D56] leading-relaxed">{res.summary}</p>
                      </div>
                      <a
                        href={resHref}
                        onClick={(e) => handleLink(e, resHref)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B3B6F] hover:underline shrink-0"
                      >
                        Inspect Resource
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Contextual Affiliate Recommendations (Approved Only, No Placeholders) */}
          {linkedAffiliates.length > 0 && (
            <section
              aria-label="Recommended studio tools and software"
              className="mt-12 pt-8 border-t border-[#E3DDD3] space-y-5"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#625D56] mb-1">
                  Recommended Tools · Partner Disclosure
                </p>
                <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
                  Studio Software &amp; Platforms Referenced
                </h2>
              </div>
              <div className="space-y-4">
                {linkedAffiliates.map((aff) => (
                  <div
                    key={aff.id}
                    className="border border-[#E3DDD3] bg-[#FFFFFF] p-5 sm:p-6 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-[#625D56]">
                          {aff.merchantName} · {aff.productCategory || aff.platform}
                        </p>
                        <h3 className="font-serif text-xl font-medium text-[#1A1917]">
                          {aff.productName}
                        </h3>
                        {aff.description && (
                          <p className="text-sm text-[#625D56] leading-relaxed">
                            {aff.description}
                          </p>
                        )}
                      </div>
                      <a
                        href={aff.affiliateUrl}
                        target="_blank"
                        rel="sponsored noopener noreferrer"
                        onClick={() =>
                          trackAffiliateClick(
                            {
                              platform: aff.platform,
                              merchantName: aff.merchantName,
                              productName: aff.productName,
                              placement: aff.placement,
                              articleSlug: article.slug,
                            },
                            payload.siteSettings,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors shrink-0 self-start"
                      >
                        {aff.ctaText}
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                    <p className="text-[11px] text-[#625D56] border-t border-[#E3DDD3] pt-2.5">
                      {aff.disclosureText}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* FAQ Section */}
          {faqItems.length > 0 && (
            <section
              aria-label="Frequently asked questions"
              className="mt-12 pt-8 border-t border-[#E3DDD3] space-y-5"
            >
              <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
                Frequently Asked Questions
              </h2>
              <div className="divide-y divide-[#E3DDD3] border-y border-[#E3DDD3]">
                {faqItems.map((item, idx) => (
                  <details key={idx} className="group py-4">
                    <summary className="flex items-center justify-between gap-4 cursor-pointer list-none font-serif text-lg font-medium text-[#1A1917]">
                      <span>{item.question}</span>
                      <ChevronDown
                        className="w-4 h-4 text-[#625D56] shrink-0 transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="mt-3 text-sm text-[#625D56] leading-relaxed pr-6">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* Source References & Citations (AEO / GEO Credibility) */}
          {sourceReferences.length > 0 && (
            <section
              aria-label="Source references and citations"
              className="mt-10 pt-6 border-t border-[#E3DDD3] space-y-2.5"
            >
              <h2 className="font-serif text-lg font-medium text-[#1A1917]">
                Sources &amp; Further Reference
              </h2>
              <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#625D56]">
                {sourceReferences.map((ref, idx) => (
                  <li key={`${ref.url}-${idx}`}>
                    <a
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1B3B6F] hover:underline"
                    >
                      {ref.label}
                    </a>
                    {ref.publisher ? <span> — {ref.publisher}</span> : null}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Topics Metadata Line (Zero Pills) */}
          {article.tags.length > 0 && (
            <div className="mt-10 pt-6 border-t border-[#E3DDD3] text-xs text-[#625D56]">
              <span className="font-semibold text-[#1A1917] mr-2">Topics:</span>
              {article.tags.join(' · ')}
            </div>
          )}

          {/* Controlled Lower-Article Ad / AdGet Notice */}
          <AdPlacementSlot
            variant="lower-article"
            siteSettings={payload.siteSettings}
            articleShowAds={article.showAdPlacements}
          />

          {/* Final Editorial CTA (Hidden while no published resources exist) */}
          {hasPublishedResources && (
            <aside className="mt-12 border border-[#E3DDD3] bg-[#F2EEE6]/70 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-md">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#1B3B6F]">
                  Continue Exploring
                </p>
                <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
                  Explore Fonts, Mockups &amp; Studio Tools
                </h2>
                <p className="text-xs text-[#625D56] leading-relaxed">
                  Guides and recommendations across our Creative Resource Library with clear licensing notes and practical usage scope.
                </p>
              </div>
              <a
                href="/resources/"
                onClick={(e) => handleLink(e, '/resources/')}
                className="inline-flex items-center gap-2 px-5 py-3 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors shrink-0 self-start sm:self-center"
              >
                Open Resource Library
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </aside>
          )}
        </div>
      </div>

      {/* 16. Further Reading / Related Articles */}
      {relatedArticles.length > 0 && (
        <section className="max-w-7xl mx-auto mt-20 pt-12 border-t border-[#E3DDD3]">
          <h2 className="font-serif text-2xl font-medium text-[#1A1917] mb-8">
            Further Reading in {categoryLabel}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {relatedArticles.map((item) => (
              <ArticleEntryCard key={item.id} article={item} onNavigate={onNavigate} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
