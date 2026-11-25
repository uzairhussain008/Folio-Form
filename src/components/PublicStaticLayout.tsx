import type { SiteConfig } from '../config/site.ts';
import type { PublicSitePayload } from '../lib/contentTypes.ts';
import type { MatchedRoute } from '../lib/router.ts';
import { SiteHeader } from './SiteHeader.tsx';
import { SiteFooter } from './SiteFooter.tsx';
import { AnalyticsConsentBanner } from './AnalyticsConsentBanner.tsx';
import { HomePage } from '../pages/HomePage.tsx';
import { BlogListPage } from '../pages/BlogListPage.tsx';
import { ArticleDetailPage } from '../pages/ArticleDetailPage.tsx';
import { CategoryPage } from '../pages/CategoryPage.tsx';
import { ResourcesListPage } from '../pages/ResourcesListPage.tsx';
import { ResourceDetailPage } from '../pages/ResourceDetailPage.tsx';
import {
  AboutPage,
  AffiliateDisclosurePage,
  PrivacyPolicyPage,
} from '../pages/EditorialInfoPages.tsx';
import { NotFoundPage } from '../pages/NotFoundPage.tsx';

interface PublicStaticLayoutProps {
  matched: MatchedRoute;
  currentPath: string;
  pageNumber: number;
  site: SiteConfig;
  payload: PublicSitePayload;
}

const noopNavigate = () => {};

/**
 * Renders the static HTML document body using the exact public components and design.
 * Only interactive islands (#ff-island-header, #ff-island-archive on /blog & /resources,
 * and #ff-island-consent) are hydrated in the browser by src/public-hydrate.tsx.
 */
export function PublicStaticLayout({
  matched,
  currentPath,
  pageNumber,
  site,
  payload,
}: PublicStaticLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1A1917]">
      <div id="ff-island-header" data-current-path={currentPath}>
        <SiteHeader site={site} currentPath={currentPath} onNavigate={noopNavigate} />
      </div>

      <main className="flex-1">
        {matched.kind === 'home' && (
          <HomePage site={site} payload={payload} onNavigate={noopNavigate} />
        )}

        {matched.kind === 'blog' && (
          <div id="ff-island-archive" data-archive-kind="blog" data-current-page={pageNumber}>
            <BlogListPage
              payload={payload}
              currentPage={pageNumber}
              paginationMode="path"
              onNavigate={noopNavigate}
            />
          </div>
        )}

        {matched.kind === 'article' && (
          <ArticleDetailPage slug={matched.slug} payload={payload} onNavigate={noopNavigate} />
        )}

        {matched.kind === 'category' && (
          <CategoryPage
            categorySlug={matched.categorySlug}
            currentPage={pageNumber}
            paginationMode="path"
            payload={payload}
            onNavigate={noopNavigate}
          />
        )}

        {matched.kind === 'subcategory' && (
          <CategoryPage
            categorySlug={matched.categorySlug}
            subcategorySlug={matched.subcategorySlug}
            currentPage={pageNumber}
            paginationMode="path"
            payload={payload}
            onNavigate={noopNavigate}
          />
        )}

        {matched.kind === 'resources_index' && (
          <div
            id="ff-island-archive"
            data-archive-kind="resources_index"
            data-current-page={pageNumber}
          >
            <ResourcesListPage
              payload={payload}
              currentPage={pageNumber}
              paginationMode="path"
              onNavigate={noopNavigate}
            />
          </div>
        )}

        {matched.kind === 'resource' && (
          <ResourceDetailPage slug={matched.slug} payload={payload} onNavigate={noopNavigate} />
        )}

        {matched.kind === 'about' && <AboutPage site={site} onNavigate={noopNavigate} />}
        {matched.kind === 'privacy' && (
          <PrivacyPolicyPage site={site} onNavigate={noopNavigate} />
        )}
        {matched.kind === 'affiliate_disclosure' && (
          <AffiliateDisclosurePage site={site} onNavigate={noopNavigate} />
        )}
        {matched.kind === 'not_found' && (
          <NotFoundPage missingPath={matched.path} onNavigate={noopNavigate} />
        )}
      </main>

      <SiteFooter site={site} onNavigate={noopNavigate} />

      <div id="ff-island-consent" data-current-path={currentPath}>
        <AnalyticsConsentBanner
          siteSettings={payload.siteSettings}
          currentPath={currentPath}
          onNavigate={noopNavigate}
        />
      </div>
    </div>
  );
}
