import { hydrateRoot } from 'react-dom/client';
import type { SiteConfig } from './config/site.ts';
import type { PublicSitePayload, SiteSettingsRecord } from './lib/contentTypes.ts';
import type { PublicNavSummary } from './lib/editorial.ts';
import { buildSiteConfigFromSettings } from './lib/staticSiteGenerator.ts';
import {
  initializeAnalyticsIfPermitted,
  trackArticleEngagement,
  trackPageView,
} from './lib/analytics.ts';
import { SiteHeader } from './components/SiteHeader.tsx';
import { AnalyticsConsentBanner } from './components/AnalyticsConsentBanner.tsx';
import { BlogListPage } from './pages/BlogListPage.tsx';
import { ResourcesListPage } from './pages/ResourcesListPage.tsx';
import './index.css';

interface PublicStaticBootstrap {
  site?: { brandName?: string };
  siteSettings?: SiteSettingsRecord | null;
  navSummary?: PublicNavSummary;
  archiveKind?: 'blog' | 'resources_index';
  currentPage?: number;
  archivePayload?: PublicSitePayload;
  articleSlug?: string;
}

declare global {
  interface Window {
    __FF_PUBLIC_BOOTSTRAP__?: PublicStaticBootstrap;
  }
}

function staticNavigate(targetPath: string): void {
  if (typeof window === 'undefined') return;
  if (!targetPath || targetPath.startsWith('/admin')) return;
  window.location.assign(targetPath);
}

const bootstrap: PublicStaticBootstrap =
  (typeof window !== 'undefined' && window.__FF_PUBLIC_BOOTSTRAP__) || {};

const siteSettings: SiteSettingsRecord | null = bootstrap.siteSettings || null;
const baseSiteConfig = buildSiteConfigFromSettings(siteSettings);
const site: SiteConfig = {
  ...baseSiteConfig,
  brandName: bootstrap.site?.brandName || baseSiteConfig.brandName,
};
const currentPath =
  typeof window !== 'undefined' ? window.location.pathname || '/' : '/';

// 1. Hydrate SiteHeader (mobile drawer toggle + Escape key handling)
const headerMount = document.getElementById('ff-island-header');
if (headerMount) {
  const headerPath = headerMount.getAttribute('data-current-path') || currentPath;
  hydrateRoot(
    headerMount,
    <SiteHeader
      site={site}
      currentPath={headerPath}
      navSummary={bootstrap.navSummary}
      onNavigate={staticNavigate}
    />,
  );
}

// 2. Hydrate archive filter/search island ONLY on /blog or /resources pages
const archiveMount = document.getElementById('ff-island-archive');
if (archiveMount && bootstrap.archivePayload) {
  const archiveKind =
    archiveMount.getAttribute('data-archive-kind') || bootstrap.archiveKind;
  const pageNumAttr = Number(archiveMount.getAttribute('data-current-page') || '1');
  const safePage = Number.isInteger(pageNumAttr) && pageNumAttr >= 1 ? pageNumAttr : 1;

  if (archiveKind === 'blog') {
    hydrateRoot(
      archiveMount,
      <BlogListPage
        payload={bootstrap.archivePayload}
        currentPage={safePage}
        paginationMode="path"
        onNavigate={staticNavigate}
      />,
    );
  } else if (archiveKind === 'resources_index') {
    hydrateRoot(
      archiveMount,
      <ResourcesListPage
        payload={bootstrap.archivePayload}
        currentPage={safePage}
        paginationMode="path"
        onNavigate={staticNavigate}
      />,
    );
  }
}

// 3. Hydrate AnalyticsConsentBanner + wire consented GA4 page/scroll tracking
const consentMount = document.getElementById('ff-island-consent');
if (consentMount) {
  const consentPath = consentMount.getAttribute('data-current-path') || currentPath;
  hydrateRoot(
    consentMount,
    <AnalyticsConsentBanner
      siteSettings={siteSettings}
      currentPath={consentPath}
      onNavigate={staticNavigate}
    />,
  );
}

if (typeof window !== 'undefined') {
  initializeAnalyticsIfPermitted(siteSettings);
  trackPageView(currentPath, document.title, siteSettings);

  if (bootstrap.articleSlug) {
    const slug = bootstrap.articleSlug;
    const reached = new Set<number>();
    window.addEventListener(
      'scroll',
      () => {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (docHeight <= 0) return;
        const pct = (window.scrollY / docHeight) * 100;
        if (pct >= 50 && !reached.has(50)) {
          reached.add(50);
          trackArticleEngagement(slug, 50, siteSettings);
        }
        if (pct >= 90 && !reached.has(90)) {
          reached.add(90);
          trackArticleEngagement(slug, 90, siteSettings);
        }
      },
      { passive: true },
    );
  }
}
