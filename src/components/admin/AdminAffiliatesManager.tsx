import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import type {
  AffiliateApprovalStatus,
  AffiliateLinkRecord,
  AffiliatePlacement,
  AffiliatePlatform,
} from '../../lib/contentTypes.ts';
import {
  isAffiliateReadyForPublic,
  isPlaceholderOrInvalidAffiliateUrl,
} from '../../lib/editorial.ts';
import {
  approveAffiliateByProductViaApi,
  deleteAffiliateLinkFromFirestore,
  saveAffiliateLinkToFirestore,
  seedDefaultAffiliatePlaceholdersToFirestore,
} from '../../lib/firestoreAdminActions.ts';

interface AdminAffiliatesManagerProps {
  affiliates: AffiliateLinkRecord[];
  onRefresh: () => Promise<void>;
}

const PLATFORMS: AffiliatePlatform[] = [
  'Adobe',
  'Elementor',
  'Envato',
  'ClickBank',
  'Hostinger',
];

const PLACEMENTS: Array<{ value: AffiliatePlacement; label: string }> = [
  { value: 'in-article', label: 'In-Article Context Box' },
  { value: 'sidebar', label: 'Article Rail / Sidebar' },
  { value: 'comparison-box', label: 'Comparison Summary Card' },
  { value: 'footer-resource', label: 'Lower Resource Notice' },
];

export function AdminAffiliatesManager({
  affiliates,
  onRefresh,
}: AdminAffiliatesManagerProps) {
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [editing, setEditing] = useState<AffiliateLinkRecord | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [platform, setPlatform] = useState<AffiliatePlatform>('Adobe');
  const [merchantName, setMerchantName] = useState('');
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [standardUrl, setStandardUrl] = useState('');
  const [affiliateUrl, setAffiliateUrl] = useState('');
  const [description, setDescription] = useState('');
  const [ctaText, setCtaText] = useState('Explore Partner');
  const [placement, setPlacement] = useState<AffiliatePlacement>('in-article');
  const [disclosureText, setDisclosureText] = useState(
    'Affiliate disclosure: Folio & Form may earn a referral fee if you subscribe or purchase through our partner link.',
  );
  const [approvalStatus, setApprovalStatus] = useState<AffiliateApprovalStatus>('pending');
  const [lastVerifiedDate, setLastVerifiedDate] = useState('');
  const [notes, setNotes] = useState('');

  // Quick Approve by Merchant & Product state
  const [quickMerchant, setQuickMerchant] = useState('');
  const [quickProduct, setQuickProduct] = useState('');
  const [quickUrl, setQuickUrl] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const pendingAffiliates = useMemo(
    () => affiliates.filter((a) => !isAffiliateReadyForPublic(a)),
    [affiliates],
  );

  const filtered = useMemo(
    () =>
      affiliates.filter(
        (a) => platformFilter === 'all' || a.platform === platformFilter,
      ),
    [affiliates, platformFilter],
  );

  const startCreate = () => {
    setIsCreating(true);
    setEditing(null);
    setPlatform('Adobe');
    setMerchantName('');
    setProductName('');
    setProductCategory('');
    setStandardUrl('');
    setAffiliateUrl('');
    setDescription('');
    setCtaText('Explore Tool');
    setPlacement('in-article');
    setDisclosureText(
      'Affiliate disclosure: Folio & Form may earn a referral fee if you purchase through our partner link.',
    );
    setApprovalStatus('pending');
    setLastVerifiedDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setErrMsg('');
    setMsg('');
  };

  const startEdit = (item: AffiliateLinkRecord) => {
    setIsCreating(false);
    setEditing(item);
    setPlatform(item.platform);
    setMerchantName(item.merchantName);
    setProductName(item.productName);
    setProductCategory(item.productCategory);
    setStandardUrl(item.standardUrl);
    setAffiliateUrl(item.affiliateUrl);
    setDescription(item.description);
    setCtaText(item.ctaText);
    setPlacement(item.placement);
    setDisclosureText(item.disclosureText);
    setApprovalStatus(item.approvalStatus);
    setLastVerifiedDate(item.lastVerifiedDate);
    setNotes(item.notes || '');
    setErrMsg('');
    setMsg('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg('');
    setMsg('');
    try {
      await saveAffiliateLinkToFirestore({
        id: editing?.id,
        platform,
        merchantName,
        productName,
        productCategory,
        standardUrl,
        affiliateUrl,
        description,
        ctaText,
        placement,
        disclosureText,
        approvalStatus,
        lastVerifiedDate,
        notes,
      });
      await onRefresh();
      setIsCreating(false);
      setEditing(null);
      setMsg('Affiliate link updated cleanly in Firestore.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save affiliate link.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickBusy(true);
    setErrMsg('');
    setMsg('');
    try {
      const result = await approveAffiliateByProductViaApi({
        merchantName: quickMerchant,
        productName: quickProduct,
        affiliateUrl: quickUrl,
      });
      await onRefresh();
      setQuickMerchant('');
      setQuickProduct('');
      setQuickUrl('');
      setMsg(
        `Approved "${result.merchantName} — ${result.productName}" with verified HTTPS affiliate URL.`,
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to approve affiliate recommendation.');
    } finally {
      setQuickBusy(false);
    }
  };

  const handleSeedPlaceholders = async () => {
    setSaving(true);
    setErrMsg('');
    setMsg('');
    try {
      const added = await seedDefaultAffiliatePlaceholdersToFirestore();
      await onRefresh();
      setMsg(
        added > 0
          ? `Added ${added} placeholder partner entries (kept strictly hidden publicly until verified URLs are saved and approved).`
          : 'Default partner placeholder slots already exist in Firestore.',
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to seed placeholders.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h1 className="font-serif text-2xl font-medium text-[#1A1917]">
            Affiliate Partner Manager
          </h1>
          <p className="text-sm text-[#625D56] leading-relaxed">
            Centralize partner tracking links for Envato, Elementor, Hostinger, Adobe, and ClickBank. Records with empty URLs, placeholders (<code className="font-mono text-xs">[INSERT …]</code>), or non-approved status stay <strong>strictly hidden from every public page and SSR payload</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleSeedPlaceholders}
            className="px-3.5 py-2 text-xs font-medium border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917] hover:border-[#1A1917]"
          >
            Seed Default Placeholders
          </button>
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Partner Link
          </button>
        </div>
      </div>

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

      {/* Set Affiliate URL & Approve by Merchant + Product Name */}
      <form
        onSubmit={handleQuickApprove}
        className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DDD3] pb-3">
          <div>
            <h2 className="font-serif text-lg font-medium text-[#1A1917]">
              Set Affiliate URL &amp; Approve Recommendation
            </h2>
            <p className="text-xs text-[#625D56]">
              Quickly activate a pending recommendation by merchant and product name once your approved HTTPS tracking URL is ready.
            </p>
          </div>
          {pendingAffiliates.length > 0 && (
            <select
              aria-label="Prefill from pending recommendation"
              value=""
              onChange={(e) => {
                const picked = pendingAffiliates.find((a) => a.id === e.target.value);
                if (picked) {
                  setQuickMerchant(picked.merchantName);
                  setQuickProduct(picked.productName);
                  setQuickUrl(picked.affiliateUrl || '');
                }
              }}
              className="px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
            >
              <option value="">Prefill from {pendingAffiliates.length} pending item(s)…</option>
              {pendingAffiliates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.platform}: {p.merchantName} — {p.productName}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="qa-merchant" className="block text-xs font-medium text-[#1A1917] mb-1">
              Merchant Name *
            </label>
            <input
              id="qa-merchant"
              type="text"
              required
              value={quickMerchant}
              onChange={(e) => setQuickMerchant(e.target.value)}
              placeholder="e.g., Envato or Adobe"
              className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>
          <div>
            <label htmlFor="qa-product" className="block text-xs font-medium text-[#1A1917] mb-1">
              Product Name *
            </label>
            <input
              id="qa-product"
              type="text"
              required
              value={quickProduct}
              onChange={(e) => setQuickProduct(e.target.value)}
              placeholder="e.g., Envato Elements"
              className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>
          <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2 sm:items-end">
            <div className="flex-1">
              <label htmlFor="qa-url" className="block text-xs font-medium text-[#1A1917] mb-1">
                Verified HTTPS Affiliate URL *
              </label>
              <input
                id="qa-url"
                type="url"
                required
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.target.value)}
                placeholder="https://partner.example.com/?ref=..."
                className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
            <button
              type="submit"
              disabled={quickBusy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50 shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {quickBusy ? 'Approving…' : 'Set URL & Approve'}
            </button>
          </div>
        </div>
      </form>

      {(isCreating || editing) && (
        <form
          onSubmit={handleSave}
          className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-[#E3DDD3] pb-4">
            <h2 className="font-serif text-xl font-medium text-[#1A1917]">
              {editing ? `Edit Partner · ${editing.productName}` : 'New Affiliate Partner Record'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setEditing(null);
              }}
              className="text-xs font-medium text-[#625D56] hover:text-[#1A1917]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="aff-platform" className="block text-xs font-medium text-[#1A1917] mb-1">
                Network / Platform *
              </label>
              <select
                id="aff-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as AffiliatePlatform)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="aff-merchant" className="block text-xs font-medium text-[#1A1917] mb-1">
                Merchant / Brand Name *
              </label>
              <input
                id="aff-merchant"
                type="text"
                required
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="e.g., Envato, Elementor, Adobe, Hostinger"
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>

            <div>
              <label htmlFor="aff-product" className="block text-xs font-medium text-[#1A1917] mb-1">
                Product / Program Name *
              </label>
              <input
                id="aff-product"
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g., Creative Cloud Pro / Web Hosting"
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="aff-std-url" className="block text-xs font-medium text-[#1A1917] mb-1">
                Standard Product URL
              </label>
              <input
                id="aff-std-url"
                type="url"
                value={standardUrl}
                onChange={(e) => setStandardUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
            <div>
              <label htmlFor="aff-url" className="block text-xs font-medium text-[#1A1917] mb-1">
                Affiliate Tracking URL (optional while pending; required &amp; HTTPS when approved)
              </label>
              <input
                id="aff-url"
                type="text"
                value={affiliateUrl}
                onChange={(e) => setAffiliateUrl(e.target.value)}
                placeholder="https://... (leave blank while pending)"
                className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="aff-cat" className="block text-xs font-medium text-[#1A1917] mb-1">
                Category
              </label>
              <input
                id="aff-cat"
                type="text"
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value)}
                placeholder="Design Software / Hosting"
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
            <div>
              <label htmlFor="aff-cta" className="block text-xs font-medium text-[#1A1917] mb-1">
                Public Button CTA Text
              </label>
              <input
                id="aff-cta"
                type="text"
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
            <div>
              <label htmlFor="aff-placement" className="block text-xs font-medium text-[#1A1917] mb-1">
                Preferred Placement
              </label>
              <select
                id="aff-placement"
                value={placement}
                onChange={(e) => setPlacement(e.target.value as AffiliatePlacement)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              >
                {PLACEMENTS.map((pl) => (
                  <option key={pl.value} value={pl.value}>
                    {pl.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="aff-desc" className="block text-xs font-medium text-[#1A1917] mb-1">
              Public Editorial Context Description
            </label>
            <textarea
              id="aff-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Honest 1-2 sentence explanation of why designers or small businesses use this tool."
              className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          <div>
            <label htmlFor="aff-disc" className="block text-xs font-medium text-[#1A1917] mb-1">
              Public Disclosure Line
            </label>
            <input
              id="aff-disc"
              type="text"
              value={disclosureText}
              onChange={(e) => setDisclosureText(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="aff-status" className="block text-xs font-medium text-[#1A1917] mb-1">
                Approval Status
              </label>
              <select
                id="aff-status"
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value as AffiliateApprovalStatus)}
                className="w-full px-3 py-2 text-sm border border-[#E3DDD3] bg-[#FBF9F5]"
              >
                <option value="pending">Pending (Hidden Publicly)</option>
                <option value="approved">Approved (Live if URL is Valid)</option>
                <option value="paused">Paused (Hidden Publicly)</option>
                <option value="rejected">Rejected (Hidden Publicly)</option>
              </select>
            </div>
            <div>
              <label htmlFor="aff-verified" className="block text-xs font-medium text-[#1A1917] mb-1">
                Last Verified Date
              </label>
              <input
                id="aff-verified"
                type="date"
                value={lastVerifiedDate}
                onChange={(e) => setLastVerifiedDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#E3DDD3] bg-[#FBF9F5]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="aff-notes" className="block text-xs font-medium text-[#1A1917] mb-1">
              Private Editorial Notes (Never Exposed to Public Readers)
            </label>
            <textarea
              id="aff-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save Partner Record'}
          </button>
        </form>
      )}

      {/* Platform Filter Tabs */}
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 flex flex-wrap items-center gap-1.5">
        {['all', ...PLATFORMS].map((plat) => (
          <button
            key={plat}
            type="button"
            onClick={() => setPlatformFilter(plat)}
            className={`px-3 py-1.5 text-xs font-medium ${
              platformFilter === plat
                ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                : 'bg-[#F2EEE6] text-[#1A1917] hover:bg-[#E3DDD3]'
            }`}
          >
            {plat === 'all' ? 'All Networks' : plat}
          </button>
        ))}
      </div>

      {/* Affiliates List */}
      <div className="border border-[#E3DDD3] bg-[#FFFFFF]">
        {filtered.length === 0 ? (
          <div className="p-8 text-sm text-[#625D56]">
            No affiliate records stored yet. Use “Seed Default Placeholders” or “Add Partner Link”.
          </div>
        ) : (
          <div className="divide-y divide-[#E3DDD3]">
            {filtered.map((item) => {
              const isPublicLive = isAffiliateReadyForPublic(item);
              const hasPlaceholder = isPlaceholderOrInvalidAffiliateUrl(item.affiliateUrl);

              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="uppercase font-semibold text-[#1B3B6F]">
                        {item.platform}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase text-[#625D56]">{item.approvalStatus}</span>
                      <span aria-hidden="true">·</span>
                      {isPublicLive ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Visible Publicly
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#625D56]">
                          <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                          {hasPlaceholder
                            ? 'Hidden Publicly (Placeholder URL)'
                            : `Hidden Publicly (${item.approvalStatus})`}
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                      {item.merchantName} — {item.productName}
                    </h3>
                    <p className="text-xs font-mono text-[#625D56] truncate">
                      {item.affiliateUrl}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="font-semibold text-[#1B3B6F] hover:underline"
                    >
                      Edit Link
                    </button>
                    {confirmDeleteId === item.id ? (
                      <span className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAffiliateLinkFromFirestore(item.id);
                            setConfirmDeleteId(null);
                            await onRefresh();
                          }}
                          className="font-semibold text-red-700"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[#625D56]"
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="text-red-700 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
