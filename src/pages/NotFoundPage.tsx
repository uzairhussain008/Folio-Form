import type { PublicSitePayload } from '../lib/contentTypes.ts';
import { SECTION_4_TAXONOMY } from '../lib/categoriesTaxonomy.ts';
import { buildPublicNavSummary } from '../lib/editorial.ts';

interface NotFoundPageProps {
  missingPath: string;
  payload?: PublicSitePayload;
  onNavigate: (path: string) => void;
  customHeadline?: string;
}

export function NotFoundPage({
  missingPath,
  payload,
  onNavigate,
  customHeadline,
}: NotFoundPageProps) {
  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  const navSummary = payload ? buildPublicNavSummary(payload) : null;
  const populatedCatSet = navSummary ? new Set(navSummary.populatedCategorySlugs) : null;
  const populatedSubSet = navSummary ? new Set(navSummary.populatedSubcategoryKeys) : null;
  const visibleDepartments = populatedCatSet
    ? SECTION_4_TAXONOMY.filter((cat) => populatedCatSet.has(cat.slug))
    : SECTION_4_TAXONOMY;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
      <p className="font-mono text-xs uppercase tracking-widest text-[#1B3B6F] mb-3">
        Error 404 · Page Not Found
      </p>
      <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1A1917] mb-5">
        {customHeadline || 'This page is not in the archive.'}
      </h1>
      <p className="text-base text-[#625D56] leading-relaxed mb-8">
        We could not locate <span className="font-mono text-sm text-[#1A1917]">{missingPath}</span>. It may have been unpublished, moved, or mistyped.
      </p>

      <div className="flex flex-wrap gap-4 pb-12 border-b border-[#E3DDD3]">
        <a
          href="/"
          onClick={(e) => handleLink(e, '/')}
          className="px-6 py-3 text-sm font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors"
        >
          Return to Front Page
        </a>
        <a
          href="/blog/"
          onClick={(e) => handleLink(e, '/blog/')}
          className="px-6 py-3 text-sm font-medium border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917] transition-colors"
        >
          Browse Latest Articles
        </a>
      </div>

      {visibleDepartments.length > 0 && (
        <div className="pt-10">
          <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-4">
            Explore Departments
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {visibleDepartments.map((cat) => {
              const subCount = populatedSubSet
                ? cat.subcategories.filter((sub) =>
                    populatedSubSet.has(`${cat.slug}/${sub.slug}`),
                  ).length
                : cat.subcategories.length;
              return (
                <a
                  key={cat.id}
                  href={`/${cat.slug}/`}
                  onClick={(e) => handleLink(e, `/${cat.slug}/`)}
                  className="p-4 border border-[#E3DDD3] bg-[#FFFFFF] hover:border-[#1B3B6F] transition-colors"
                >
                  <span className="font-serif text-lg font-medium text-[#1A1917] block">
                    {cat.name}
                  </span>
                  <span className="text-xs text-[#625D56]">
                    {subCount} {subCount === 1 ? 'subcategory' : 'subcategories'}
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
