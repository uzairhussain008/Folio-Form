import { ArrowUpRight } from 'lucide-react';
import type { PublicSitePayload } from '../lib/contentTypes.ts';
import { trackAffiliateClick, trackResourceOutboundClick } from '../lib/analytics.ts';
import { isValidRealHttpsAffiliateUrl } from '../lib/editorial.ts';
import { isSafeUrl, sanitizeRichHtml } from '../lib/sanitize.ts';
import { EditorialPlate } from '../components/EditorialPlate.tsx';
import { ArticleEntryCard } from '../components/ArticleEntryCard.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

interface ResourceDetailPageProps {
  slug: string;
  payload: PublicSitePayload;
  onNavigate: (path: string) => void;
}

export function ResourceDetailPage({
  slug,
  payload,
  onNavigate,
}: ResourceDetailPageProps) {
  const resource = payload.resources.find(
    (r) => r.slug === slug && r.status === 'published',
  );

  if (!resource) {
    return (
      <NotFoundPage
        missingPath={`/resources/${slug}/`}
        payload={payload}
        onNavigate={onNavigate}
        customHeadline="This creative resource could not be found in the public index."
      />
    );
  }

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  const safeBody = sanitizeRichHtml(resource.descriptionHtml);
  const safeExternalUrl = isSafeUrl(resource.externalUrl) ? resource.externalUrl : '';

  const rawLinkedAffiliate = resource.affiliateId
    ? (payload.approvedAffiliates || []).find((a) => a.id === resource.affiliateId) || null
    : null;
  const linkedAffiliate =
    rawLinkedAffiliate &&
    rawLinkedAffiliate.ctaText?.trim() &&
    rawLinkedAffiliate.disclosureText?.trim() &&
    isValidRealHttpsAffiliateUrl(rawLinkedAffiliate.affiliateUrl)
      ? rawLinkedAffiliate
      : null;

  const relatedArticles = (resource.relatedArticleSlugs || [])
    .map((artSlug) =>
      payload.articles.find((a) => a.slug === artSlug && a.status === 'published'),
    )
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
      <nav aria-label="Breadcrumb" className="text-xs text-[#625D56]">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-[#1A1917]">
              Home
            </a>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <a
              href="/resources/"
              onClick={(e) => handleLink(e, '/resources/')}
              className="hover:text-[#1A1917]"
            >
              Resource Library
            </a>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-[#1A1917] font-medium">{resource.title}</li>
        </ol>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6">
          <EditorialPlate
            src={resource.coverImageUrl}
            alt={resource.coverImageAlt || resource.title}
            aspectClass="aspect-[4/3]"
            aspectRatio="4:3"
            creditName={resource.coverImageCreditName}
            creditUrl={resource.coverImageCreditUrl}
            unsplashUrl={resource.coverImageUnsplashUrl}
            priority
          />
        </div>

        <div className="lg:col-span-6 space-y-6">
          <p className="text-xs font-medium uppercase tracking-widest text-[#1B3B6F]">
            {resource.categorySlug.replace(/-/g, ' ')} ·{' '}
            {resource.pricingTier === 'free' ? 'Free Studio Resource' : 'Premium Release'}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1A1917]">
            {resource.title}
          </h1>
          <p className="text-base text-[#625D56] leading-relaxed">{resource.summary}</p>

          <dl className="border-y border-[#E3DDD3] divide-y divide-[#E3DDD3] text-sm">
            {resource.resourceType && (
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#625D56]">Format / Type</dt>
                <dd className="font-medium text-[#1A1917]">{resource.resourceType}</dd>
              </div>
            )}
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#625D56]">License</dt>
              <dd className="font-medium text-[#1A1917]">{resource.licenseSummary}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#625D56]">Access Tier</dt>
              <dd className="font-medium text-[#1A1917] capitalize">{resource.pricingTier}</dd>
            </div>
          </dl>

          {linkedAffiliate ? (
            <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 space-y-2.5">
              <a
                href={linkedAffiliate.affiliateUrl}
                target="_blank"
                rel="sponsored noopener noreferrer"
                onClick={() => {
                  trackAffiliateClick(
                    {
                      platform: linkedAffiliate.platform,
                      merchantName: linkedAffiliate.merchantName,
                      productName: linkedAffiliate.productName,
                      placement: linkedAffiliate.placement,
                    },
                    payload.siteSettings,
                  );
                  trackResourceOutboundClick(
                    {
                      resourceSlug: resource.slug,
                      pricingTier: resource.pricingTier,
                      isAffiliate: true,
                    },
                    payload.siteSettings,
                  );
                }}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors"
              >
                {linkedAffiliate.ctaText}
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <p className="text-[11px] text-[#625D56]">{linkedAffiliate.disclosureText}</p>
            </div>
          ) : (
            safeExternalUrl && (
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackResourceOutboundClick(
                    {
                      resourceSlug: resource.slug,
                      pricingTier: resource.pricingTier,
                      isAffiliate: false,
                    },
                    payload.siteSettings,
                  )
                }
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors"
              >
                Visit Resource Source
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </a>
            )
          )}
        </div>
      </div>

      {safeBody && (
        <div
          className="max-w-2xl pt-10 border-t border-[#E3DDD3] text-[#1A1917] text-base leading-[1.8] space-y-5 editorial-prose"
          dangerouslySetInnerHTML={{ __html: safeBody }}
        />
      )}

      {resource.tags && resource.tags.length > 0 && (
        <div className="max-w-2xl pt-6 border-t border-[#E3DDD3] text-xs text-[#625D56]">
          <span className="font-semibold text-[#1A1917] mr-2">Tags:</span>
          {resource.tags.join(' · ')}
        </div>
      )}

      {relatedArticles.length > 0 && (
        <section className="pt-12 border-t border-[#E3DDD3] space-y-6">
          <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
            Featured in Editorial Guides
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {relatedArticles.map((art) => (
              <ArticleEntryCard key={art.id} article={art} onNavigate={onNavigate} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
