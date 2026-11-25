import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  CheckCircle2,
  FileText,
  FolderTree,
  Globe,
  Image,
  LayoutDashboard,
  Link2,
  LogOut,
  Package,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import type { SiteConfig } from '../config/site.ts';
import type {
  AffiliateLinkRecord,
  ArticleRecord,
  AutoApproveArticleReport,
  CategoryRecord,
  MediaRecord,
  PublicSitePayload,
  ResourceRecord,
  TagRecord,
} from '../lib/contentTypes.ts';
import { ArticleStatus } from '../lib/contentTypes.ts';
import { validateArticlePublishEligibility } from '../lib/bulkImport.ts';
import { auth, googleProvider } from '../lib/firebaseClient.ts';
import {
  autoApproveImagesViaApi,
  deleteArticleFromFirestore,
  deleteTagFromFirestore,
  fetchAdminCategories,
  fetchAdminTags,
  fetchAllAdminArticles,
  fetchAllAdminMedia,
  fetchAllAdminResources,
  fetchAllAffiliateLinks,
  publishSelectedArticlesViaApi,
  saveTagToFirestore,
  seedInitialLaunchDraftsToFirestore,
  triggerSiteDeployViaApi,
  updateArticleStatusInFirestore,
  verifyCurrentUserAdminAccess,
} from '../lib/firestoreAdminActions.ts';
import { AdminArticleEditor } from '../components/admin/AdminArticleEditor.tsx';
import { AdminBulkImportModal } from '../components/admin/AdminBulkImportModal.tsx';
import { AdminCategoriesManager } from '../components/admin/AdminCategoriesManager.tsx';
import { AdminResourcesManager } from '../components/admin/AdminResourcesManager.tsx';
import { AdminAffiliatesManager } from '../components/admin/AdminAffiliatesManager.tsx';
import { AdminMediaManager } from '../components/admin/AdminMediaManager.tsx';
import { AdminSettingsManager } from '../components/admin/AdminSettingsManager.tsx';
import { AdminContentHealth } from '../components/admin/AdminContentHealth.tsx';

interface AdminDashboardPageProps {
  section:
    | 'overview'
    | 'articles'
    | 'article_new'
    | 'article_edit'
    | 'categories'
    | 'resources'
    | 'affiliates'
    | 'media'
    | 'health'
    | 'seo'
    | 'settings';
  itemId?: string;
  site: SiteConfig;
  payload: PublicSitePayload;
  onNavigate: (path: string) => void;
  onPublicDataRefresh: () => Promise<void>;
}

const ADMIN_NAV_ITEMS = [
  { key: 'overview', label: 'Overview', path: '/admin', icon: LayoutDashboard },
  { key: 'articles', label: 'Articles', path: '/admin/articles', icon: FileText },
  { key: 'categories', label: 'Categories', path: '/admin/categories', icon: FolderTree },
  { key: 'resources', label: 'Resources', path: '/admin/resources', icon: Package },
  { key: 'affiliates', label: 'Affiliate Manager', path: '/admin/affiliates', icon: Link2 },
  { key: 'media', label: 'Media Library', path: '/admin/media', icon: Image },
  { key: 'health', label: 'Content Health', path: '/admin/health', icon: Activity },
  { key: 'seo', label: 'SEO Settings', path: '/admin/seo', icon: Globe },
  { key: 'settings', label: 'Website Settings', path: '/admin/settings', icon: Settings },
];

export function AdminDashboardPage({
  section,
  itemId,
  site,
  onNavigate,
  onPublicDataRefresh,
}: AdminDashboardPageProps) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminState, setAdminState] = useState<'checking' | 'authorized' | 'denied'>('checking');
  const [authError, setAuthError] = useState('');

  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [resources, setResources] = useState<ResourceRecord[]>([]);
  const [affiliates, setAffiliates] = useState<AffiliateLinkRecord[]>([]);
  const [media, setMedia] = useState<MediaRecord[]>([]);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Article filtering & Tag registry states
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteArticleId, setConfirmDeleteArticleId] = useState<string | null>(null);

  const [newTagInput, setNewTagInput] = useState('');
  const [seedingDrafts, setSeedingDrafts] = useState(false);
  const [adminBannerMsg, setAdminBannerMsg] = useState('');
  const [adminErrorMsg, setAdminErrorMsg] = useState('');

  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [selectedArticleIds, setSelectedArticleIds] = useState<string[]>([]);
  const [confirmPublishModalOpen, setConfirmPublishModalOpen] = useState(false);
  const [publishingSelected, setPublishingSelected] = useState(false);
  const [autoApprovingSelected, setAutoApprovingSelected] = useState(false);
  const [autoApproveReports, setAutoApproveReports] = useState<AutoApproveArticleReport[] | null>(
    null,
  );
  const [hasDeployHook, setHasDeployHook] = useState(false);
  const [deployingSite, setDeployingSite] = useState(false);

  const loadAdminWorkspaceData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [arts, cats, resList, affList, medList, tagList] = await Promise.all([
        fetchAllAdminArticles(),
        fetchAdminCategories(),
        fetchAllAdminResources().catch(() => []),
        fetchAllAffiliateLinks().catch(() => []),
        fetchAllAdminMedia().catch(() => []),
        fetchAdminTags().catch(() => []),
      ]);
      setArticles(arts);
      setCategories(cats);
      setResources(resList);
      setAffiliates(affList);
      setMedia(medList);
      setTags(tagList);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      setAuthError('');
      if (!user) {
        setAdminState('denied');
        setHasDeployHook(false);
        setArticles([]);
        setCategories([]);
        setResources([]);
        setAffiliates([]);
        setMedia([]);
        setTags([]);
        return;
      }

      setAdminState('checking');
      try {
        const result = await verifyCurrentUserAdminAccess();
        if (result.isAdmin) {
          setAdminState('authorized');
          setHasDeployHook(Boolean(result.hasDeployHook));
          await loadAdminWorkspaceData();
        } else {
          setAdminState('denied');
          setHasDeployHook(false);
          setAuthError(result.reason || 'Access denied: account is not authorized.');
        }
      } catch (err) {
        setAdminState('denied');
        setAuthError(err instanceof Error ? err.message : 'Authorization check failed.');
      }
    });
    return () => unsub();
  }, [loadAdminWorkspaceData]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleSeedInitialDrafts = async () => {
    setSeedingDrafts(true);
    setAdminBannerMsg('');
    try {
      const { createdCount, existingCount } = await seedInitialLaunchDraftsToFirestore();
      await loadAdminWorkspaceData();
      setAdminBannerMsg(
        createdCount > 0
          ? `Seeded ${createdCount} editorial launch draft(s) (${existingCount} already existed). Drafts stay unpublished until reviewed.`
          : 'All 5 initial launch drafts already exist in Firestore.',
      );
    } catch (err) {
      setAdminBannerMsg(err instanceof Error ? err.message : 'Unable to seed initial drafts.');
    } finally {
      setSeedingDrafts(false);
    }
  };

  const handleAddRegistryTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagInput.trim()) return;
    try {
      await saveTagToFirestore(newTagInput);
      setNewTagInput('');
      await loadAdminWorkspaceData();
    } catch {
      // Handled gracefully
    }
  };

  const activeKey =
    section === 'article_new' || section === 'article_edit' ? 'articles' : section;
  const activeNav = ADMIN_NAV_ITEMS.find((i) => i.key === activeKey) || ADMIN_NAV_ITEMS[0];

  const publishedCount = articles.filter((a) => a.status === ArticleStatus.PUBLISHED).length;
  const draftCount = articles.filter((a) => a.status === ArticleStatus.DRAFT).length;
  const reviewCount = articles.filter((a) => a.status === ArticleStatus.IN_REVIEW).length;

  const mainCategories = useMemo(
    () => categories.filter((c) => c.parentId === null),
    [categories],
  );

  const uniqueArticleTags = useMemo(() => {
    const set = new Set<string>();
    tags.forEach((t) => set.add(t.name));
    articles.forEach((a) => a.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tags, articles]);

  const filteredArticles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return articles.filter((a) => {
      const statusOk = statusFilter === 'all' || a.status === statusFilter;
      const catOk = categoryFilter === 'all' || a.categorySlug === categoryFilter;
      const tagOk =
        tagFilter === 'all' ||
        a.tags.some((t) => t.toLowerCase() === tagFilter.toLowerCase());
      const searchOk =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.categorySlug.toLowerCase().includes(q) ||
        (a.focusKeyword || '').toLowerCase().includes(q);
      return statusOk && catOk && tagOk && searchOk;
    });
  }, [articles, statusFilter, categoryFilter, tagFilter, searchTerm]);

  const editingArticle =
    section === 'article_edit' && itemId
      ? articles.find((a) => a.id === itemId) || null
      : null;

  const selectedArticles = useMemo(
    () => articles.filter((a) => selectedArticleIds.includes(a.id)),
    [articles, selectedArticleIds],
  );

  const selectedPublishChecks = useMemo(
    () =>
      selectedArticles.map((art) => ({
        article: art,
        check: validateArticlePublishEligibility(
          art,
          media.filter((m) => m.articleId === art.id),
          affiliates,
        ),
      })),
    [selectedArticles, media, affiliates],
  );

  const toggleArticleSelection = (id: string) => {
    setSelectedArticleIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handlePublishSelectedConfirmed = async () => {
    if (selectedArticleIds.length === 0) return;
    setPublishingSelected(true);
    setAdminBannerMsg('');
    setAdminErrorMsg('');
    try {
      const result = await publishSelectedArticlesViaApi(selectedArticleIds);
      await loadAdminWorkspaceData();
      await onPublicDataRefresh();
      setConfirmPublishModalOpen(false);
      setSelectedArticleIds([]);

      if (result.published.length > 0 && result.refused.length === 0) {
        setAdminBannerMsg(`Published ${result.published.length} article(s).`);
      } else if (result.published.length > 0 && result.refused.length > 0) {
        setAdminBannerMsg(
          `Published ${result.published.length} article(s). Refused ${result.refused.length}: ${result.refused
            .map((r) => `${r.title} (${r.reasons.join(' ')})`)
            .join(' | ')}`,
        );
      } else if (result.refused.length > 0) {
        setAdminErrorMsg(
          `Refused to publish ${result.refused.length} article(s): ${result.refused
            .map((r) => `${r.title} (${r.reasons.join(' ')})`)
            .join(' | ')}`,
        );
      }
    } catch (err) {
      setAdminErrorMsg(err instanceof Error ? err.message : 'Bulk publish failed.');
    } finally {
      setPublishingSelected(false);
    }
  };

  const handleAutoApproveSelected = async () => {
    if (selectedArticleIds.length === 0) return;
    setAutoApprovingSelected(true);
    setAdminBannerMsg('');
    setAdminErrorMsg('');
    try {
      const { reports } = await autoApproveImagesViaApi(selectedArticleIds);
      setAutoApproveReports(reports);
      await loadAdminWorkspaceData();
      const totalApproved = reports.reduce((sum, r) => sum + r.approved.length, 0);
      const totalSkipped = reports.reduce((sum, r) => sum + r.skipped.length, 0);
      setAdminBannerMsg(
        `Auto-approve images finished for ${reports.length} article(s): ${totalApproved} approved, ${totalSkipped} skipped. Review and publish explicitly when ready.`,
      );
    } catch (err) {
      setAdminErrorMsg(err instanceof Error ? err.message : 'Auto-approve images failed.');
    } finally {
      setAutoApprovingSelected(false);
    }
  };

  const handlePublishSiteDeploy = async () => {
    setDeployingSite(true);
    setAdminBannerMsg('');
    setAdminErrorMsg('');
    try {
      const result = await triggerSiteDeployViaApi();
      setAdminBannerMsg(result.message);
    } catch (err) {
      setAdminErrorMsg(err instanceof Error ? err.message : 'Publish site failed.');
    } finally {
      setDeployingSite(false);
    }
  };

  // Gate: loading / unauthenticated / unauthorized
  if (!authReady || !authUser || adminState !== 'authorized') {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-[#1A1917] flex items-center justify-center p-6">
        <div className="max-w-lg w-full border border-[#E3DDD3] bg-[#FFFFFF] p-8 sm:p-10 space-y-6">
          <div className="flex items-center justify-between border-b border-[#E3DDD3] pb-4">
            <span className="font-serif text-xl font-semibold text-[#1A1917]">
              {site.brandName} Studio
            </span>
            <span className="text-xs font-mono text-[#625D56]">noindex</span>
          </div>

          {!authReady || (authUser && adminState === 'checking') ? (
            <div className="space-y-2 py-4">
              <h1 className="font-serif text-2xl font-medium">Verifying editorial session…</h1>
              <p className="text-sm text-[#625D56]">
                Checking Firebase Authentication and admin authorization.
              </p>
            </div>
          ) : !authUser ? (
            <div className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#625D56] mb-2">
                  Protected Workspace
                </p>
                <h1 className="font-serif text-3xl font-medium text-[#1A1917] mb-2">
                  Editorial Sign-In
                </h1>
                <p className="text-sm text-[#625D56] leading-relaxed">
                  Sign in with an authorized Google account to manage articles, resources, affiliate partners, Unsplash curation, and publication settings.
                </p>
              </div>
              {authError && (
                <div role="alert" className="border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                  {authError}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="px-6 py-3 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors"
                >
                  Sign in with Google
                </button>
                <a
                  href="/"
                  onClick={(e) => handleNav(e, '/')}
                  className="text-xs font-medium text-[#625D56] hover:text-[#1A1917]"
                >
                  ← Return to Public Site
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h1 className="font-serif text-2xl font-medium text-[#1A1917] mb-2">
                    Access Denied
                  </h1>
                  <p className="text-sm text-[#625D56] leading-relaxed">
                    Signed in as <strong className="text-[#1A1917]">{authUser.email}</strong>. This account is not authorized in <code className="font-mono text-xs">adminUsers</code> and has zero write access.
                  </p>
                  {authError && (
                    <p className="text-xs text-red-800 mt-2">{authError}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-4 pt-2 border-t border-[#E3DDD3]">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#1A1917] text-[#FBF9F5] hover:bg-[#1B3B6F]"
                >
                  Sign Out
                </button>
                <a
                  href="/"
                  onClick={(e) => handleNav(e, '/')}
                  className="text-xs font-medium text-[#625D56] hover:text-[#1A1917]"
                >
                  ← Return to Public Site
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1917] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#E3DDD3] bg-[#FFFFFF] flex flex-col justify-between">
        <div>
          <div className="h-16 px-6 flex items-center justify-between border-b border-[#E3DDD3]">
            <span className="font-serif text-lg font-semibold text-[#1A1917]">
              {site.brandName} Studio
            </span>
          </div>
          <nav aria-label="Admin sections" className="p-3 space-y-1">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.key === activeKey;
              return (
                <a
                  key={item.key}
                  href={item.path}
                  onClick={(e) => handleNav(e, item.path)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                      : 'text-[#625D56] hover:bg-[#F2EEE6] hover:text-[#1A1917]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </a>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E3DDD3] text-xs text-[#625D56] space-y-2.5">
          <div>
            <p className="font-medium text-[#1A1917] truncate">
              {authUser.displayName || authUser.email}
            </p>
            <p className="truncate">{authUser.email}</p>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <a
              href="/"
              onClick={(e) => handleNav(e, '/')}
              className="text-[#1B3B6F] font-medium hover:underline"
            >
              ← Public Site
            </a>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-[#625D56] hover:text-[#1A1917]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-6 border-b border-[#E3DDD3] bg-[#FFFFFF] flex items-center justify-between gap-4">
          <div className="text-xs text-[#625D56] flex items-center gap-2">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#1A1917]">{activeNav.label}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {hasDeployHook && (
              <button
                type="button"
                disabled={deployingSite}
                onClick={handlePublishSiteDeploy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#1A1917] bg-[#FFFFFF] text-[#1A1917] hover:bg-[#F2EEE6] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                {deployingSite ? 'Publishing site…' : 'Publish site'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/admin/articles/new')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New Article
            </button>
          </div>
        </header>

        <main className="p-6 sm:p-10 max-w-6xl space-y-8">
          {adminErrorMsg && (
            <div role="alert" className="border border-red-300 bg-red-50 p-4 text-xs text-red-900">
              {adminErrorMsg}
            </div>
          )}
          {adminBannerMsg && (
            <div role="status" className="border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
              {adminBannerMsg}
            </div>
          )}

          {section === 'overview' && (
            <div className="space-y-8">
              <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                  <div>
                    <h1 className="font-serif text-2xl font-medium text-[#1A1917] mb-1">
                      Editorial Overview
                    </h1>
                    <p className="text-sm text-[#625D56]">
                      Live metrics from Cloud Firestore across articles, taxonomy, resources, media, and affiliates.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBulkImportOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#1A1917] bg-[#FFFFFF] text-[#1A1917] hover:bg-[#F2EEE6] transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      Bulk Import JSON
                    </button>
                    <button
                      type="button"
                      disabled={seedingDrafts}
                      onClick={handleSeedInitialDrafts}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#1B3B6F] text-[#1B3B6F] hover:bg-[#1B3B6F] hover:text-[#FBF9F5] transition-colors disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {seedingDrafts ? 'Seeding Drafts…' : 'Seed 5 Launch Drafts'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E3DDD3] border-t border-[#E3DDD3] pt-5">
                  {[
                    { label: 'Published Articles', value: publishedCount },
                    { label: 'Drafts', value: draftCount },
                    { label: 'In Review', value: reviewCount },
                    { label: 'Resources', value: resources.length },
                    { label: 'Affiliates', value: affiliates.length },
                    { label: 'Curated Media', value: media.length },
                  ].map((stat, idx) => (
                    <div key={stat.label} className={`py-2 ${idx > 0 ? 'sm:pl-4' : ''} pr-3`}>
                      <p className="text-xs text-[#625D56] mb-1">{stat.label}</p>
                      <p className="font-mono text-2xl font-medium text-[#1A1917] tabular-nums">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-serif text-xl font-medium text-[#1A1917]">
                    Recently Updated Articles
                  </h2>
                  <a
                    href="/admin/articles"
                    onClick={(e) => handleNav(e, '/admin/articles')}
                    className="text-xs font-semibold text-[#1B3B6F] hover:underline"
                  >
                    Manage All →
                  </a>
                </div>
                {loadingData ? (
                  <p className="text-sm text-[#625D56]">Loading editorial workspace…</p>
                ) : articles.length === 0 ? (
                  <p className="text-sm text-[#625D56]">
                    No articles created yet. Click “Seed 5 Launch Drafts” or “New Article” to begin.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E3DDD3] border-t border-[#E3DDD3]">
                    {articles.slice(0, 6).map((art) => (
                      <div key={art.id} className="py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <a
                            href={`/admin/articles/${art.id}`}
                            onClick={(e) => handleNav(e, `/admin/articles/${art.id}`)}
                            className="font-medium text-sm text-[#1A1917] hover:text-[#1B3B6F] block truncate"
                          >
                            {art.title}
                          </a>
                          <p className="text-xs text-[#625D56] font-mono">
                            {art.status} · /{art.categorySlug}
                          </p>
                        </div>
                        <a
                          href={`/admin/articles/${art.id}`}
                          onClick={(e) => handleNav(e, `/admin/articles/${art.id}`)}
                          className="text-xs font-semibold text-[#1B3B6F] shrink-0"
                        >
                          Edit
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {section === 'articles' && (
            <div className="space-y-6">
              <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['all', 'draft', 'in_review', 'published', 'archived'].map((st) => (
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
                        {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBulkImportOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#1A1917] bg-[#FFFFFF] text-[#1A1917] hover:bg-[#F2EEE6]"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      Bulk Import
                    </button>
                    <button
                      type="button"
                      disabled={seedingDrafts}
                      onClick={handleSeedInitialDrafts}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#1B3B6F] text-[#1B3B6F] hover:bg-[#1B3B6F] hover:text-[#FBF9F5] disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {seedingDrafts ? 'Seeding…' : 'Seed 5 Launch Drafts'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    aria-label="Filter by department"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                  >
                    <option value="all">All Departments</option>
                    {mainCategories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by tag"
                    value={tagFilter}
                    onChange={(e) => setTagFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                  >
                    <option value="all">All Tags</option>
                    {uniqueArticleTags.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[#625D56] absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Search articles"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search title, slug, keyword…"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                    />
                  </div>
                </div>

                {/* Multi-Select Toolbar */}
                {filteredArticles.length > 0 && (
                  <div className="pt-3 border-t border-[#E3DDD3] flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-[#1A1917] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          filteredArticles.length > 0 &&
                          filteredArticles.every((a) => selectedArticleIds.includes(a.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedArticleIds(
                              Array.from(
                                new Set([
                                  ...selectedArticleIds,
                                  ...filteredArticles.map((a) => a.id),
                                ]),
                              ),
                            );
                          } else {
                            const visibleSet = new Set(filteredArticles.map((a) => a.id));
                            setSelectedArticleIds((prev) =>
                              prev.filter((id) => !visibleSet.has(id)),
                            );
                          }
                        }}
                      />
                      <span>Select all visible ({filteredArticles.length})</span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedArticleIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedArticleIds([])}
                          className="px-3 py-1.5 text-xs text-[#625D56] hover:text-[#1A1917]"
                        >
                          Clear ({selectedArticleIds.length})
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={selectedArticleIds.length === 0 || autoApprovingSelected}
                        onClick={handleAutoApproveSelected}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold border border-[#1A1917] bg-[#FFFFFF] text-[#1A1917] hover:bg-[#F2EEE6] disabled:opacity-40"
                      >
                        <Image className="w-3.5 h-3.5" aria-hidden="true" />
                        {autoApprovingSelected
                          ? 'Auto-approving…'
                          : `Auto-approve images (${selectedArticleIds.length})`}
                      </button>
                      <button
                        type="button"
                        disabled={selectedArticleIds.length === 0}
                        onClick={() => setConfirmPublishModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-40"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Publish selected ({selectedArticleIds.length})
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {autoApproveReports && autoApproveReports.length > 0 && (
                <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E3DDD3] pb-3">
                    <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                      Auto-approve Images Summary ({autoApproveReports.length} article(s))
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAutoApproveReports(null)}
                      className="text-xs text-[#625D56] hover:text-[#1A1917]"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="space-y-4">
                    {autoApproveReports.map((rep) => (
                      <div key={rep.articleId} className="border border-[#E3DDD3] bg-[#FBF9F5] p-4 space-y-2 text-xs">
                        <p className="font-semibold text-[#1A1917]">
                          {rep.title} · <span className="font-mono text-[#625D56]">{rep.approved.length} approved / {rep.skipped.length} skipped</span>
                        </p>
                        {rep.approved.length > 0 && (
                          <ul className="space-y-1 text-[11px]">
                            {rep.approved.map((a) => (
                              <li key={a.mediaId}>
                                <span className="font-mono uppercase text-[#1B3B6F]">{a.slot}</span> ·{' '}
                                <strong>{a.unsplashPhotoId}</strong> (Photo by {a.photographerName}) —{' '}
                                <span className="text-[#625D56]">Alt:</span> “{a.altText}”
                              </li>
                            ))}
                          </ul>
                        )}
                        {rep.skipped.length > 0 && (
                          <ul className="list-disc pl-4 text-[11px] text-[#625D56]">
                            {rep.skipped.map((s) => (
                              <li key={s.mediaId}>
                                Skipped [{s.slot}] {s.unsplashPhotoId}: {s.reason}
                              </li>
                            ))}
                          </ul>
                        )}
                        {rep.warnings.length > 0 && (
                          <p className="text-[11px] text-amber-800">{rep.warnings.join(' ')}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border border-[#E3DDD3] bg-[#FFFFFF]">
                {filteredArticles.length === 0 ? (
                  <div className="p-8 text-sm text-[#625D56]">
                    No matching articles found.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E3DDD3]">
                    {filteredArticles.map((art) => (
                      <div
                        key={art.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <input
                            type="checkbox"
                            aria-label={`Select article ${art.title}`}
                            checked={selectedArticleIds.includes(art.id)}
                            onChange={() => toggleArticleSelection(art.id)}
                            className="mt-1 shrink-0"
                          />
                          <div className="min-w-0">
                            <h3 className="font-serif text-lg font-medium text-[#1A1917] truncate">
                              {art.title}
                            </h3>
                            <p className="text-xs text-[#625D56] mt-0.5">
                              <span className="font-mono uppercase">{art.status}</span> ·{' '}
                              {art.categorySlug} · /blog/{art.slug}
                              {art.flaggedBrokenUrls && art.flaggedBrokenUrls.length > 0 ? (
                                <span className="ml-2 text-amber-800 font-medium">
                                  · {art.flaggedBrokenUrls.length} non-200 URL(s)
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
                          <a
                            href={`/admin/articles/${art.id}`}
                            onClick={(e) => handleNav(e, `/admin/articles/${art.id}`)}
                            className="font-semibold text-[#1B3B6F] hover:underline"
                          >
                            Edit
                          </a>
                          {art.status === ArticleStatus.DRAFT && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateArticleStatusInFirestore(art, ArticleStatus.IN_REVIEW);
                                await loadAdminWorkspaceData();
                              }}
                              className="text-[#625D56] hover:text-[#1A1917]"
                            >
                              Submit Review
                            </button>
                          )}
                          {art.status !== ArticleStatus.PUBLISHED ? (
                            <button
                              type="button"
                              onClick={async () => {
                                setAdminBannerMsg('');
                                setAdminErrorMsg('');
                                try {
                                  const res = await publishSelectedArticlesViaApi([art.id]);
                                  await loadAdminWorkspaceData();
                                  await onPublicDataRefresh();
                                  if (res.published.length > 0) {
                                    setAdminBannerMsg(`Published "${art.title}".`);
                                  } else if (res.refused.length > 0) {
                                    setAdminErrorMsg(
                                      `Refused "${art.title}": ${res.refused[0].reasons.join(' ')}`,
                                    );
                                  }
                                } catch (err) {
                                  setAdminErrorMsg(
                                    err instanceof Error ? err.message : 'Unable to publish article.',
                                  );
                                }
                              }}
                              className="font-medium text-[#1A1917] hover:text-[#1B3B6F]"
                            >
                              Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateArticleStatusInFirestore(art, ArticleStatus.DRAFT);
                                await loadAdminWorkspaceData();
                                await onPublicDataRefresh();
                              }}
                              className="font-medium text-[#625D56] hover:text-[#1A1917]"
                            >
                              Unpublish
                            </button>
                          )}
                          {art.status !== ArticleStatus.ARCHIVED && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateArticleStatusInFirestore(art, ArticleStatus.ARCHIVED);
                                await loadAdminWorkspaceData();
                                await onPublicDataRefresh();
                              }}
                              className="text-[#625D56] hover:text-[#1A1917]"
                            >
                              Archive
                            </button>
                          )}
                          {confirmDeleteArticleId === art.id ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteArticleFromFirestore(art.id);
                                  setConfirmDeleteArticleId(null);
                                  await loadAdminWorkspaceData();
                                  await onPublicDataRefresh();
                                }}
                                className="font-semibold text-red-700"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteArticleId(null)}
                                className="text-[#625D56]"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteArticleId(art.id)}
                              className="text-red-700 hover:underline"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Editorial Tag Registry */}
              <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#1B3B6F]" aria-hidden="true" />
                  <h2 className="font-serif text-lg font-medium text-[#1A1917]">
                    Editorial Tag Registry
                  </h2>
                </div>
                <form onSubmit={handleAddRegistryTag} className="flex gap-2 max-w-md">
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    placeholder="Add reusable tag (e.g., typography, branding)…"
                    className="flex-1 px-3 py-1.5 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5]"
                  >
                    Add Tag
                  </button>
                </form>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {tags.map((t) => (
                      <span
                        key={t.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-[#E3DDD3] bg-[#FBF9F5]"
                      >
                        {t.name}
                        <button
                          type="button"
                          aria-label={`Delete tag ${t.name}`}
                          onClick={async () => {
                            await deleteTagFromFirestore(t.id);
                            await loadAdminWorkspaceData();
                          }}
                          className="text-[#625D56] hover:text-red-700"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {(section === 'article_new' || section === 'article_edit') && (
            <AdminArticleEditor
              key={editingArticle ? editingArticle.id : 'new'}
              article={section === 'article_edit' ? editingArticle : null}
              categories={categories}
              allArticles={articles}
              resources={resources}
              affiliates={affiliates}
              availableTags={tags}
              onSaved={async (savedId) => {
                await loadAdminWorkspaceData();
                await onPublicDataRefresh();
                onNavigate(`/admin/articles/${savedId}`);
              }}
              onDeleted={async () => {
                await loadAdminWorkspaceData();
                await onPublicDataRefresh();
                onNavigate('/admin/articles');
              }}
              onCancel={() => onNavigate('/admin/articles')}
            />
          )}

          {section === 'categories' && (
            <AdminCategoriesManager
              categories={categories}
              onRefresh={async () => {
                await loadAdminWorkspaceData();
                await onPublicDataRefresh();
              }}
            />
          )}

          {section === 'resources' && (
            <AdminResourcesManager
              resources={resources}
              categories={categories}
              articles={articles}
              affiliates={affiliates}
              onRefresh={async () => {
                await loadAdminWorkspaceData();
                await onPublicDataRefresh();
              }}
            />
          )}

          {section === 'affiliates' && (
            <AdminAffiliatesManager
              affiliates={affiliates}
              onRefresh={async () => {
                await loadAdminWorkspaceData();
                await onPublicDataRefresh();
              }}
            />
          )}

          {section === 'media' && (
            <AdminMediaManager
              media={media}
              articles={articles}
              onRefresh={loadAdminWorkspaceData}
              onOpenArticle={(articleId) => onNavigate(`/admin/articles/${articleId}`)}
            />
          )}

          {section === 'health' && (
            <AdminContentHealth
              articles={articles}
              resources={resources}
              categories={categories}
              onOpenArticle={(articleId) => onNavigate(`/admin/articles/${articleId}`)}
            />
          )}

          {(section === 'settings' || section === 'seo') && (
            <AdminSettingsManager
              mode={section}
              onSaved={onPublicDataRefresh}
            />
          )}
        </main>
      </div>

      {bulkImportOpen && (
        <AdminBulkImportModal
          onClose={() => setBulkImportOpen(false)}
          onImported={async () => {
            await loadAdminWorkspaceData();
          }}
        />
      )}

      {confirmPublishModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm publish selected articles"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] border border-[#E3DDD3] max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <h3 className="font-serif text-xl font-medium text-[#1A1917]">
              Confirm “Publish selected” ({selectedPublishChecks.length})
            </h3>
            <p className="text-xs text-[#625D56] leading-relaxed">
              Only articles that have an approved 16:9 hero image with alt text, zero flagged broken URLs, and valid approved affiliate links can be published. Articles failing any guardrail will be automatically refused.
            </p>
            <div className="divide-y divide-[#E3DDD3] border border-[#E3DDD3] bg-[#FBF9F5] max-h-60 overflow-y-auto">
              {selectedPublishChecks.map(({ article, check }) => (
                <div key={article.id} className="p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#1A1917] truncate">
                      {article.title}
                    </span>
                    <span
                      className={`font-mono text-[10px] uppercase px-2 py-0.5 border ${
                        check.eligible
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-red-300 bg-red-50 text-red-900'
                      }`}
                    >
                      {check.eligible ? 'Ready' : 'Will Refuse'}
                    </span>
                  </div>
                  {!check.eligible && (
                    <p className="text-[11px] text-red-800">{check.reasons.join(' ')}</p>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmPublishModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-[#E3DDD3] text-[#1A1917]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishingSelected}
                onClick={handlePublishSelectedConfirmed}
                className="px-4 py-2 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
              >
                {publishingSelected ? 'Publishing Eligible…' : 'Confirm Publish Selected'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
