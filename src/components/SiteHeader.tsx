import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { SiteConfig } from '../config/site.ts';
import { SECTION_4_TAXONOMY } from '../lib/categoriesTaxonomy.ts';
import type { PublicNavSummary } from '../lib/editorial.ts';
import { normalizePathname } from '../lib/router.ts';

interface SiteHeaderProps {
  site: SiteConfig;
  currentPath: string;
  navSummary?: PublicNavSummary;
  onNavigate: (path: string) => void;
}

const PRIMARY_NAV_LINKS: Array<{ label: string; path: string; categorySlug?: string }> = [
  { label: 'Latest', path: '/blog/' },
  { label: 'Inspiration', path: '/inspiration/', categorySlug: 'inspiration' },
  { label: 'Free Resources', path: '/free-resources/', categorySlug: 'free-resources' },
  { label: 'Design Tools', path: '/design-tools/', categorySlug: 'design-tools' },
  { label: 'Tutorials', path: '/tutorials-guides/', categorySlug: 'tutorials-guides' },
];

export function SiteHeader({ site, currentPath, navSummary, onNavigate }: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const populatedSet = navSummary
    ? new Set(navSummary.populatedCategorySlugs)
    : null;
  const visiblePrimaryLinks = populatedSet
    ? PRIMARY_NAV_LINKS.filter((item) => !item.categorySlug || populatedSet.has(item.categorySlug))
    : PRIMARY_NAV_LINKS;
  const visibleDepartments = populatedSet
    ? SECTION_4_TAXONOMY.filter((cat) => populatedSet.has(cat.slug))
    : SECTION_4_TAXONOMY;
  const showPremiumCta = populatedSet ? populatedSet.has('premium-resources') : false;

  const normalizedCurrent = normalizePathname(currentPath);

  useEffect(() => {
    setMobileOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-[#E3DDD3]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#1A1917] whitespace-nowrap shrink-0 hover:text-[#1B3B6F] transition-colors duration-150"
        >
          {site.brandName}
        </a>

        {/* Zone 2: Concise single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#625D56]"
        >
          {visiblePrimaryLinks.map((item) => {
            const normalizedItem = normalizePathname(item.path);
            const isActive =
              normalizedCurrent === normalizedItem ||
              normalizedCurrent.startsWith(`${normalizedItem}/`);
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => handleLinkClick(e, item.path)}
                aria-current={isActive ? 'page' : undefined}
                className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors duration-150 ${
                  isActive
                    ? 'text-[#1A1917] border-[#1B3B6F]'
                    : 'border-transparent hover:text-[#1A1917] hover:border-[#E3DDD3]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA + mobile menu toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {showPremiumCta ? (
            <a
              href="/premium-resources/"
              onClick={(e) => handleLinkClick(e, '/premium-resources/')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold tracking-wide bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Premium Picks
            </a>
          ) : (
            <a
              href="/blog/"
              onClick={(e) => handleLinkClick(e, '/blog/')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold tracking-wide bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Latest
            </a>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-editorial-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 text-[#1A1917] border border-[#E3DDD3] bg-[#FBF9F5] hover:bg-[#F2EEE6] transition-colors duration-150"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          id="mobile-editorial-menu"
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#E3DDD3] bg-[#FBF9F5] px-4 py-6 max-h-[82vh] overflow-y-auto"
        >
          <div className="space-y-6">
            <div>
              <p className="text-xs font-medium tracking-wider uppercase text-[#625D56] mb-3">
                Departments
              </p>
              <ul className="space-y-1">
                <li>
                  <a
                    href="/"
                    onClick={(e) => handleLinkClick(e, '/')}
                    className="block py-2.5 text-base font-medium text-[#1A1917] border-b border-[#E3DDD3]/60"
                  >
                    Home
                  </a>
                </li>
                <li>
                  <a
                    href="/blog/"
                    onClick={(e) => handleLinkClick(e, '/blog/')}
                    className="block py-2.5 text-base font-medium text-[#1A1917] border-b border-[#E3DDD3]/60"
                  >
                    Latest Articles
                  </a>
                </li>
                {visibleDepartments.map((cat) => (
                  <li key={cat.id}>
                    <a
                      href={`/${cat.slug}/`}
                      onClick={(e) => handleLinkClick(e, `/${cat.slug}/`)}
                      className="block py-2.5 text-base font-medium text-[#1A1917] border-b border-[#E3DDD3]/60"
                    >
                      {cat.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs font-medium tracking-wider uppercase text-[#625D56] mb-3">
                Publication
              </p>
              <ul className="space-y-1">
                <li>
                  <a
                    href="/about/"
                    onClick={(e) => handleLinkClick(e, '/about/')}
                    className="block py-2 text-sm text-[#625D56] hover:text-[#1A1917]"
                  >
                    About
                  </a>
                </li>
                <li>
                  <a
                    href="/affiliate-disclosure/"
                    onClick={(e) => handleLinkClick(e, '/affiliate-disclosure/')}
                    className="block py-2 text-sm text-[#625D56] hover:text-[#1A1917]"
                  >
                    Affiliate Disclosure
                  </a>
                </li>
                <li>
                  <a
                    href="/privacy-policy/"
                    onClick={(e) => handleLinkClick(e, '/privacy-policy/')}
                    className="block py-2 text-sm text-[#625D56] hover:text-[#1A1917]"
                  >
                    Privacy Policy
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
