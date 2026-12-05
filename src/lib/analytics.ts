import type { SiteSettingsRecord } from './contentTypes.ts';

export type AnalyticsConsentState = 'granted' | 'denied' | 'unset';

export interface PinterestAttribution {
  isPinterestTraffic: boolean;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrerHost: string | null;
}

const CONSENT_STORAGE_KEY = 'folio_form_analytics_consent_v1';

export function isValidGa4MeasurementId(raw: string | undefined | null): boolean {
  if (!raw) return false;
  return /^G-[A-Z0-9]{4,20}$/.test(raw.trim().toUpperCase());
}

export function resolveMeasurementId(siteSettings: SiteSettingsRecord | null): string | null {
  const fromSettings = siteSettings?.gaMeasurementId?.trim().toUpperCase() || '';
  if (isValidGa4MeasurementId(fromSettings)) return fromSettings;

  const fromEnv =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    typeof import.meta.env.VITE_GA_MEASUREMENT_ID === 'string'
      ? import.meta.env.VITE_GA_MEASUREMENT_ID.trim().toUpperCase()
      : '';
  if (isValidGa4MeasurementId(fromEnv)) return fromEnv;

  return null;
}

export function extractPinterestAttribution(
  search: string,
  referrer: string,
): PinterestAttribution {
  let utmSource: string | null = null;
  let utmMedium: string | null = null;
  let utmCampaign: string | null = null;

  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    utmSource = params.get('utm_source');
    utmMedium = params.get('utm_medium');
    utmCampaign = params.get('utm_campaign');
  } catch {
    // Ignore malformed query string
  }

  let referrerHost: string | null = null;
  if (referrer) {
    try {
      referrerHost = new URL(referrer).hostname.toLowerCase();
    } catch {
      referrerHost = null;
    }
  }

  const isPinUtm = (utmSource || '').toLowerCase().includes('pinterest');
  const isPinRef = Boolean(
    referrerHost && (referrerHost.includes('pinterest.') || referrerHost === 'pin.it'),
  );

  return {
    isPinterestTraffic: isPinUtm || isPinRef,
    utmSource,
    utmMedium,
    utmCampaign,
    referrerHost,
  };
}

export function getStoredAnalyticsConsent(): AnalyticsConsentState {
  if (typeof window === 'undefined') return 'unset';
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === 'granted' || val === 'denied') return val;
  } catch {
    // Storage unavailable in restricted browser privacy modes
  }
  return 'unset';
}

export function setStoredAnalyticsConsent(next: 'granted' | 'denied'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, next);
  } catch {
    // Ignore storage quota / privacy error
  }
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __ffGaInitializedId?: string;
  }
}

export function isAnalyticsActive(siteSettings: SiteSettingsRecord | null): boolean {
  if (typeof window === 'undefined') return false;
  const measurementId = resolveMeasurementId(siteSettings);
  if (!measurementId) return false;
  const consentRequired = siteSettings?.analyticsConsentRequired !== false;
  if (!consentRequired) return true;
  return getStoredAnalyticsConsent() === 'granted';
}

export function initializeAnalyticsIfPermitted(siteSettings: SiteSettingsRecord | null): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (window.location.pathname.startsWith('/admin')) return false;

  const measurementId = resolveMeasurementId(siteSettings);
  if (!measurementId) return false;

  const consentRequired = siteSettings?.analyticsConsentRequired !== false;
  if (consentRequired && getStoredAnalyticsConsent() !== 'granted') {
    return false;
  }

  if (window.__ffGaInitializedId === measurementId) {
    return true;
  }

  const hasExistingGoogleTag = Boolean(
    (window as Window & { __ffThirdPartyLoaderBound?: boolean }).__ffThirdPartyLoaderBound ||
      document.querySelector('script[src*="googletagmanager.com/"]'),
  );

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
  }
  window.gtag('config', measurementId, {
    anonymize_ip: true,
    send_page_view: false,
  });

  if (!hasExistingGoogleTag && !document.getElementById('ff-ga4-script')) {
    const script = document.createElement('script');
    script.id = 'ff-ga4-script';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }

  window.__ffGaInitializedId = measurementId;
  return true;
}

function sendAnalyticsEvent(
  eventName: string,
  params: Record<string, unknown>,
  siteSettings: SiteSettingsRecord | null,
): void {
  if (!isAnalyticsActive(siteSettings)) return;
  if (!window.gtag) {
    initializeAnalyticsIfPermitted(siteSettings);
  }
  if (window.gtag) {
    window.gtag('event', eventName, params);
  }
}

export function trackPageView(
  pathname: string,
  pageTitle: string,
  siteSettings: SiteSettingsRecord | null,
): void {
  if (typeof window === 'undefined' || pathname.startsWith('/admin')) return;
  const pinAttr = extractPinterestAttribution(window.location.search, document.referrer);
  sendAnalyticsEvent(
    'page_view',
    {
      page_path: pathname,
      page_title: pageTitle,
      traffic_channel: pinAttr.isPinterestTraffic ? 'pinterest' : 'organic_or_direct',
      ...(pinAttr.utmSource ? { utm_source: pinAttr.utmSource } : {}),
      ...(pinAttr.utmCampaign ? { utm_campaign: pinAttr.utmCampaign } : {}),
    },
    siteSettings,
  );
}

export function trackArticleEngagement(
  articleSlug: string,
  milestonePercent: 50 | 90,
  siteSettings: SiteSettingsRecord | null,
): void {
  sendAnalyticsEvent(
    'article_scroll_milestone',
    {
      article_slug: articleSlug,
      scroll_percent: milestonePercent,
    },
    siteSettings,
  );
}

export function trackAffiliateClick(
  details: {
    platform: string;
    merchantName: string;
    productName: string;
    placement: string;
    articleSlug?: string;
  },
  siteSettings: SiteSettingsRecord | null,
): void {
  sendAnalyticsEvent(
    'affiliate_outbound_click',
    {
      platform: details.platform,
      merchant_name: details.merchantName,
      product_name: details.productName,
      placement: details.placement,
      ...(details.articleSlug ? { article_slug: details.articleSlug } : {}),
    },
    siteSettings,
  );
}

export function trackResourceOutboundClick(
  details: {
    resourceSlug: string;
    pricingTier: 'free' | 'premium';
    isAffiliate: boolean;
  },
  siteSettings: SiteSettingsRecord | null,
): void {
  sendAnalyticsEvent(
    'resource_outbound_click',
    {
      resource_slug: details.resourceSlug,
      pricing_tier: details.pricingTier,
      is_affiliate: details.isAffiliate,
    },
    siteSettings,
  );
}

export function trackAdSlotClick(
  variant: string,
  label: string,
  siteSettings: SiteSettingsRecord | null,
): void {
  sendAnalyticsEvent(
    'ad_slot_click',
    {
      slot_variant: variant,
      network_label: label,
    },
    siteSettings,
  );
}
