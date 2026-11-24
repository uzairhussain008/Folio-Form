import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { PublicSitePayload, ResourceCategorySlug } from '../lib/contentTypes.ts';
import { EditorialPlate } from '../components/EditorialPlate.tsx';
import { PaginationBar } from '../components/PaginationBar.tsx';

interface ResourcesListPageProps {
  payload: PublicSitePayload;
  currentPage?: number;
  onNavigate: (path: string) => void;
}

const RESOURCES_PER_PAGE = 9;

const RESOURCE_DEPARTMENTS: Array<{ slug: 'all' | ResourceCategorySlug; label: string }> = [
  { slug: 'all', label: 'All Departments' },
  { slug: 'free-resources', label: 'Free Resources' },
  { slug: 'premium-resources', label: 'Premium Resources' },
  { slug: 'design-tools', label: 'Design Tools' },
  { slug: 'creator-tools', label: 'Creator Tools' },
];

export function ResourcesListPage({
  payload,
  currentPage = 1,
  onNavigate,
}: ResourcesListPageProps) {
  const [tierFilter, setTierFilter] = useState<'all' | 'free' | 'premium'>('all');
  const [deptFilter, setDeptFilter] = useState<'all' | ResourceCategorySlug>('all');
  const [queryText, setQueryText] = useState('');

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  const publishedResources = useMemo(
    () => payload.resources.filter((r) => r.status === 'published'),
    [payload.resources],
  );

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return publishedResources.filter((r) => {
      const tierOk = tierFilter === 'all' || r.pricingTier === tierFilter;
      const deptOk = deptFilter === 'all' || r.categorySlug === deptFilter;
      const searchOk =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        (r.resourceType || '').toLowerCase().includes(q) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(q));
      return tierOk && deptOk && searchOk;
    });
  }, [publishedResources, tierFilter, deptFilter, queryText]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / RESOURCES_PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * RESOURCES_PER_PAGE,
    safePage * RESOURCES_PER_PAGE,
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
      <nav aria-label="Breadcrumb" className="text-xs text-[#625D56]">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-[#1A1917]">
              Home
            </a>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-[#1A1917] font-medium">Resource Library</li>
        </ol>
      </nav>

      <header className="max-w-3xl border-b border-[#E3DDD3] pb-8 space-y-3">
        <p className="text-xs font-medium uppercase tracking-widest text-[#1B3B6F]">
          Curated Index · Free &amp; Commercial Releases
        </p>
        <h1 className="font-serif text-3xl sm:text-5xl font-medium text-[#1A1917] leading-tight">
          Creative Resource Library
        </h1>
        <p className="text-base text-[#625D56] leading-relaxed">
          Hand-vetted typefaces, print mockups, open SVG libraries, and studio tools checked for transparent licensing and practical craft value.
        </p>
      </header>

      {/* Filter Toolbar (Flat architectural hairlines, zero floating pills) */}
      <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center border border-[#E3DDD3]">
            {(['all', 'free', 'premium'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setTierFilter(tier);
                  if (currentPage !== 1) onNavigate('/resources');
                }}
                className={`px-3.5 py-2 capitalize font-medium transition-colors ${
                  tierFilter === tier
                    ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                    : 'bg-[#FFFFFF] text-[#1A1917] hover:bg-[#F2EEE6]'
                }`}
              >
                {tier === 'all' ? 'All Tiers' : tier}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter resources by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value as 'all' | ResourceCategorySlug);
              if (currentPage !== 1) onNavigate('/resources');
            }}
            className="px-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
          >
            {RESOURCE_DEPARTMENTS.map((dept) => (
              <option key={dept.slug} value={dept.slug}>
                {dept.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="w-4 h-4 text-[#625D56] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search creative resources"
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              if (currentPage !== 1) onNavigate('/resources');
            }}
            placeholder="Filter by title, license, or type…"
            className="w-full pl-9 pr-3 py-2 text-xs border border-[#E3DDD3] bg-[#FBF9F5] text-[#1A1917]"
          />
        </div>
      </div>

      {paginated.length === 0 ? (
        <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-10 text-center space-y-3">
          <h2 className="font-serif text-2xl font-medium text-[#1A1917]">
            {publishedResources.length === 0
              ? 'Resource Entries Coming Soon'
              : 'No Resources Match Current Filters'}
          </h2>
          <p className="text-sm text-[#625D56] max-w-lg mx-auto leading-relaxed">
            {publishedResources.length === 0
              ? 'Our editorial desk publishes vetted fonts, mockups, and creative tools here as each entry completes license verification.'
              : 'Try clearing the search query or switching to All Departments.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {paginated.map((res) => (
              <article
                key={res.id}
                className="border border-[#E3DDD3] bg-[#FFFFFF] flex flex-col justify-between"
              >
                <div>
                  <a
                    href={`/resources/${res.slug}`}
                    onClick={(e) => handleLink(e, `/resources/${res.slug}`)}
                    className="block group"
                  >
                    <EditorialPlate
                      src={res.coverImageUrl}
                      alt={res.coverImageAlt || res.title}
                      aspectClass="aspect-[4/3]"
                      aspectRatio="4:3"
                      creditName={res.coverImageCreditName}
                      creditUrl={res.coverImageCreditUrl}
                      unsplashUrl={res.coverImageUnsplashUrl}
                    />
                  </a>
                  <div className="p-6 space-y-2.5">
                    <p className="text-[11px] font-medium uppercase tracking-widest text-[#1B3B6F]">
                      {res.pricingTier === 'free' ? 'Free Resource' : 'Premium'} ·{' '}
                      {res.resourceType || res.categorySlug.replace(/-/g, ' ')}
                    </p>
                    <h2 className="font-serif text-xl font-medium text-[#1A1917] leading-snug">
                      <a
                        href={`/resources/${res.slug}`}
                        onClick={(e) => handleLink(e, `/resources/${res.slug}`)}
                        className="hover:text-[#1B3B6F] transition-colors"
                      >
                        {res.title}
                      </a>
                    </h2>
                    <p className="text-xs text-[#625D56] leading-relaxed">{res.summary}</p>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-[#E3DDD3] flex items-center justify-between text-xs">
                  <span className="text-[#625D56] truncate pr-3">{res.licenseSummary}</span>
                  <a
                    href={`/resources/${res.slug}`}
                    onClick={(e) => handleLink(e, `/resources/${res.slug}`)}
                    className="inline-flex items-center gap-1 font-semibold text-[#1B3B6F] hover:underline shrink-0"
                  >
                    View
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </article>
            ))}
          </div>
          <PaginationBar
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={RESOURCES_PER_PAGE}
            basePath="/resources"
            onNavigate={onNavigate}
          />
        </>
      )}
    </div>
  );
}
