import { useEffect, useState } from 'react';
import type { SiteSettingsRecord } from '../lib/contentTypes.ts';
import {
  getStoredAnalyticsConsent,
  initializeAnalyticsIfPermitted,
  resolveMeasurementId,
  setStoredAnalyticsConsent,
  trackPageView,
} from '../lib/analytics.ts';

interface AnalyticsConsentBannerProps {
  siteSettings: SiteSettingsRecord | null;
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function AnalyticsConsentBanner({
  siteSettings,
  currentPath,
  onNavigate,
}: AnalyticsConsentBannerProps) {
  const [visible, setVisible] = useState(false);

  const measurementId = resolveMeasurementId(siteSettings);
  const consentRequired = siteSettings?.analyticsConsentRequired !== false;

  useEffect(() => {
    if (!measurementId || !consentRequired) {
      setVisible(false);
      return;
    }
    setVisible(getStoredAnalyticsConsent() === 'unset');
  }, [measurementId, consentRequired]);

  if (!visible || !measurementId) return null;

  const handleChoice = (choice: 'granted' | 'denied') => {
    setStoredAnalyticsConsent(choice);
    setVisible(false);
    if (choice === 'granted') {
      initializeAnalyticsIfPermitted(siteSettings);
      trackPageView(currentPath, document.title, siteSettings);
    }
  };

  return (
    <aside
      aria-label="Reader privacy and analytics consent"
      className="fixed bottom-4 right-4 z-50 max-w-sm border border-[#E3DDD3] bg-[#FFFFFF] p-5 shadow-sm space-y-3"
    >
      <p className="text-[11px] font-semibold uppercase tracking-widest text-[#1B3B6F]">
        Reader Privacy
      </p>
      <p className="text-xs text-[#625D56] leading-relaxed">
        We use lightweight, anonymized analytics only with your permission to see which studio essays and tools readers find useful. No behavioral ad profiling.{' '}
        <a
          href="/privacy-policy/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/privacy-policy/');
          }}
          className="text-[#1B3B6F] underline underline-offset-4"
        >
          Privacy Policy
        </a>
      </p>
      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => handleChoice('granted')}
          className="px-3.5 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors"
        >
          Allow Analytics
        </button>
        <button
          type="button"
          onClick={() => handleChoice('denied')}
          className="px-3.5 py-2 text-xs font-medium border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917] hover:border-[#1A1917] transition-colors"
        >
          Decline
        </button>
      </div>
    </aside>
  );
}
