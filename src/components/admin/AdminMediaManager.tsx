import { useMemo, useState } from 'react';
import { Check, Search, Trash2, XCircle } from 'lucide-react';
import type {
  ArticleRecord,
  MediaApprovalStatus,
  MediaRecord,
  MediaSlot,
} from '../../lib/contentTypes.ts';
import {
  deleteArticleMediaFromFirestore,
  updateMediaRecordInFirestore,
} from '../../lib/firestoreAdminActions.ts';
import { addUnsplashUtmParams, buildUnsplashImageUrl } from '../../lib/unsplash.ts';

interface AdminMediaManagerProps {
  media: MediaRecord[];
  articles: ArticleRecord[];
  onRefresh: () => Promise<void>;
  onOpenArticle: (articleId: string) => void;
}

export function AdminMediaManager({
  media,
  articles,
  onRefresh,
  onOpenArticle,
}: AdminMediaManagerProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | MediaApprovalStatus>('all');
  const [slotFilter, setSlotFilter] = useState<'all' | MediaSlot>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const articleTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    articles.forEach((a) => map.set(a.id, a.title));
    return map;
  }, [articles]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return media.filter((m) => {
      const statusOk = statusFilter === 'all' || m.approvalStatus === statusFilter;
      const slotOk = slotFilter === 'all' || m.slot === slotFilter;
      const artTitle = (articleTitleMap.get(m.articleId) || '').toLowerCase();
      const qOk =
        !q ||
        m.photographerName.toLowerCase().includes(q) ||
        m.altText.toLowerCase().includes(q) ||
        artTitle.includes(q) ||
        m.unsplashPhotoId.toLowerCase().includes(q);
      return statusOk && slotOk && qOk;
    });
  }, [media, statusFilter, slotFilter, searchTerm, articleTitleMap]);

  const handleStatusUpdate = async (
    item: MediaRecord,
    nextStatus: MediaApprovalStatus,
  ) => {
    setBusyId(item.id);
    setErrMsg('');
    setMsg('');
    try {
      const altText = altDrafts[item.id] ?? item.altText;
      await updateMediaRecordInFirestore({
        media: item,
        altText,
        approvalStatus: nextStatus,
      });
      await onRefresh();
      setMsg(`Updated image by ${item.photographerName} to "${nextStatus}".`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to update media record.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-1">
        <h1 className="font-serif text-2xl font-medium text-[#1A1917]">
          Unsplash Media Curation Library
        </h1>
        <p className="text-sm text-[#625D56]">
          Review curated Unsplash hotlinks across all articles, adjust descriptive alt text, confirm attribution credits, or change approval states. Approving triggers Unsplash’s official download endpoint when not yet recorded.
        </p>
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

      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'approved', 'pending', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium capitalize ${
                statusFilter === st
                  ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                  : 'bg-[#F2EEE6] text-[#1A1917] hover:bg-[#E3DDD3]'
              }`}
            >
              {st}
            </button>
          ))}
          <select
            aria-label="Filter by image slot"
            value={slotFilter}
            onChange={(e) => setSlotFilter(e.target.value as 'all' | MediaSlot)}
            className="px-2.5 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
          >
            <option value="all">All Slots</option>
            <option value="hero">Hero (16:9)</option>
            <option value="supporting">Supporting</option>
            <option value="pinterest">Pinterest (2:3)</option>
          </select>
        </div>

        <div className="relative w-full md:w-64">
          <Search
            className="w-4 h-4 text-[#625D56] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search media records"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Photographer, alt text, or article…"
            className="w-full pl-9 pr-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-8 text-sm text-[#625D56]">
          No curated Unsplash media entries found matching these filters. Open any article and click “Find images” to curate candidates.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => {
            const ownerTitle = articleTitleMap.get(item.articleId) || item.articleId;
            const currentAlt = altDrafts[item.id] ?? item.altText;
            const busy = busyId === item.id;

            return (
              <div
                key={item.id}
                className="border border-[#E3DDD3] bg-[#FFFFFF] flex flex-col justify-between p-4 space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#625D56]">
                    <span className="uppercase font-semibold text-[#1A1917]">
                      {item.slot} · {item.aspectRatio}
                    </span>
                    <span className="uppercase">{item.approvalStatus}</span>
                  </div>

                  <div className="aspect-[4/3] overflow-hidden border border-[#E3DDD3] bg-[#F2EEE6]">
                    <img
                      src={buildUnsplashImageUrl(item.imageUrl, {
                        width: 600,
                        aspectRatio: '4:3',
                        quality: 80,
                      })}
                      alt={currentAlt}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <p className="text-[11px] text-[#625D56]">
                    Photo by{' '}
                    <a
                      href={addUnsplashUtmParams(item.photographerUrl || 'https://unsplash.com')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      {item.photographerName}
                    </a>{' '}
                    on{' '}
                    <a
                      href={addUnsplashUtmParams(item.unsplashPhotoUrl || 'https://unsplash.com')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      Unsplash
                    </a>{' '}
                    ({item.width}×{item.height})
                  </p>

                  <p className="text-[11px] text-[#625D56] truncate">
                    Article:{' '}
                    {articleTitleMap.has(item.articleId) ? (
                      <button
                        type="button"
                        onClick={() => onOpenArticle(item.articleId)}
                        className="text-[#1B3B6F] hover:underline font-medium"
                      >
                        {ownerTitle}
                      </button>
                    ) : (
                      <span className="font-mono">{ownerTitle}</span>
                    )}
                  </p>

                  <input
                    type="text"
                    aria-label={`Edit alt text for ${item.unsplashPhotoId}`}
                    value={currentAlt}
                    onChange={(e) =>
                      setAltDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                  />
                </div>

                <div className="pt-2 border-t border-[#E3DDD3] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusUpdate(item, 'approved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
                    >
                      <Check className="w-3 h-3" aria-hidden="true" />
                      {item.approvalStatus === 'approved' ? 'Save Alt' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusUpdate(item, 'rejected')}
                      className="inline-flex items-center gap-1 px-2 py-1.5 border border-[#E3DDD3] text-[#625D56] hover:text-[#1A1917]"
                    >
                      <XCircle className="w-3 h-3" aria-hidden="true" />
                      Reject
                    </button>
                  </div>

                  {confirmDeleteId === item.id ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteArticleMediaFromFirestore(item.id);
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
                      aria-label={`Delete media ${item.unsplashPhotoId}`}
                      className="text-red-700 hover:underline p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
