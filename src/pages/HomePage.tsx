import { ArrowUpRight } from 'lucide-react';
import type { SiteConfig } from '../config/site.ts';
import type { PublicSitePayload } from '../lib/contentTypes.ts';
import { SECTION_4_TAXONOMY } from '../lib/categoriesTaxonomy.ts';
import { buildPublicNavSummary } from '../lib/editorial.ts';
import { EditorialPlate } from '../components/EditorialPlate.tsx';
import { ArticleEntryCard } from '../components/ArticleEntryCard.tsx';

interface HomePageProps {
  site: SiteConfig;
  payload: PublicSitePayload;
  onNavigate: (path: string) => void;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const TUTORIAL_GUIDES_LIST = [
  {
    title: 'Graphic design tutorials',
    desc: 'Practical guides to pairing fonts, visual contrast, and readable typographic hierarchy.',
    subKey: 'tutorials-guides/graphic-design-tutorials',
    href: '/tutorials-guides/graphic-design-tutorials/',
  },
  {
    title: 'Branding guides',
    desc: 'Editorial directory for branding guides.',
    subKey: 'tutorials-guides/branding-guides',
    href: '/tutorials-guides/branding-guides/',
  },
  {
    title: 'Freelancing and creative workflow guides',
    desc: 'Editorial directory for freelancing and workflow guides.',
    subKey: 'tutorials-guides/freelancing-workflow-guides',
    href: '/tutorials-guides/freelancing-workflow-guides/',
  },
  {
    title: 'Creative business guides',
    desc: 'Practical guides for presenting work, writing case studies, and building a designer portfolio.',
    subKey: 'tutorials-guides/creative-business-guides',
    href: '/tutorials-guides/creative-business-guides/',
  },
];

export function HomePage({ site, payload, onNavigate }: HomePageProps) {
  const publishedArticles = payload.articles.filter((a) => a.status === 'published');
  const publishedResources = payload.resources.filter((r) => r.status === 'published');
  const navSummary = buildPublicNavSummary(payload);
  const populatedCatSet = new Set(navSummary.populatedCategorySlugs);
  const populatedSubSet = new Set(navSummary.populatedSubcategoryKeys);

  const populatedDepartments = SECTION_4_TAXONOMY.filter((cat) =>
    populatedCatSet.has(cat.slug),
  );
  const visibleTutorialGuides = TUTORIAL_GUIDES_LIST.filter((item) =>
    populatedSubSet.has(item.subKey),
  );

  const featuredArticle =
    publishedArticles.find((a) => a.isFeatured) || publishedArticles[0] || null;
  const latestArticles =
    publishedArticles.length < 4
      ? publishedArticles.slice(0, 6)
      : publishedArticles.filter((a) => a.id !== featuredArticle?.id).slice(0, 6);
  const shownInTopIds = new Set<string>([
    ...(featuredArticle ? [featuredArticle.id] : []),
    ...latestArticles.map((a) => a.id),
  ]);
  const inspirationArticles = publishedArticles
    .filter((a) => !shownInTopIds.has(a.id) && a.categorySlug === 'inspiration')
    .slice(0, 3);
  const showInspirationHighlights = inspirationArticles.length >= 2;
  const inspirationOrdinalIdx = populatedDepartments.findIndex((c) => c.slug === 'inspiration');
  const inspirationLabel =
    inspirationOrdinalIdx >= 0 && ROMAN_NUMERALS[inspirationOrdinalIdx]
      ? `Department ${ROMAN_NUMERALS[inspirationOrdinalIdx]}`
      : 'Editorial Department';
  const freeResources = publishedResources
    .filter((r) => r.pricingTier === 'free')
    .slice(0, 4);
  const premiumResources = publishedResources
    .filter((r) => r.pricingTier === 'premium')
    .slice(0, 3);
  const toolArticles = publishedArticles
    .filter(
      (a) =>
        !shownInTopIds.has(a.id) &&
        (a.categorySlug === 'design-tools' || a.categorySlug === 'creator-tools'),
    )
    .slice(0, 3);
  const showToolRecommendations = toolArticles.length >= 2;
  const editorPicks = publishedArticles.filter((a) => a.isEditorPick).slice(0, 4);

  const showFreeResourcesHeroLink = populatedCatSet.has('free-resources');
  const showDesignToolsLink = populatedCatSet.has('design-tools');
  const showCreatorToolsLink = populatedCatSet.has('creator-tools');

  const categoryGridCols =
    populatedDepartments.length <= 1
      ? 'grid-cols-1'
      : populatedDepartments.length === 2 || populatedDepartments.length === 4
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div>
      {/* 1. Publication Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 sm:pt-14 sm:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-5">
                Vol. I · Independent Creative Design Publication
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.35rem] font-medium tracking-tight text-[#1A1917] leading-[1.08] mb-6">
                {payload.siteSettings?.heroHeadline ||
                  'Visual craft, honest tools, and enduring studio practice.'}
              </h1>
              <p className="text-base sm:text-lg text-[#625D56] leading-relaxed max-w-xl mb-8">
                {payload.siteSettings?.heroSubheadline ||
                  `${site.brandName} is an editorial archive for graphic designers, brand builders, freelancers, and digital artists seeking thoughtful inspiration, curated resources, and practical craft guides.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-4 border-t border-[#E3DDD3]">
              <a
                href="/blog/"
                onClick={(e) => handleLink(e, '/blog/')}
                className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                Read Latest Journal
              </a>
              {showFreeResourcesHeroLink && (
                <a
                  href="/free-resources/"
                  onClick={(e) => handleLink(e, '/free-resources/')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1A1917] hover:text-[#1B3B6F] underline underline-offset-4 decoration-[#E3DDD3] whitespace-nowrap shrink-0"
                >
                  Explore Free Resources
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <EditorialPlate
              src={site.plates.heroStudio.url}
              alt={site.plates.heroStudio.alt}
              caption={site.plates.heroStudio.caption}
              aspectClass="aspect-[16/10] lg:aspect-auto lg:h-full"
              priority
            />
          </div>
        </div>
      </section>

      {/* 2. Featured Editorial Article */}
      {featuredArticle && (
        <section className="border-t border-[#E3DDD3] py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-baseline justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                  Lead Story
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1A1917] mt-1">
                  Featured Editorial
                </h2>
              </div>
              <a
                href="/blog/"
                onClick={(e) => handleLink(e, '/blog/')}
                className="text-xs font-semibold text-[#1B3B6F] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                All Dispatches →
              </a>
            </div>

            <ArticleEntryCard
              article={featuredArticle}
              variant="lead"
              onNavigate={onNavigate}
            />
          </div>
        </section>
      )}

      {/* 3. Latest Articles */}
      {latestArticles.length > 0 && (
        <section className="border-t border-[#E3DDD3] py-16 bg-[#F2EEE6]/35">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-baseline justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                  Recent Publications
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1A1917] mt-1">
                  Latest Articles
                </h2>
              </div>
              <a
                href="/blog/"
                onClick={(e) => handleLink(e, '/blog/')}
                className="text-xs font-semibold text-[#1B3B6F] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                View Archive →
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
              {latestArticles.map((article) => (
                <ArticleEntryCard
                  key={article.id}
                  article={article}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. Browse by Category (Populated Departments Only) */}
      {populatedDepartments.length > 0 && (
        <section className="border-t border-[#E3DDD3] py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                Index of Departments
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1A1917] mt-1 mb-3">
                Browse by Category
              </h2>
              <p className="text-sm text-[#625D56] leading-relaxed">
                Editorial departments covering visual inspiration, free font guides, design software, and practical craft tutorials.
              </p>
            </div>

            <div
              className={`grid ${categoryGridCols} gap-px bg-[#E3DDD3] border border-[#E3DDD3]`}
            >
              {populatedDepartments.map((cat, deptIdx) => {
                const populatedSubs = cat.subcategories.filter((sub) =>
                  populatedSubSet.has(`${cat.slug}/${sub.slug}`),
                );
                const subtitle = cat.leadNote.replace(/^Department\s+[IVX]+\s*·\s*/i, '');
                const roman = ROMAN_NUMERALS[deptIdx] || String(deptIdx + 1);
                return (
                  <div key={cat.id} className="bg-[#FBF9F5] p-7 flex flex-col justify-between">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-widest text-[#625D56] mb-2">
                        Department {roman} · {subtitle}
                      </p>
                      <h3 className="font-serif text-2xl font-medium text-[#1A1917] mb-2">
                        <a
                          href={`/${cat.slug}/`}
                          onClick={(e) => handleLink(e, `/${cat.slug}/`)}
                          className="hover:text-[#1B3B6F] transition-colors"
                        >
                          {cat.name}
                        </a>
                      </h3>
                      <p className="text-sm text-[#625D56] leading-relaxed mb-5">
                        {cat.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#E3DDD3]">
                      {populatedSubs.length > 0 && (
                        <p className="text-xs text-[#625D56] leading-relaxed">
                          {populatedSubs.slice(0, 4).map((sub, idx) => (
                            <span key={sub.id}>
                              {idx > 0 && <span aria-hidden="true"> · </span>}
                              <a
                                href={`/${cat.slug}/${sub.slug}/`}
                                onClick={(e) => handleLink(e, `/${cat.slug}/${sub.slug}/`)}
                                className="hover:text-[#1B3B6F] transition-colors"
                              >
                                {sub.name}
                              </a>
                            </span>
                          ))}
                        </p>
                      )}
                      <div className={populatedSubs.length > 0 ? 'mt-4' : ''}>
                        <a
                          href={`/${cat.slug}/`}
                          onClick={(e) => handleLink(e, `/${cat.slug}/`)}
                          className="text-xs font-semibold text-[#1B3B6F] hover:underline underline-offset-4"
                        >
                          {populatedSubs.length > 0
                            ? `Explore ${populatedSubs.length} ${populatedSubs.length === 1 ? 'Subcategory' : 'Subcategories'} →`
                            : `Explore ${cat.name} →`}
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 5. Design Inspiration Highlights (Asymmetric Split with Studio Plate) */}
      {showInspirationHighlights && (
        <section className="border-t border-[#E3DDD3] py-16 bg-[#FFFFFF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <EditorialPlate
                  src={site.plates.printSpecimens.url}
                  alt={site.plates.printSpecimens.alt}
                  caption={site.plates.printSpecimens.caption}
                  aspectClass="aspect-[4/3]"
                />
              </div>

              <div className="lg:col-span-7">
                <div className="flex items-baseline justify-between gap-4 mb-6 pb-4 border-b border-[#E3DDD3]">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                      {inspirationLabel}
                    </p>
                    <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1A1917] mt-1">
                      Design Inspiration Highlights
                    </h2>
                  </div>
                  <a
                    href="/inspiration/"
                    onClick={(e) => handleLink(e, '/inspiration/')}
                    className="text-xs font-semibold text-[#1B3B6F] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    Open Inspiration →
                  </a>
                </div>

                <div>
                  {inspirationArticles.map((article, idx) => (
                    <ArticleEntryCard
                      key={article.id}
                      article={article}
                      variant="compact"
                      indexNumber={idx + 1}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. Free Resource Highlights & 7. Premium Resource Recommendations */}
      {(freeResources.length > 0 || premiumResources.length > 0) && (
        <section className="border-t border-[#E3DDD3] py-16">
          <div
            className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 gap-12 ${
              freeResources.length > 0 && premiumResources.length > 0 ? 'lg:grid-cols-12' : ''
            }`}
          >
            {/* Free Resource Highlights */}
            {freeResources.length > 0 && (
              <div className={premiumResources.length > 0 ? 'lg:col-span-6' : ''}>
                <div className="flex items-baseline justify-between gap-4 mb-6 pb-4 border-b border-[#E3DDD3]">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                      Open Studio Library
                    </p>
                    <h2 className="font-serif text-2xl font-medium text-[#1A1917] mt-1">
                      Free Resource Highlights
                    </h2>
                  </div>
                  {populatedCatSet.has('free-resources') && (
                    <a
                      href="/free-resources/"
                      onClick={(e) => handleLink(e, '/free-resources/')}
                      className="text-xs font-semibold text-[#1B3B6F] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                    >
                      All Freebies →
                    </a>
                  )}
                </div>

                <div className="divide-y divide-[#E3DDD3] border-b border-[#E3DDD3]">
                  {freeResources.map((res) => (
                    <div key={res.id} className="py-4 flex items-baseline justify-between gap-4">
                      <div>
                        <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                          <a
                            href={`/resources/${res.slug}/`}
                            onClick={(e) => handleLink(e, `/resources/${res.slug}/`)}
                            className="hover:text-[#1B3B6F]"
                          >
                            {res.title}
                          </a>
                        </h3>
                        <p className="text-xs text-[#625D56] mt-1">
                          {res.licenseSummary} · {res.summary}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-[#1B3B6F] shrink-0">Free</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Premium Resource Recommendations */}
            {premiumResources.length > 0 && (
              <div className={freeResources.length > 0 ? 'lg:col-span-6' : ''}>
                <div className="flex items-baseline justify-between gap-4 mb-6 pb-4 border-b border-[#E3DDD3]">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                      Commercial Releases
                    </p>
                    <h2 className="font-serif text-2xl font-medium text-[#1A1917] mt-1">
                      Premium Resource Picks
                    </h2>
                  </div>
                  {populatedCatSet.has('premium-resources') && (
                    <a
                      href="/premium-resources/"
                      onClick={(e) => handleLink(e, '/premium-resources/')}
                      className="text-xs font-semibold text-[#1B3B6F] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                    >
                      All Premium →
                    </a>
                  )}
                </div>

                <div className="divide-y divide-[#E3DDD3] border-b border-[#E3DDD3]">
                  {premiumResources.map((res) => (
                    <div key={res.id} className="py-4 flex items-baseline justify-between gap-4">
                      <div>
                        <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                          <a
                            href={`/resources/${res.slug}/`}
                            onClick={(e) => handleLink(e, `/resources/${res.slug}/`)}
                            className="hover:text-[#1B3B6F]"
                          >
                            {res.title}
                          </a>
                        </h3>
                        <p className="text-xs text-[#625D56] mt-1">
                          {res.licenseSummary} · {res.summary}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-[#625D56] shrink-0">Premium</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 8. Design & Creator Tool Recommendations */}
      {showToolRecommendations && (
        <section className="border-t border-[#E3DDD3] py-16 bg-[#F2EEE6]/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6 pb-4 border-b border-[#E3DDD3]">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                      Software &amp; Hardware
                    </p>
                    <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1A1917] mt-1">
                      Design &amp; Creator Tool Recommendations
                    </h2>
                  </div>
                  {(showDesignToolsLink || showCreatorToolsLink) && (
                    <div className="flex items-center gap-4 text-xs font-semibold">
                      {showDesignToolsLink && (
                        <a
                          href="/design-tools/"
                          onClick={(e) => handleLink(e, '/design-tools/')}
                          className="text-[#1B3B6F] hover:underline underline-offset-4"
                        >
                          Design Tools →
                        </a>
                      )}
                      {showCreatorToolsLink && (
                        <a
                          href="/creator-tools/"
                          onClick={(e) => handleLink(e, '/creator-tools/')}
                          className="text-[#1B3B6F] hover:underline underline-offset-4"
                        >
                          Creator Tools →
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  {toolArticles.map((article, idx) => (
                    <ArticleEntryCard
                      key={article.id}
                      article={article}
                      variant="compact"
                      indexNumber={idx + 1}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <EditorialPlate
                  src={site.plates.creatorDesk.url}
                  alt={site.plates.creatorDesk.alt}
                  caption={site.plates.creatorDesk.caption}
                  aspectClass="aspect-[4/3]"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 9. Editor-Selected Articles & 10. Related Discovery */}
      {(editorPicks.length > 0 || visibleTutorialGuides.length > 0) && (
        <section className="border-t border-[#E3DDD3] py-16">
          <div
            className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 gap-12 ${
              editorPicks.length > 0 && visibleTutorialGuides.length > 0 ? 'lg:grid-cols-12' : ''
            }`}
          >
            {editorPicks.length > 0 && (
              <div className={visibleTutorialGuides.length > 0 ? 'lg:col-span-7' : ''}>
                <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                  Curated Reading List
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1A1917] mt-1 mb-6">
                  Editor-Selected Articles
                </h2>
                <div className="border-t border-[#E3DDD3]">
                  {editorPicks.map((article, idx) => (
                    <ArticleEntryCard
                      key={article.id}
                      article={article}
                      variant="compact"
                      indexNumber={idx + 1}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              </div>
            )}

            {visibleTutorialGuides.length > 0 && (
              <div className={editorPicks.length > 0 ? 'lg:col-span-5' : 'max-w-3xl'}>
                <p className="text-xs font-medium uppercase tracking-widest text-[#625D56]">
                  Related Discovery
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1A1917] mt-1 mb-6">
                  Tutorials &amp; Craft Guides
                </h2>
                <div className="border border-[#E3DDD3] bg-[#FFFFFF] divide-y divide-[#E3DDD3]">
                  {visibleTutorialGuides.map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={(e) => handleLink(e, item.href)}
                      className="block p-5 hover:bg-[#F2EEE6]/50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                          {item.title}
                        </h3>
                        <ArrowUpRight className="w-4 h-4 text-[#1B3B6F] shrink-0" aria-hidden="true" />
                      </div>
                      <p className="text-xs text-[#625D56] mt-1">{item.desc}</p>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 11. Subtle Final Editorial CTA */}
      <section className="border-t border-[#E3DDD3] pt-16 pb-4">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-3">
            Editorial Independence
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#1A1917] mb-4">
            Built for designers who value substance over hype.
          </h2>
          <p className="text-base text-[#625D56] leading-relaxed max-w-2xl mx-auto mb-8">
            Every typeface, software tool and resource we feature is chosen for practical use, with licensing notes where relevant and transparent affiliate disclosure.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href="/about/"
              onClick={(e) => handleLink(e, '/about/')}
              className="px-6 py-3 text-sm font-semibold bg-[#1A1917] text-[#FBF9F5] hover:bg-[#1B3B6F] transition-colors"
            >
              Read Our Editorial Charter
            </a>
            <a
              href="/affiliate-disclosure/"
              onClick={(e) => handleLink(e, '/affiliate-disclosure/')}
              className="px-6 py-3 text-sm font-medium border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917] transition-colors"
            >
              Affiliate Disclosure
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
