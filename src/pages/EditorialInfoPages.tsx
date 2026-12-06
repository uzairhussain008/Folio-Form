import type { SiteConfig } from '../config/site.ts';
import { EditorialPlate } from '../components/EditorialPlate.tsx';

interface InfoPageProps {
  site: SiteConfig;
  onNavigate: (path: string) => void;
}

function EditorialBreadcrumb({
  currentLabel,
  onNavigate,
}: {
  currentLabel: string;
  onNavigate: (path: string) => void;
}) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-[#625D56] mb-6">
      <ol className="flex flex-wrap items-center gap-2">
        <li>
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              onNavigate('/');
            }}
            className="hover:text-[#1A1917]"
          >
            Home
          </a>
        </li>
        <li aria-hidden="true">/</li>
        <li className="text-[#1A1917] font-medium">{currentLabel}</li>
      </ol>
    </nav>
  );
}

export function AboutPage({ site, onNavigate }: InfoPageProps) {
  const contactEmail = site.editorialEmail?.trim() || '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <EditorialBreadcrumb currentLabel="About" onNavigate={onNavigate} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-7 space-y-8">
          <header className="border-b border-[#E3DDD3] pb-8">
            <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-3">
              About the Publication
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1A1917] leading-tight mb-4">
              An independent editorial desk for visual craft and studio longevity.
            </h1>
            <p className="text-lg text-[#625D56] leading-relaxed">
              {site.brandName} exists for graphic designers, independent freelancers, brand owners, and digital artists who prefer thoughtful curation over noisy aggregators.
            </p>
          </header>

          <div className="space-y-6 text-base text-[#1A1917] leading-[1.8] max-w-2xl editorial-dropcap">
            <p>
              Modern creative work sits at the intersection of timeless typographic craft and rapidly evolving digital tooling. Our editorial mandate is straightforward: publish clear guides and recommendations, document licensing terms accurately, and highlight design work worth close study.
            </p>
            <p>
              Unlike automated coupon portals or recycled listicles, every entry published in {site.brandName} goes through editorial review. Free resources include clear notes on commercial or personal licensing, and commercial tools or foundry releases are documented for practical studio use.
            </p>
            <h2 className="font-serif text-2xl font-medium pt-4">
              Six Editorial Pillars
            </h2>
            <p>
              Our publication is organized across six departments: Inspiration, Free Resources, Premium Resources, Design Tools, Creator Tools, and Tutorials &amp; Guides—giving working creatives both immediate studio utility and long-form perspective.
            </p>
            {contactEmail && (
              <>
                <h2 className="font-serif text-2xl font-medium pt-4">
                  Editorial Contact
                </h2>
                <p>
                  For editorial inquiries, corrections, or studio correspondence, write to{' '}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="text-[#1B3B6F] underline underline-offset-4"
                  >
                    {contactEmail}
                  </a>
                  .
                </p>
              </>
            )}
          </div>

          <div className="pt-6 border-t border-[#E3DDD3] flex flex-wrap gap-4">
            <a
              href="/blog/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/blog/');
              }}
              className="px-5 py-2.5 text-sm font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors"
            >
              Read Latest Articles
            </a>
            <a
              href="/affiliate-disclosure/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/affiliate-disclosure/');
              }}
              className="px-5 py-2.5 text-sm font-medium border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917] transition-colors"
            >
              Read Affiliate Disclosure
            </a>
          </div>
        </div>

        <div className="lg:col-span-5">
          <EditorialPlate
            src={site.plates.aboutAtelier.url}
            alt={site.plates.aboutAtelier.alt}
            caption={site.plates.aboutAtelier.caption}
            aspectClass="aspect-[3/4]"
            priority
          />
        </div>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage({
  site,
  onNavigate,
}: {
  site: SiteConfig;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <EditorialBreadcrumb currentLabel="Privacy Policy" onNavigate={onNavigate} />

      <header className="border-b border-[#E3DDD3] pb-8 mb-8">
        <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-3">
          Legal &amp; Trust
        </p>
        <h1 className="font-serif text-4xl font-medium text-[#1A1917] mb-3">
          Privacy Policy
        </h1>
        <p className="text-sm text-[#625D56]">
          Effective {site.foundedYear} · {site.brandName}
        </p>
      </header>

      <div className="space-y-6 text-base text-[#1A1917] leading-[1.8]">
        <p>
          {site.brandName} is committed to quiet, respectful reader privacy. Public reading across our editorial articles, category directories, and resource listings does not require account registration or intrusive behavioral profiling.
        </p>
        <h2 className="font-serif text-2xl font-medium pt-2">
          1. Information We Do Not Collect from Readers
        </h2>
        <p>
          We do not sell reader data, operate third-party ad-retargeting networks, or require public visitors to create accounts to read published editorial content.
        </p>
        <h2 className="font-serif text-2xl font-medium pt-2">
          2. Optional Consent-Gated Analytics
        </h2>
        <p>
          When enabled by the publication administrator, {site.brandName} uses anonymized Google Analytics 4 measurement solely to understand which design tutorials, tools, and referral sources (such as Pinterest) help readers most. No analytics scripts load unless you grant explicit consent via the reader privacy notice.
        </p>
        <h2 className="font-serif text-2xl font-medium pt-2">
          3. Server Logs &amp; Essential Operations
        </h2>
        <p>
          Standard HTTP request metadata (such as requested URL paths and response status codes) may be processed temporarily by our hosting infrastructure strictly to deliver pages reliably, prevent abuse, and serve accurate sitemaps and redirects.
        </p>
        <h2 className="font-serif text-2xl font-medium pt-2">
          4. Outbound Resource &amp; Partner Links
        </h2>
        <p>
          When you follow an external link to a typeface foundry, software vendor, or creator hardware retailer, that destination’s own privacy policy governs your visit.
        </p>
        {site.editorialEmail && (
          <>
            <h2 className="font-serif text-2xl font-medium pt-2">
              5. Editorial Contact
            </h2>
            <p>
              For privacy questions or correction requests, write to{' '}
              <a
                href={`mailto:${site.editorialEmail}`}
                className="text-[#1B3B6F] underline underline-offset-4"
              >
                {site.editorialEmail}
              </a>
              .
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function AffiliateDisclosurePage({
  site,
  onNavigate,
}: {
  site: SiteConfig;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <EditorialBreadcrumb currentLabel="Affiliate Disclosure" onNavigate={onNavigate} />

      <header className="border-b border-[#E3DDD3] pb-8 mb-8">
        <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-3">
          Editorial Transparency
        </p>
        <h1 className="font-serif text-4xl font-medium text-[#1A1917] mb-3">
          Affiliate Disclosure
        </h1>
        <p className="text-sm text-[#625D56]">
          How {site.brandName} funds independent guides and recommendations while keeping editorial judgment independent.
        </p>
      </header>

      <div className="space-y-6 text-base text-[#1A1917] leading-[1.8]">
        <p>
          Some links to design software, digital asset packs, independent font foundries, and creator studio hardware featured on {site.brandName} may be affiliate links. When a reader purchases a tool or resource through one of those links, {site.brandName} may earn a modest referral commission at zero additional cost to you.
        </p>
        <h2 className="font-serif text-2xl font-medium pt-2">
          Our Editorial Standards
        </h2>
        <ul className="list-disc pl-6 space-y-2 text-[#1A1917]">
          <li>
            <strong>Merit Before Commission:</strong> Software, hardware, and premium packs are chosen based on studio quality, licensing clarity, and designer utility—never because a partner offers a higher payout.
          </li>
          <li>
            <strong>Clear Disclosure:</strong> Pages containing partner recommendations include clear context rather than hidden redirects.
          </li>
          <li>
            <strong>No Paid Positive Coverage:</strong> Vendors cannot purchase favorable coverage or suppress clear trade-offs in our tutorials, guides, and recommendations.
          </li>
        </ul>
        {site.editorialEmail && (
          <p>
            Questions about our editorial standards or partner relationships can be directed to{' '}
            <a
              href={`mailto:${site.editorialEmail}`}
              className="text-[#1B3B6F] underline underline-offset-4"
            >
              {site.editorialEmail}
            </a>
            .
          </p>
        )}
      </div>
    </div>
  );
}
