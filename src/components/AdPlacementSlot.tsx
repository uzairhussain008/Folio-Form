import { ArrowUpRight } from 'lucide-react';
import type { SiteSettingsRecord } from '../lib/contentTypes.ts';
import { trackAdSlotClick } from '../lib/analytics.ts';
import { isValidConfiguredAdUrl } from '../lib/editorial.ts';

interface AdPlacementSlotProps {
  variant: 'in-content' | 'lower-article' | 'desktop-rail';
  siteSettings: SiteSettingsRecord | null;
  articleShowAds?: boolean;
}

/**
 * Controlled, zero-popup, zero-CLS editorial ad / promotional partner slot.
 * Only renders when globally enabled AND permitted for the active article,
 * and never invents fake ad copy when no valid partner/AdGet URL is configured.
 */
export function AdPlacementSlot({
  variant,
  siteSettings,
  articleShowAds = true,
}: AdPlacementSlotProps) {
  if (!siteSettings || articleShowAds === false) return null;

  const slotGloballyOn =
    siteSettings.adsEnabled === true &&
    ((variant === 'in-content' && siteSettings.adInContentEnabled !== false) ||
      (variant === 'lower-article' && siteSettings.adLowerArticleEnabled !== false) ||
      (variant === 'desktop-rail' && siteSettings.adDesktopRailEnabled === true));

  const adgetAvailable =
    siteSettings.adgetPromoEnabled === true &&
    isValidConfiguredAdUrl(siteSettings.adgetPromoUrl);

  // Only render on pages where either the global slot or the verified AdGet partner CTA is active
  if (!slotGloballyOn && !(variant === 'lower-article' && adgetAvailable)) {
    return null;
  }

  // Prefer genuine AdGet or configured partner promo when valid URL exists;
  // otherwise render an unobtrusive, fixed-aspect container reserved for future display network mount
  if (adgetAvailable) {
    const label = siteSettings.adNetworkLabel?.trim() || 'Partner Notice · AdGet';
    const headline =
      siteSettings.adgetPromoHeadline?.trim() ||
      'Creative Sponsorships & Studio Partner Dispatch';
    const description =
      siteSettings.adgetPromoDescription?.trim() ||
      'Curated seasonal studio offers and recommendations for independent designers and small businesses.';

    return (
      <aside
        aria-label="Sponsored partner placement"
        data-ad-slot={variant}
        className="border border-[#E3DDD3] bg-[#F2EEE6]/70 p-5 sm:p-6 my-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#625D56]">
              {label}
            </p>
            <h3 className="font-serif text-lg font-medium text-[#1A1917]">{headline}</h3>
            <p className="text-xs text-[#625D56] leading-relaxed">{description}</p>
          </div>
          <a
            href={siteSettings.adgetPromoUrl}
            target="_blank"
            rel="sponsored noopener noreferrer"
            onClick={() => trackAdSlotClick(variant, label, siteSettings)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#1A1917] bg-[#FFFFFF] text-[#1A1917] hover:bg-[#1B3B6F] hover:text-[#FBF9F5] hover:border-[#1B3B6F] transition-colors shrink-0 self-start sm:self-center"
          >
            Learn More
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </aside>
    );
  }

  // Reserve clean, labeled container ONLY when global slot + adNetworkLabel are explicitly enabled
  const networkLabel = siteSettings.adNetworkLabel?.trim();
  if (!networkLabel) return null;

  return (
    <aside
      aria-label="Advertisement slot"
      data-ad-slot={variant}
      className={`border border-[#E3DDD3] bg-[#F7F5F0] p-4 flex flex-col items-center justify-center text-center my-8 ${
        variant === 'desktop-rail' ? 'min-h-[250px]' : 'min-h-[120px]'
      }`}
    >
      <span className="text-[10px] font-mono uppercase tracking-widest text-[#625D56] mb-1">
        Advertisement · {networkLabel}
      </span>
      <span className="text-xs text-[#625D56]">
        Reserved display placement ({variant.replace('-', ' ')})
      </span>
    </aside>
  );
}
