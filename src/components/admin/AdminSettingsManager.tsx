import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { RedirectRecord } from '../../lib/contentTypes.ts';
import {
  deleteRedirectFromFirestore,
  fetchAdminRedirects,
  fetchSiteSettingsForAdmin,
  saveRedirectToFirestore,
  saveSiteSettingsToFirestore,
} from '../../lib/firestoreAdminActions.ts';

interface AdminSettingsManagerProps {
  mode: 'settings' | 'seo';
  onSaved?: () => Promise<void>;
}

export function AdminSettingsManager({ mode, onSaved }: AdminSettingsManagerProps) {
  const [brandName, setBrandName] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState('#1B3B6F');
  const [editorialEmail, setEditorialEmail] = useState('');
  const [heroHeadline, setHeroHeadline] = useState('');
  const [heroSubheadline, setHeroSubheadline] = useState('');

  const [adsEnabled, setAdsEnabled] = useState(false);
  const [adInContentEnabled, setAdInContentEnabled] = useState(true);
  const [adLowerArticleEnabled, setAdLowerArticleEnabled] = useState(true);
  const [adDesktopRailEnabled, setAdDesktopRailEnabled] = useState(false);
  const [adNetworkLabel, setAdNetworkLabel] = useState('');
  const [adgetPromoEnabled, setAdgetPromoEnabled] = useState(false);
  const [adgetPromoUrl, setAdgetPromoUrl] = useState('');
  const [adgetPromoHeadline, setAdgetPromoHeadline] = useState('');
  const [adgetPromoDescription, setAdgetPromoDescription] = useState('');

  const [canonicalBaseUrl, setCanonicalBaseUrl] = useState('');
  const [seoTitleSuffix, setSeoTitleSuffix] = useState('');
  const [defaultOgImageUrl, setDefaultOgImageUrl] = useState('');
  const [googleSiteVerification, setGoogleSiteVerification] = useState('');
  const [pinterestDomainVerify, setPinterestDomainVerify] = useState('');
  const [gaMeasurementId, setGaMeasurementId] = useState('');
  const [analyticsConsentRequired, setAnalyticsConsentRequired] = useState(true);
  const [robotsExtraRules, setRobotsExtraRules] = useState('');

  const [redirects, setRedirects] = useState<RedirectRecord[]>([]);
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState<301 | 302>(301);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetchSiteSettingsForAdmin(), fetchAdminRedirects()])
      .then(([settings, redirs]) => {
        if (!active) return;
        setBrandName(settings.brandName);
        setTagline(settings.tagline);
        setDescription(settings.description);
        setAccentColor(settings.accentColor);
        setEditorialEmail(settings.editorialEmail);
        setHeroHeadline(settings.heroHeadline);
        setHeroSubheadline(settings.heroSubheadline);
        setAdsEnabled(Boolean(settings.adsEnabled));
        setAdInContentEnabled(settings.adInContentEnabled !== false);
        setAdLowerArticleEnabled(settings.adLowerArticleEnabled !== false);
        setAdDesktopRailEnabled(Boolean(settings.adDesktopRailEnabled));
        setAdNetworkLabel(settings.adNetworkLabel || '');
        setAdgetPromoEnabled(Boolean(settings.adgetPromoEnabled));
        setAdgetPromoUrl(settings.adgetPromoUrl || '');
        setAdgetPromoHeadline(settings.adgetPromoHeadline || '');
        setAdgetPromoDescription(settings.adgetPromoDescription || '');
        setCanonicalBaseUrl(settings.canonicalBaseUrl || '');
        setSeoTitleSuffix(settings.seoTitleSuffix || '');
        setDefaultOgImageUrl(settings.defaultOgImageUrl || '');
        setGoogleSiteVerification(settings.googleSiteVerification || '');
        setPinterestDomainVerify(settings.pinterestDomainVerify || '');
        setGaMeasurementId(settings.gaMeasurementId || '');
        setAnalyticsConsentRequired(settings.analyticsConsentRequired !== false);
        setRobotsExtraRules(settings.robotsExtraRules || '');
        setRedirects(redirs);
      })
      .catch((err) => {
        if (active) setErrMsg(err instanceof Error ? err.message : 'Unable to load settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    setMsg('');
    try {
      await saveSiteSettingsToFirestore({
        brandName,
        tagline,
        description,
        accentColor,
        editorialEmail,
        heroHeadline,
        heroSubheadline,
        adsEnabled,
        adInContentEnabled,
        adLowerArticleEnabled,
        adDesktopRailEnabled,
        adNetworkLabel,
        adgetPromoEnabled,
        adgetPromoUrl,
        adgetPromoHeadline,
        adgetPromoDescription,
        canonicalBaseUrl,
        seoTitleSuffix,
        defaultOgImageUrl,
        googleSiteVerification,
        pinterestDomainVerify,
        gaMeasurementId,
        analyticsConsentRequired,
        robotsExtraRules,
      });
      if (onSaved) await onSaved();
      setMsg(
        mode === 'seo'
          ? 'Global SEO & analytics settings saved to Firestore.'
          : 'Website settings saved to Firestore.',
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    setMsg('');
    try {
      await saveRedirectToFirestore({ fromPath, toPath, statusCode });
      setFromPath('');
      setToPath('');
      const updated = await fetchAdminRedirects();
      setRedirects(updated);
      setMsg('Redirect rule added.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save redirect.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRedirect = async (id: string) => {
    setSaving(true);
    try {
      await deleteRedirectFromFirestore(id);
      setRedirects((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to delete redirect.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-8 text-sm text-[#625D56]">
        Loading settings from Firestore...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errMsg && (
        <div role="alert" className="border border-red-300 bg-red-50 p-4 text-xs text-red-900">
          {errMsg}
        </div>
      )}
      {msg && (
        <div role="status" className="border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
          {msg}
        </div>
      )}

      {mode === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
            Publication Brand &amp; Homepage Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-brand" className="block text-xs font-medium text-[#1A1917] mb-1">
                Brand Wordmark Name
              </label>
              <input
                id="set-brand"
                type="text"
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div>
              <label htmlFor="set-email" className="block text-xs font-medium text-[#1A1917] mb-1">
                Editorial Contact Email
              </label>
              <input
                id="set-email"
                type="email"
                value={editorialEmail}
                onChange={(e) => setEditorialEmail(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-tagline" className="block text-xs font-medium text-[#1A1917] mb-1">
                Publication Tagline
              </label>
              <input
                id="set-tagline"
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
            <div>
              <label htmlFor="set-accent" className="block text-xs font-medium text-[#1A1917] mb-1">
                Accent Hex Color
              </label>
              <input
                id="set-accent"
                type="text"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-desc" className="block text-xs font-medium text-[#1A1917] mb-1">
              Default Site Meta Description
            </label>
            <textarea
              id="set-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          <div>
            <label htmlFor="set-hero-h" className="block text-xs font-medium text-[#1A1917] mb-1">
              Homepage Hero Headline
            </label>
            <input
              id="set-hero-h"
              type="text"
              value={heroHeadline}
              onChange={(e) => setHeroHeadline(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          <div>
            <label htmlFor="set-hero-sub" className="block text-xs font-medium text-[#1A1917] mb-1">
              Homepage Hero Introduction
            </label>
            <textarea
              id="set-hero-sub"
              rows={2}
              value={heroSubheadline}
              onChange={(e) => setHeroSubheadline(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          <div className="pt-6 border-t border-[#E3DDD3] space-y-4">
            <div>
              <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                Controlled Ad Placements &amp; AdGet Partner Notice
              </h3>
              <p className="text-xs text-[#625D56] mt-0.5">
                Zero popups, zero layout-shifting banners, and zero fake ads. Slots remain invisible unless enabled here with a valid network label or verified AdGet URL.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#1A1917]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adsEnabled}
                  onChange={(e) => setAdsEnabled(e.target.checked)}
                />
                Enable Global Article Ad Placements
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adInContentEnabled}
                  onChange={(e) => setAdInContentEnabled(e.target.checked)}
                />
                Allow In-Content Editorial Slot
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adLowerArticleEnabled}
                  onChange={(e) => setAdLowerArticleEnabled(e.target.checked)}
                />
                Allow Lower-Article Slot
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adDesktopRailEnabled}
                  onChange={(e) => setAdDesktopRailEnabled(e.target.checked)}
                />
                Allow Sticky Desktop Rail Slot
              </label>
            </div>

            <div>
              <label htmlFor="set-ad-net" className="block text-xs font-medium text-[#1A1917] mb-1">
                Display Network Label (Optional)
              </label>
              <input
                id="set-ad-net"
                type="text"
                value={adNetworkLabel}
                onChange={(e) => setAdNetworkLabel(e.target.value)}
                placeholder="Leave blank until an approved ad network is live"
                className="w-full px-3.5 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div className="border border-[#E3DDD3] bg-[#FBF9F5] p-4 space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1A1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={adgetPromoEnabled}
                  onChange={(e) => setAdgetPromoEnabled(e.target.checked)}
                />
                Enable Subtle Lower-Article AdGet Promotional CTA
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="set-adget-url" className="block text-[11px] font-medium text-[#1A1917] mb-1">
                    AdGet Destination URL (must be valid https:// URL)
                  </label>
                  <input
                    id="set-adget-url"
                    type="text"
                    value={adgetPromoUrl}
                    onChange={(e) => setAdgetPromoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 text-xs font-mono border border-[#E3DDD3] bg-[#FFFFFF]"
                  />
                </div>
                <div>
                  <label htmlFor="set-adget-head" className="block text-[11px] font-medium text-[#1A1917] mb-1">
                    AdGet Notice Headline
                  </label>
                  <input
                    id="set-adget-head"
                    type="text"
                    value={adgetPromoHeadline}
                    onChange={(e) => setAdgetPromoHeadline(e.target.value)}
                    placeholder="Explore Creative Sponsorships via AdGet"
                    className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="set-adget-desc" className="block text-[11px] font-medium text-[#1A1917] mb-1">
                  AdGet Notice Copy
                </label>
                <input
                  id="set-adget-desc"
                  type="text"
                  value={adgetPromoDescription}
                  onChange={(e) => setAdgetPromoDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FFFFFF]"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Website Settings'}
          </button>
        </form>
      )}

      {mode === 'seo' && (
        <div className="space-y-6">
          <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-2">
            <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
              SEO &amp; Crawler Endpoints
            </h2>
            <p className="text-sm text-[#625D56]">
              Dynamic <code className="font-mono text-xs">/sitemap.xml</code> and{' '}
              <code className="font-mono text-xs">/robots.txt</code> are generated live from Firestore. Admin routes enforce{' '}
              <code className="font-mono text-xs">X-Robots-Tag: noindex, nofollow</code>.
            </p>
          </div>

          <form
            onSubmit={handleSaveSettings}
            className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-5"
          >
            <div>
              <h3 className="font-serif text-xl font-medium text-[#1A1917]">
                Global SEO, Search Console &amp; Privacy Analytics Settings
              </h3>
              <p className="text-xs text-[#625D56] mt-1">
                Configure canonical domain, title suffix, default Open Graph fallback image, Search Console verification token, and optional GA4 measurement ID.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="seo-canonical-base" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Canonical Production Domain URL (Optional)
                </label>
                <input
                  id="seo-canonical-base"
                  type="url"
                  value={canonicalBaseUrl}
                  onChange={(e) => setCanonicalBaseUrl(e.target.value)}
                  placeholder="https://folioandform.press"
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                />
                <p className="text-[11px] text-[#625D56] mt-1">
                  Used for canonical tags, sitemap URLs, and Schema.org IDs when set; falls back to request host otherwise.
                </p>
              </div>

              <div>
                <label htmlFor="seo-title-suffix" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Global Title Suffix
                </label>
                <input
                  id="seo-title-suffix"
                  type="text"
                  value={seoTitleSuffix}
                  onChange={(e) => setSeoTitleSuffix(e.target.value)}
                  placeholder="Folio & Form"
                  className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="seo-default-og" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Default Open Graph Image URL (Unsplash / HTTPS fallback)
                </label>
                <input
                  id="seo-default-og"
                  type="url"
                  value={defaultOgImageUrl}
                  onChange={(e) => setDefaultOgImageUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>

              <div>
                <label htmlFor="seo-gsc-token" className="block text-xs font-medium text-[#1A1917] mb-1">
                  Google Search Console Verification Token
                </label>
                <input
                  id="seo-gsc-token"
                  type="text"
                  value={googleSiteVerification}
                  onChange={(e) => setGoogleSiteVerification(e.target.value)}
                  placeholder="Verification content value (not full HTML tag)"
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="seo-pinterest-token" className="block text-xs font-medium text-[#1A1917] mb-1">
                Pinterest verification token
              </label>
              <input
                id="seo-pinterest-token"
                type="text"
                value={pinterestDomainVerify}
                onChange={(e) => setPinterestDomainVerify(e.target.value)}
                placeholder="Verification content value (not full HTML tag)"
                className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div className="border border-[#E3DDD3] bg-[#FBF9F5] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div>
                  <label htmlFor="seo-ga-id" className="block text-xs font-medium text-[#1A1917] mb-1">
                    Google Analytics 4 Measurement ID (Optional)
                  </label>
                  <input
                    id="seo-ga-id"
                    type="text"
                    value={gaMeasurementId}
                    onChange={(e) => setGaMeasurementId(e.target.value)}
                    placeholder="G-XXXXXXXXXX (leave blank to stay disabled)"
                    className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FFFFFF]"
                  />
                  <p className="text-[11px] text-[#625D56] mt-1">
                    GA4 stays completely inactive and loads zero external scripts until a valid G-… Measurement ID is entered.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#1A1917] pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={analyticsConsentRequired}
                    onChange={(e) => setAnalyticsConsentRequired(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Require explicit reader privacy consent before initializing GA4 (recommended; banner appears only when a valid GA4 ID is configured)
                  </span>
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="seo-robots-extra" className="block text-xs font-medium text-[#1A1917] mb-1">
                Additional robots.txt Directives (Optional)
              </label>
              <textarea
                id="seo-robots-extra"
                rows={3}
                value={robotsExtraRules}
                onChange={(e) => setRobotsExtraRules(e.target.value)}
                placeholder={'# Optional extra directives appended before Sitemap line'}
                className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Global SEO & Analytics Settings'}
            </button>
          </form>

          <form
            onSubmit={handleAddRedirect}
            className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-4"
          >
            <h3 className="font-serif text-lg font-medium text-[#1A1917]">
              Managed URL Redirects (301 / 302)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="red-from" className="block text-xs font-medium text-[#1A1917] mb-1">
                  From Path
                </label>
                <input
                  id="red-from"
                  type="text"
                  required
                  placeholder="/old-guide"
                  value={fromPath}
                  onChange={(e) => setFromPath(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>
              <div>
                <label htmlFor="red-to" className="block text-xs font-medium text-[#1A1917] mb-1">
                  To Path
                </label>
                <input
                  id="red-to"
                  type="text"
                  required
                  placeholder="/tutorials-guides"
                  value={toPath}
                  onChange={(e) => setToPath(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
                />
              </div>
              <div>
                <label htmlFor="red-code" className="block text-xs font-medium text-[#1A1917] mb-1">
                  HTTP Status
                </label>
                <select
                  id="red-code"
                  value={statusCode}
                  onChange={(e) => setStatusCode(Number(e.target.value) === 302 ? 302 : 301)}
                  className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
                >
                  <option value={301}>301 Permanent</option>
                  <option value={302}>302 Temporary</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52]"
            >
              Add Redirect Rule
            </button>

            {redirects.length > 0 && (
              <div className="divide-y divide-[#E3DDD3] border-t border-[#E3DDD3] pt-2">
                {redirects.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="font-mono">
                      {r.statusCode} · {r.fromPath} → {r.toPath}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteRedirect(r.id)}
                      aria-label={`Delete redirect ${r.fromPath}`}
                      className="text-[#625D56] hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
