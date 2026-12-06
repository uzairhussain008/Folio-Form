import type { SiteConfig } from '../config/site.ts';
import { SECTION_4_TAXONOMY } from '../lib/categoriesTaxonomy.ts';
import type { PublicNavSummary } from '../lib/editorial.ts';

interface SiteFooterProps {
  site: SiteConfig;
  navSummary?: PublicNavSummary;
  onNavigate: (path: string) => void;
}

export function SiteFooter({ site, navSummary, onNavigate }: SiteFooterProps) {
  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const populatedSet = navSummary
    ? new Set(navSummary.populatedCategorySlugs)
    : null;
  const visibleDepartments = populatedSet
    ? SECTION_4_TAXONOMY.filter((cat) => populatedSet.has(cat.slug))
    : SECTION_4_TAXONOMY;
  const showResourceLibraryLink = navSummary ? navSummary.hasPublishedResources : false;

  const contactEmail = site.editorialEmail?.trim() || '';
  const hasEmail = Boolean(contactEmail);
  const socialItems = [
    { label: 'Instagram', url: site.socialLinks.instagram },
    { label: 'Pinterest', url: site.socialLinks.pinterest },
    { label: 'Behance', url: site.socialLinks.behance },
  ].filter((item) => Boolean(item.url && item.url.trim()));

  return (
    <footer className="border-t border-[#E3DDD3] bg-[#F2EEE6]/60 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#E3DDD3]">
          {/* Colophon */}
          <div className={`${hasEmail ? 'md:col-span-5' : 'md:col-span-6'} space-y-4`}>
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="inline-block font-serif text-2xl font-semibold text-[#1A1917]"
            >
              {site.brandName}
            </a>
            <p className="text-sm text-[#625D56] leading-relaxed max-w-md">
              {site.description}
            </p>
            <p className="text-xs text-[#625D56]">{site.location}</p>
            {socialItems.length > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-5 text-xs font-medium text-[#1A1917]">
                {socialItems.map((item) => (
                  <a
                    key={item.label}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#1B3B6F] underline underline-offset-4 decoration-[#E3DDD3]"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Categories */}
          <div className="md:col-span-3">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#625D56] mb-4">
              Departments
            </h2>
            <ul className="space-y-2.5 text-sm">
              {visibleDepartments.map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/${cat.slug}/`}
                    onClick={(e) => handleLink(e, `/${cat.slug}/`)}
                    className="text-[#1A1917] hover:text-[#1B3B6F] transition-colors"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Publication & Policies */}
          <div className={hasEmail ? 'md:col-span-2' : 'md:col-span-3'}>
            <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#625D56] mb-4">
              Publication
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="/blog/"
                  onClick={(e) => handleLink(e, '/blog/')}
                  className="text-[#1A1917] hover:text-[#1B3B6F] transition-colors"
                >
                  Latest Articles
                </a>
              </li>
              {showResourceLibraryLink && (
                <li>
                  <a
                    href="/resources/"
                    onClick={(e) => handleLink(e, '/resources/')}
                    className="text-[#1A1917] hover:text-[#1B3B6F] transition-colors"
                  >
                    Resource Library
                  </a>
                </li>
              )}
              <li>
                <a
                  href="/about/"
                  onClick={(e) => handleLink(e, '/about/')}
                  className="text-[#1A1917] hover:text-[#1B3B6F] transition-colors"
                >
                  About
                </a>
              </li>
              <li>
                <a
                  href="/affiliate-disclosure/"
                  onClick={(e) => handleLink(e, '/affiliate-disclosure/')}
                  className="text-[#1A1917] hover:text-[#1B3B6F] transition-colors"
                >
                  Affiliate Disclosure
                </a>
              </li>
              <li>
                <a
                  href="/privacy-policy/"
                  onClick={(e) => handleLink(e, '/privacy-policy/')}
                  className="text-[#1A1917] hover:text-[#1B3B6F] transition-colors"
                >
                  Privacy Policy
                </a>
              </li>
            </ul>
          </div>

          {/* Correspondence (only rendered when configured in Website Settings) */}
          {hasEmail && (
            <div className="md:col-span-2">
              <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#625D56] mb-4">
                Correspondence
              </h2>
              <p className="text-xs text-[#625D56] leading-relaxed mb-3">
                Independent editorial guides and curated creative resources. No paid placements disguised as journalism.
              </p>
              <a
                href={`mailto:${contactEmail}`}
                className="text-xs font-medium text-[#1B3B6F] hover:underline break-all"
              >
                {contactEmail}
              </a>
            </div>
          )}
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#625D56]">
          <p>
            © {site.foundedYear} {site.brandName}. Independent Creative Design Publication.
          </p>
          <p>Crafted for designers, brand builders, and independent studios.</p>
        </div>
      </div>
    </footer>
  );
}
