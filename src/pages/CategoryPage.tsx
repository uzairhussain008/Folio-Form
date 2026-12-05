import type { PublicSitePayload } from '../lib/contentTypes.ts';
import {
  SECTION_4_TAXONOMY,
  findTaxonomyCategory,
  findTaxonomySubcategory,
} from '../lib/categoriesTaxonomy.ts';
import { buildPublicNavSummary } from '../lib/editorial.ts';
import { toTrailingSlashUrlPath } from '../lib/router.ts';
import { ArticleEntryCard } from '../components/ArticleEntryCard.tsx';
import { EmptyEditorialState } from '../components/EmptyDatabaseNotice.tsx';
import { PaginationBar } from '../components/PaginationBar.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

interface CategoryPageProps {
  categorySlug: string;
  subcategorySlug?: string;
  currentPage?: number;
  paginationMode?: 'query' | 'path';
  payload: PublicSitePayload;
  onNavigate: (path: string) => void;
}

const CATEGORY_ARTICLES_PER_PAGE = 9;

export function CategoryPage({
  categorySlug,
  subcategorySlug,
  currentPage = 1,
  paginationMode = 'query',
  payload,
  onNavigate,
}: CategoryPageProps) {
  const taxMain = findTaxonomyCategory(categorySlug);
  const taxSub = subcategorySlug
    ? findTaxonomySubcategory(categorySlug, subcategorySlug)
    : undefined;

  const dbMain = payload.categories.find(
    (c) => c.slug === categorySlug && c.parentId === null,
  );
  const dbSub = subcategorySlug
    ? payload.categories.find(
        (c) => c.slug === subcategorySlug && c.parentSlug === categorySlug,
      )
    : undefined;

  if (!taxMain && !dbMain) {
    return (
      <NotFoundPage
        missingPath={toTrailingSlashUrlPath(`/${categorySlug}`)}
        payload={payload}
        onNavigate={onNavigate}
      />
    );
  }

  if (subcategorySlug && !taxSub && !dbSub) {
    return (
      <NotFoundPage
        missingPath={toTrailingSlashUrlPath(`/${categorySlug}/${subcategorySlug}`)}
        payload={payload}
        onNavigate={onNavigate}
      />
    );
  }

  const navSummary = buildPublicNavSummary(payload);
  const populatedCatSet = new Set(navSummary.populatedCategorySlugs);
  const populatedSubSet = new Set(navSummary.populatedSubcategoryKeys);

  const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const populatedDepartments = SECTION_4_TAXONOMY.filter((cat) =>
    populatedCatSet.has(cat.slug),
  );
  const populatedDeptIndex = populatedDepartments.findIndex((cat) => cat.slug === categorySlug);
  const subtitle = (taxMain?.leadNote || '').replace(/^Department\s+[IVX]+\s*·\s*/i, '');
  const mainTitle = dbMain?.name || taxMain?.name || categorySlug;
  const mainDescription = dbMain?.description || taxMain?.description || '';
  const leadNote =
    populatedDeptIndex >= 0
      ? `Department ${ROMAN_NUMERALS[populatedDeptIndex] || populatedDeptIndex + 1}${subtitle ? ` · ${subtitle}` : ''}`
      : subtitle
        ? `Editorial Department · ${subtitle}`
        : 'Editorial Department';

  const allSubcategories =
    payload.categories.filter((c) => c.parentSlug === categorySlug).length > 0
      ? payload.categories
          .filter((c) => c.parentSlug === categorySlug)
          .map((c) => ({ id: c.id, name: c.name, slug: c.slug, description: c.description }))
      : taxMain?.subcategories || [];

  const populatedSubcategories = allSubcategories.filter((sub) =>
    populatedSubSet.has(`${categorySlug}/${sub.slug}`),
  );
  const parentHasContent = populatedCatSet.has(categorySlug);

  const activeSubTitle = dbSub?.name || taxSub?.sub.name;
  const activeSubDesc = dbSub?.description || taxSub?.sub.description;

  const matchingArticles = payload.articles.filter((a) => {
    if (a.status !== 'published') return false;
    if (a.categorySlug !== categorySlug) return false;
    if (subcategorySlug && a.subcategorySlug !== subcategorySlug) return false;
    return true;
  });

  const matchingResources = payload.resources.filter((r) => {
    if (r.status !== 'published') return false;
    if (r.categorySlug !== categorySlug) return false;
    if (subcategorySlug && r.subcategorySlug !== subcategorySlug) return false;
    return true;
  });

  const totalPages = Math.max(
    1,
    Math.ceil(matchingArticles.length / CATEGORY_ARTICLES_PER_PAGE),
  );
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedArticles = matchingArticles.slice(
    (safePage - 1) * CATEGORY_ARTICLES_PER_PAGE,
    safePage * CATEGORY_ARTICLES_PER_PAGE,
  );

  const categoryHref = toTrailingSlashUrlPath(`/${categorySlug}`);
  const basePath = subcategorySlug
    ? toTrailingSlashUrlPath(`/${categorySlug}/${subcategorySlug}`)
    : categoryHref;

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      {/* Semantic Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#625D56] mb-6">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="hover:text-[#1A1917]"
            >
              Home
            </a>
          </li>
          <li aria-hidden="true">/</li>
          {subcategorySlug ? (
            <>
              <li>
                <a
                  href={categoryHref}
                  onClick={(e) => handleLink(e, categoryHref)}
                  className="hover:text-[#1A1917]"
                >
                  {mainTitle}
                </a>
              </li>
              <li aria-hidden="true">/</li>
              <li className="text-[#1A1917] font-medium">{activeSubTitle}</li>
            </>
          ) : (
            <li className="text-[#1A1917] font-medium">{mainTitle}</li>
          )}
        </ol>
      </nav>

      {/* Header */}
      <header className="max-w-3xl mb-10">
        <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-3">
          {leadNote}
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1A1917] mb-4">
          {activeSubTitle || mainTitle}
        </h1>
        <p className="text-base sm:text-lg text-[#625D56] leading-relaxed">
          {activeSubDesc || mainDescription}
        </p>
      </header>

      {/* Subcategory Index (Only Populated Subcategories) */}
      {(parentHasContent && populatedSubcategories.length > 0) && (
        <section
          aria-label="Subcategories"
          className="border-y border-[#E3DDD3] py-6 mb-12"
        >
          <p className="text-xs font-medium uppercase tracking-wider text-[#625D56] mb-4">
            Subcategories in {mainTitle}
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <a
              href={categoryHref}
              onClick={(e) => handleLink(e, categoryHref)}
              className={`p-3.5 border text-sm transition-colors ${
                !subcategorySlug
                  ? 'border-[#1B3B6F] bg-[#1B3B6F] text-[#FBF9F5] font-medium'
                  : 'border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917]'
              }`}
            >
              All {mainTitle}
            </a>
            {populatedSubcategories.map((sub) => {
              const active = subcategorySlug === sub.slug;
              const subHref = toTrailingSlashUrlPath(`/${categorySlug}/${sub.slug}`);
              return (
                <a
                  key={sub.id}
                  href={subHref}
                  onClick={(e) => handleLink(e, subHref)}
                  className={`p-3.5 border text-sm transition-colors ${
                    active
                      ? 'border-[#1B3B6F] bg-[#1B3B6F] text-[#FBF9F5] font-medium'
                      : 'border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917]'
                  }`}
                >
                  {sub.name}
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Matching Resources */}
      {matchingResources.length > 0 && (
        <section className="mb-14">
          <h2 className="font-serif text-2xl font-medium text-[#1A1917] mb-6">
            Curated Resources
          </h2>
          <div className="divide-y divide-[#E3DDD3] border-y border-[#E3DDD3] bg-[#FFFFFF]">
            {matchingResources.map((res) => {
              const resHref = toTrailingSlashUrlPath(`/resources/${res.slug}`);
              return (
                <div
                  key={res.id}
                  className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <h3 className="font-serif text-xl font-medium text-[#1A1917]">
                      <a
                        href={resHref}
                        onClick={(e) => handleLink(e, resHref)}
                        className="hover:text-[#1B3B6F]"
                      >
                        {res.title}
                      </a>
                    </h3>
                    <p className="text-sm text-[#625D56] mt-1">{res.summary}</p>
                  </div>
                  <span className="text-xs font-mono text-[#1B3B6F] shrink-0">
                    {res.pricingTier === 'free' ? 'Free License' : 'Commercial'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Matching Articles */}
      <section>
        <h2 className="font-serif text-2xl font-medium text-[#1A1917] mb-6">
          Published Entries
        </h2>
        {paginatedArticles.length > 0 ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
              {paginatedArticles.map((article) => (
                <ArticleEntryCard
                  key={article.id}
                  article={article}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
            <PaginationBar
              currentPage={safePage}
              totalItems={matchingArticles.length}
              pageSize={CATEGORY_ARTICLES_PER_PAGE}
              basePath={basePath}
              paginationMode={paginationMode}
              onNavigate={onNavigate}
            />
          </>
        ) : (
          <EmptyEditorialState
            sectionLabel={activeSubTitle || mainTitle}
            heading={`No published entries in ${activeSubTitle || mainTitle} yet`}
            description="Published articles and resources for this category will appear here automatically."
            databaseStatus={payload.databaseStatus}
            actionLabel="Browse Latest Articles"
            actionHref="/blog/"
            onNavigate={onNavigate}
          />
        )}
      </section>
    </div>
  );
}
