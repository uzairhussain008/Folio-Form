import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SiteConfig } from './config/site.ts';
import type { PublicSitePayload } from './lib/contentTypes.ts';
import { buildSiteConfigFromSettings } from './lib/staticSiteGenerator.ts';
import {
  matchRoute,
  normalizePathname,
  parsePageNumberFromSearch,
  toTrailingSlashUrlPath,
} from './lib/router.ts';
import { buildPublicNavSummary } from './lib/editorial.ts';
import { resolvePageSeoMeta, syncClientSeoHead } from './lib/seo.ts';
import { buildJsonLdGraphForRoute } from './lib/schema.ts';
import {
  initializeAnalyticsIfPermitted,
  trackPageView,
} from './lib/analytics.ts';
import { isSafeUrl } from './lib/sanitize.ts';
import { SiteHeader } from './components/SiteHeader.tsx';
import { SiteFooter } from './components/SiteFooter.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AnalyticsConsentBanner } from './components/AnalyticsConsentBanner.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { BlogListPage } from './pages/BlogListPage.tsx';
import { ArticleDetailPage } from './pages/ArticleDetailPage.tsx';
import { CategoryPage } from './pages/CategoryPage.tsx';
import { ResourcesListPage } from './pages/ResourcesListPage.tsx';
import { ResourceDetailPage } from './pages/ResourceDetailPage.tsx';
import {
  AboutPage,
  AffiliateDisclosurePage,
  PrivacyPolicyPage,
} from './pages/EditorialInfoPages.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';

export interface AppProps {
  initialPath?: string;
  initialPayload?: PublicSitePayload;
}

const DEFAULT_EMPTY_PAYLOAD: PublicSitePayload = {
  configured: true,
  databaseStatus: 'connected',
  siteSettings: null,
  categories: [],
  articles: [],
  resources: [],
  approvedAffiliates: [],
};

function normalizeUrlWithQuery(rawUrl: string): string {
  const withoutHash = rawUrl.split('#')[0] || '/';
  const qIndex = withoutHash.indexOf('?');
  if (qIndex === -1) {
    const clean = normalizePathname(withoutHash);
    return clean.startsWith('/admin') ? clean : toTrailingSlashUrlPath(clean);
  }
  const cleanPath = normalizePathname(withoutHash.slice(0, qIndex));
  const formattedPath = cleanPath.startsWith('/admin')
    ? cleanPath
    : toTrailingSlashUrlPath(cleanPath);
  const rawQuery = withoutHash.slice(qIndex + 1);
  return rawQuery ? `${formattedPath}?${rawQuery}` : formattedPath;
}

export function App({ initialPath, initialPayload }: AppProps) {
  const [currentUrl, setCurrentUrl] = useState<string>(() => {
    if (initialPath) return normalizeUrlWithQuery(initialPath);
    if (typeof window !== 'undefined') {
      return normalizeUrlWithQuery(`${window.location.pathname}${window.location.search}`);
    }
    return '/';
  });

  const [payload, setPayload] = useState<PublicSitePayload>(() => {
    if (initialPayload) return initialPayload;
    if (typeof window !== 'undefined') {
      const ssrWindow = window as Window & { __INITIAL_EDITORIAL_STATE__?: PublicSitePayload };
      if (ssrWindow.__INITIAL_EDITORIAL_STATE__) {
        return ssrWindow.__INITIAL_EDITORIAL_STATE__;
      }
    }
    return DEFAULT_EMPTY_PAYLOAD;
  });

  const lastTrackedPageKey = useRef<string>('');

  const refreshPublicPayload = useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      const res = await fetch('/api/content/public');
      if (res.ok) {
        const data = (await res.json()) as PublicSitePayload;
        setPayload(data);
      }
    } catch {
      // Keep current payload on transient failure
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setCurrentUrl(normalizeUrlWithQuery(`${window.location.pathname}${window.location.search}`));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ssrWindow = window as Window & { __INITIAL_EDITORIAL_STATE__?: PublicSitePayload };
    if (ssrWindow.__INITIAL_EDITORIAL_STATE__) return;
    void refreshPublicPayload();
  }, [refreshPublicPayload]);

  const site: SiteConfig = useMemo(
    () => buildSiteConfigFromSettings(payload.siteSettings),
    [payload.siteSettings],
  );
  const navSummary = useMemo(() => buildPublicNavSummary(payload), [payload]);

  const currentPath = normalizePathname(currentUrl);
  const currentPage = parsePageNumberFromSearch(currentUrl);
  const matched = matchRoute(currentPath, payload.categories);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const effectiveBase =
      payload.siteSettings?.canonicalBaseUrl && isSafeUrl(payload.siteSettings.canonicalBaseUrl)
        ? payload.siteSettings.canonicalBaseUrl.replace(/\/+$/, '')
        : window.location.origin;

    const seo = resolvePageSeoMeta(
      matched,
      site,
      payload.articles,
      payload.resources,
      payload.categories,
      payload.siteSettings,
      currentPage,
    );
    const jsonLd = buildJsonLdGraphForRoute(matched, site, payload, effectiveBase);
    syncClientSeoHead(seo, effectiveBase, jsonLd);

    initializeAnalyticsIfPermitted(payload.siteSettings);
    const trackKey = `${currentUrl}|${seo.title}`;
    if (lastTrackedPageKey.current !== trackKey) {
      lastTrackedPageKey.current = trackKey;
      trackPageView(currentPath, seo.title, payload.siteSettings);
    }
  }, [currentUrl, currentPath, currentPage, matched, site, payload]);

  const handleNavigate = useCallback((targetPath: string) => {
    const next = normalizeUrlWithQuery(targetPath);
    if (typeof window !== 'undefined') {
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== next) {
        window.history.pushState({}, '', next);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setCurrentUrl(next);
  }, []);

  if (matched.kind === 'admin') {
    return (
      <ErrorBoundary>
        <AdminDashboardPage
          section={matched.section}
          itemId={matched.itemId}
          site={site}
          payload={payload}
          onNavigate={handleNavigate}
          onPublicDataRefresh={refreshPublicPayload}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1A1917]">
        <SiteHeader
          site={site}
          currentPath={currentPath}
          navSummary={navSummary}
          onNavigate={handleNavigate}
        />

        <main className="flex-1">
          {matched.kind === 'home' && (
            <HomePage site={site} payload={payload} onNavigate={handleNavigate} />
          )}
          {matched.kind === 'blog' && (
            <BlogListPage
              payload={payload}
              currentPage={currentPage}
              onNavigate={handleNavigate}
            />
          )}
          {matched.kind === 'article' && (
            <ArticleDetailPage
              slug={matched.slug}
              payload={payload}
              onNavigate={handleNavigate}
            />
          )}
          {matched.kind === 'category' && (
            <CategoryPage
              categorySlug={matched.categorySlug}
              currentPage={currentPage}
              payload={payload}
              onNavigate={handleNavigate}
            />
          )}
          {matched.kind === 'subcategory' && (
            <CategoryPage
              categorySlug={matched.categorySlug}
              subcategorySlug={matched.subcategorySlug}
              currentPage={currentPage}
              payload={payload}
              onNavigate={handleNavigate}
            />
          )}
          {matched.kind === 'resources_index' && (
            <ResourcesListPage
              payload={payload}
              currentPage={currentPage}
              onNavigate={handleNavigate}
            />
          )}
          {matched.kind === 'resource' && (
            <ResourceDetailPage
              slug={matched.slug}
              payload={payload}
              onNavigate={handleNavigate}
            />
          )}
          {matched.kind === 'about' && (
            <AboutPage site={site} onNavigate={handleNavigate} />
          )}
          {matched.kind === 'privacy' && (
            <PrivacyPolicyPage site={site} onNavigate={handleNavigate} />
          )}
          {matched.kind === 'affiliate_disclosure' && (
            <AffiliateDisclosurePage site={site} onNavigate={handleNavigate} />
          )}
          {matched.kind === 'not_found' && (
            <NotFoundPage
              missingPath={matched.path}
              payload={payload}
              onNavigate={handleNavigate}
            />
          )}
        </main>

        <SiteFooter site={site} navSummary={navSummary} onNavigate={handleNavigate} />
        <AnalyticsConsentBanner
          siteSettings={payload.siteSettings}
          currentPath={currentPath}
          onNavigate={handleNavigate}
        />
      </div>
    </ErrorBoundary>
  );
}

export default App;
