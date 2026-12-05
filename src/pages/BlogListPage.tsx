import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { PublicSitePayload } from '../lib/contentTypes.ts';
import { SECTION_4_TAXONOMY } from '../lib/categoriesTaxonomy.ts';
import { buildPublicNavSummary } from '../lib/editorial.ts';
import { ArticleEntryCard } from '../components/ArticleEntryCard.tsx';
import { EmptyEditorialState } from '../components/EmptyDatabaseNotice.tsx';
import { PaginationBar } from '../components/PaginationBar.tsx';

interface BlogListPageProps {
  payload: PublicSitePayload;
  currentPage?: number;
  paginationMode?: 'query' | 'path';
  onNavigate: (path: string) => void;
}

const ARTICLES_PER_PAGE = 9;

export function BlogListPage({
  payload,
  currentPage = 1,
  paginationMode = 'query',
  onNavigate,
}: BlogListPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const publishedArticles = useMemo(
    () => payload.articles.filter((a) => a.status === 'published'),
    [payload.articles],
  );

  const navSummary = useMemo(() => buildPublicNavSummary(payload), [payload]);
  const populatedCatSet = useMemo(
    () => new Set(navSummary.populatedCategorySlugs),
    [navSummary.populatedCategorySlugs],
  );
  const populatedDepartments = useMemo(
    () => SECTION_4_TAXONOMY.filter((cat) => populatedCatSet.has(cat.slug)),
    [populatedCatSet],
  );

  const filteredArticles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return publishedArticles.filter((article) => {
      const catMatch =
        selectedCategory === 'all' || article.categorySlug === selectedCategory;
      const textMatch =
        !q ||
        article.title.toLowerCase().includes(q) ||
        article.excerpt.toLowerCase().includes(q) ||
        article.tags.some((t) => t.toLowerCase().includes(q));
      return catMatch && textMatch;
    });
  }, [publishedArticles, selectedCategory, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / ARTICLES_PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedArticles = filteredArticles.slice(
    (safePage - 1) * ARTICLES_PER_PAGE,
    safePage * ARTICLES_PER_PAGE,
  );

  const handleFilterChange = (categorySlug: string) => {
    setSelectedCategory(categorySlug);
    if (currentPage !== 1) onNavigate('/blog/');
  };

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <nav aria-label="Breadcrumb" className="text-xs text-[#625D56] mb-6">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-[#1A1917]">
              Home
            </a>
          </li>
          <li aria-hidden="true">/</li>
          <li className="text-[#1A1917] font-medium">Latest Articles</li>
        </ol>
      </nav>

      <div className="max-w-3xl mb-10">
        <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-3">
          Editorial Archive
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1A1917] mb-4">
          Latest Articles
        </h1>
        <p className="text-base text-[#625D56] leading-relaxed">
          Long-form craft essays, design tool guides and recommendations, brand strategy notes, and curated visual commentary.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="border-y border-[#E3DDD3] py-5 mb-12 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter articles by department"
        >
          <button
            type="button"
            onClick={() => handleFilterChange('all')}
            className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                : 'bg-[#F2EEE6] text-[#1A1917] hover:bg-[#E3DDD3]'
            }`}
          >
            All Departments
          </button>
          {populatedDepartments.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleFilterChange(cat.slug)}
              className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.slug
                  ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                  : 'bg-[#F2EEE6] text-[#1A1917] hover:bg-[#E3DDD3]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <label htmlFor="blog-search-input" className="sr-only">
            Search published articles
          </label>
          <Search
            className="w-4 h-4 text-[#625D56] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="blog-search-input"
            type="search"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              if (currentPage !== 1) onNavigate('/blog/');
            }}
            placeholder="Search articles or topics..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#FFFFFF] border border-[#E3DDD3] text-[#1A1917] placeholder:text-[#625D56]/70"
          />
        </div>
      </div>

      {paginatedArticles.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
            {paginatedArticles.map((article) => (
              <ArticleEntryCard
                key={article.id}
                article={article}
                headingLevel="h2"
                onNavigate={onNavigate}
              />
            ))}
          </div>
          <PaginationBar
            currentPage={safePage}
            totalItems={filteredArticles.length}
            pageSize={ARTICLES_PER_PAGE}
            basePath="/blog/"
            paginationMode={paginationMode}
            onNavigate={onNavigate}
          />
        </>
      ) : (
        <EmptyEditorialState
          sectionLabel="Journal Index"
          headingLevel="h2"
          heading={
            publishedArticles.length === 0
              ? 'No published articles yet'
              : 'No articles match the active filter'
          }
          description={
            publishedArticles.length === 0
              ? 'Published articles will appear here automatically once editorial review is complete.'
              : 'Try clearing your search query or switching to All Departments.'
          }
          databaseStatus={payload.databaseStatus}
          actionLabel="Return to Front Page"
          actionHref="/"
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
}
