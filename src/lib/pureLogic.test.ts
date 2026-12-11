import test from 'node:test';
import assert from 'node:assert/strict';
import { matchRoute } from './router.ts';
import { sanitizeRichHtml, sanitizeSlug, estimateReadingTimeMinutes } from './sanitize.ts';
import { flattenTaxonomyToCategoryRecords } from './categoriesTaxonomy.ts';
import { buildRobotsTxt, buildSitemapXml, resolvePageSeoMeta } from './seo.ts';
import { DEFAULT_SITE_CONFIG } from '../config/site.ts';

test('router matches all requested public and admin routes accurately', () => {
  assert.deepEqual(matchRoute('/'), { kind: 'home' });
  assert.deepEqual(matchRoute('/blog'), { kind: 'blog' });
  assert.deepEqual(matchRoute('/blog/swiss-grid-systems'), { kind: 'article', slug: 'swiss-grid-systems' });
  assert.deepEqual(matchRoute('/inspiration'), { kind: 'category', categorySlug: 'inspiration' });
  assert.deepEqual(matchRoute('/inspiration/typography-inspiration/'), {
    kind: 'subcategory',
    categorySlug: 'inspiration',
    subcategorySlug: 'typography-inspiration',
  });
  assert.deepEqual(matchRoute('/free-resources'), { kind: 'category', categorySlug: 'free-resources' });
  assert.deepEqual(matchRoute('/premium-resources'), { kind: 'category', categorySlug: 'premium-resources' });
  assert.deepEqual(matchRoute('/design-tools'), { kind: 'category', categorySlug: 'design-tools' });
  assert.deepEqual(matchRoute('/creator-tools'), { kind: 'category', categorySlug: 'creator-tools' });
  assert.deepEqual(matchRoute('/tutorials-guides'), { kind: 'category', categorySlug: 'tutorials-guides' });
  assert.deepEqual(matchRoute('/about'), { kind: 'about' });
  assert.deepEqual(matchRoute('/privacy-policy'), { kind: 'privacy' });
  assert.deepEqual(matchRoute('/affiliate-disclosure'), { kind: 'affiliate_disclosure' });
  assert.deepEqual(matchRoute('/admin'), { kind: 'admin', section: 'overview' });
  assert.deepEqual(matchRoute('/admin/articles/new'), { kind: 'admin', section: 'article_new' });
  assert.equal(matchRoute('/non-existent-route').kind, 'not_found');
});

test('sanitizeRichHtml strips scripts, event handlers, and javascript URLs', () => {
  const dirty =
    '<p onclick="alert(1)">Hello <strong>Studio</strong></p><script>evil()</script><a href="javascript:alert(2)">Bad</a><a href="https://example.com">Good</a>';
  const clean = sanitizeRichHtml(dirty);
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('onclick'));
  assert.ok(!clean.includes('javascript:'));
  assert.ok(clean.includes('<strong>Studio</strong>'));
  assert.ok(clean.includes('<a href="https://example.com" rel="noopener noreferrer">Good</a>'));
});

test('sanitizeSlug and reading time handle edge cases', () => {
  assert.equal(sanitizeSlug('  Swiss Grid & Type! 2026  '), 'swiss-grid-type-2026');
  assert.equal(estimateReadingTimeMinutes('<p>One two three</p>'), 1);
});

test('Section 4 taxonomy contains 6 main categories and 40 subcategories', () => {
  const flat = flattenTaxonomyToCategoryRecords();
  const mains = flat.filter((c) => c.parentId === null);
  const subs = flat.filter((c) => c.parentId !== null);
  assert.equal(mains.length, 6);
  assert.equal(subs.length, 40);
});

test('SEO helpers mark admin noindex, missing article 404, and build robots/sitemap', () => {
  const adminMeta = resolvePageSeoMeta({ kind: 'admin', section: 'overview' }, DEFAULT_SITE_CONFIG);
  assert.equal(adminMeta.robots, 'noindex, nofollow');
  assert.equal(adminMeta.httpStatus, 200);

  const missingArticle = resolvePageSeoMeta(
    { kind: 'article', slug: 'missing' },
    DEFAULT_SITE_CONFIG,
    [],
  );
  assert.equal(missingArticle.httpStatus, 404);

  const robots = buildRobotsTxt('https://folioandform.press');
  assert.ok(robots.includes('Disallow: /admin'));
  assert.ok(robots.includes('Sitemap: https://folioandform.press/sitemap.xml'));

  const categories = flattenTaxonomyToCategoryRecords();
  const emptySitemap = buildSitemapXml('https://folioandform.press', categories, [], []);
  assert.ok(emptySitemap.includes('<loc>https://folioandform.press/</loc>'));
  assert.ok(emptySitemap.includes('<loc>https://folioandform.press/blog/</loc>'));
  assert.ok(emptySitemap.includes('<loc>https://folioandform.press/about/</loc>'));
  assert.ok(!emptySitemap.includes('/inspiration/typography-inspiration'));
  assert.ok(!emptySitemap.includes('/resources'));
  assert.ok(!emptySitemap.includes('/admin'));
});

test('Unsplash helpers apply UTM attribution, responsive sizing, and query normalization', async () => {
  const {
    addUnsplashUtmParams,
    buildUnsplashImageUrl,
    buildUnsplashSrcSet,
    normalizeUnsplashSearchQuery,
  } = await import('./unsplash.ts');

  const attributed = addUnsplashUtmParams('https://unsplash.com/@studioartist');
  assert.ok(attributed.includes('utm_source=Folio+and+Form'));
  assert.ok(attributed.includes('utm_medium=referral'));

  const sized = buildUnsplashImageUrl('https://images.unsplash.com/photo-123', {
    width: 1200,
    aspectRatio: '16:9',
  });
  assert.ok(sized.includes('w=1200'));
  assert.ok(sized.includes('ar=16%3A9'));
  assert.ok(sized.includes('auto=format'));

  const srcSet = buildUnsplashSrcSet('https://images.unsplash.com/photo-123', {
    widths: [480, 1200],
  });
  assert.ok(srcSet?.includes('480w'));
  assert.ok(srcSet?.includes('1200w'));

  assert.equal(
    normalizeUnsplashSearchQuery('  Swiss Grids  ', ['typography', 'print', '']),
    'Swiss Grids typography print',
  );
});

test('sanitizeRichHtml preserves img dimensions and enforces lazy loading', () => {
  const cleaned = sanitizeRichHtml(
    '<figure><img src="https://images.unsplash.com/photo-1?w=1000" alt="Studio desk" width="1000" height="667" onclick="evil()" /><figcaption>Photo by <a href="https://unsplash.com/@a" target="_blank">Artist</a></figcaption></figure>',
  );
  assert.ok(cleaned.includes('loading="lazy"'));
  assert.ok(cleaned.includes('width="1000" height="667"'));
  assert.ok(cleaned.includes('rel="noopener noreferrer"'));
  assert.ok(!cleaned.includes('onclick'));
});

test('router matches /resources index cleanly and sitemap includes lastmod', () => {
  assert.deepEqual(matchRoute('/resources'), { kind: 'resources_index' });
  assert.deepEqual(matchRoute('/resources/open-font-kit'), {
    kind: 'resource',
    slug: 'open-font-kit',
  });

  const categories = flattenTaxonomyToCategoryRecords();
  const sitemap = buildSitemapXml(
    'https://folioandform.press',
    categories,
    [
      {
        id: 'art-1',
        title: 'Published Guide',
        slug: 'published-guide',
        subtitle: '',
        excerpt: 'Summary',
        bodyHtml: '<p>Body</p>',
        coverImageUrl: '',
        coverImageAlt: '',
        categorySlug: 'inspiration',
        subcategorySlug: null,
        tags: [],
        authorId: 'u1',
        authorName: 'Editor',
        status: 'published',
        isFeatured: false,
        isEditorPick: false,
        readingTimeMinutes: 3,
        seoTitle: '',
        seoDescription: '',
        publishedAt: '2026-06-01T10:00:00.000Z',
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-02T12:00:00.000Z',
      },
      {
        id: 'art-draft',
        title: 'Secret Draft',
        slug: 'secret-draft',
        subtitle: '',
        excerpt: 'Summary',
        bodyHtml: '<p>Draft</p>',
        coverImageUrl: '',
        coverImageAlt: '',
        categorySlug: 'inspiration',
        subcategorySlug: null,
        tags: [],
        authorId: 'u1',
        authorName: 'Editor',
        status: 'draft',
        isFeatured: false,
        isEditorPick: false,
        readingTimeMinutes: 2,
        seoTitle: '',
        seoDescription: '',
        publishedAt: null,
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-01T10:00:00.000Z',
      },
    ],
    [],
  );

  assert.ok(!sitemap.includes('https://folioandform.press/resources'));
  assert.ok(sitemap.includes('<loc>https://folioandform.press/inspiration/</loc>'));
  assert.ok(!sitemap.includes('/inspiration/typography-inspiration'));
  assert.ok(sitemap.includes('<loc>https://folioandform.press/blog/published-guide/</loc>'));
  assert.ok(sitemap.includes('<lastmod>2026-06-02</lastmod>'));
  assert.ok(!sitemap.includes('secret-draft'));
});

test('editorial helpers extract TOC headings, block affiliate placeholders, and build 301 redirect paths', async () => {
  const {
    buildPinterestCopyPack,
    buildSlugRedirectPaths,
    extractTocAndDecorateHtml,
    isAffiliateReadyForPublic,
    toPublicAffiliateRecommendation,
  } = await import('./editorial.ts');

  const { htmlWithAnchors, toc } = extractTocAndDecorateHtml(
    '<h2>First Section</h2><p>Intro</p><h3>Sub Point</h3><h2>First Section</h2>',
  );
  assert.equal(toc.length, 3);
  assert.equal(toc[0].id, 'first-section');
  assert.equal(toc[1].level, 3);
  assert.equal(toc[2].id, 'first-section-2');
  assert.ok(htmlWithAnchors.includes('<h2 id="first-section">First Section</h2>'));
  assert.ok(htmlWithAnchors.includes('<h2 id="first-section-2">First Section</h2>'));

  assert.equal(
    isAffiliateReadyForPublic({
      id: 'a1',
      platform: 'Adobe',
      merchantName: 'Adobe',
      productName: 'Creative Cloud',
      productCategory: 'Software',
      standardUrl: 'https://www.adobe.com',
      affiliateUrl: '[INSERT ADOBE AFFILIATE LINK]',
      description: 'Desc',
      ctaText: 'View',
      placement: 'in-article',
      disclosureText: 'Disclosure',
      approvalStatus: 'approved',
      lastVerifiedDate: '',
    }),
    false,
  );

  const publicRec = toPublicAffiliateRecommendation({
    id: 'a2',
    platform: 'Hostinger',
    merchantName: 'Hostinger',
    productName: 'Portfolio Hosting',
    productCategory: 'Hosting',
    standardUrl: 'https://hostinger.com',
    affiliateUrl: 'https://hostinger.com/?ref=studio',
    description: 'Clean web hosting',
    ctaText: 'Explore Hosting',
    placement: 'footer-resource',
    disclosureText: 'Commission disclosure',
    approvalStatus: 'approved',
    lastVerifiedDate: '2026-06-01',
    notes: 'CONFIDENTIAL INTERNAL NOTE',
  });
  assert.ok(publicRec !== null);
  assert.equal('notes' in publicRec, false);
  assert.equal(publicRec.affiliateUrl, 'https://hostinger.com/?ref=studio');

  assert.deepEqual(buildSlugRedirectPaths('old-slug', 'new-slug'), {
    fromPath: '/blog/old-slug',
    toPath: '/blog/new-slug',
  });
  assert.equal(buildSlugRedirectPaths('same-slug', 'same-slug'), null);

  const pin = buildPinterestCopyPack(
    {
      title: 'Title',
      slug: 'my-guide',
      excerpt: 'Short excerpt',
      pinterestTitle: 'Pin Title',
      pinterestDescription: 'Pin Desc',
      pinterestKeywords: ['fonts', 'branding'],
      pinterestOverlayText: 'Overlay Text',
      pinterestImageUrl: 'https://images.unsplash.com/photo-1',
      pinterestImageCreditName: 'Jane Doe',
      pinterestImageCreditUrl: 'https://unsplash.com/@jane',
      pinterestImageUnsplashUrl: 'https://unsplash.com/photos/1',
    },
    'https://folioandform.press',
  );
  assert.equal(pin.destinationUrl, 'https://folioandform.press/blog/my-guide/');
  assert.ok(pin.photographerCredit.includes('utm_source=Folio+and+Form'));
});

test('INITIAL_LAUNCH_DRAFTS includes all 5 required starter drafts in draft status', async () => {
  const { INITIAL_LAUNCH_DRAFTS } = await import('./initialLaunchDrafts.ts');
  assert.equal(INITIAL_LAUNCH_DRAFTS.length, 5);
  const slugs = new Set<string>();
  for (const draft of INITIAL_LAUNCH_DRAFTS) {
    assert.equal(draft.payload.status, 'draft');
    assert.ok(draft.payload.title.length > 10);
    assert.ok(draft.payload.slug.length > 5);
    assert.ok(!slugs.has(draft.payload.slug));
    slugs.add(draft.payload.slug);
  }
});

test('parsePageNumberFromSearch handles valid, invalid, and out-of-range page numbers safely', async () => {
  const { parsePageNumberFromSearch } = await import('./router.ts');
  assert.equal(parsePageNumberFromSearch('/blog'), 1);
  assert.equal(parsePageNumberFromSearch('/blog?page=3'), 3);
  assert.equal(parsePageNumberFromSearch('?page=0'), 1);
  assert.equal(parsePageNumberFromSearch('?page=-2'), 1);
  assert.equal(parsePageNumberFromSearch('?page=abc'), 1);
  assert.equal(parsePageNumberFromSearch('?page=9999'), 1);
});

test('Part 3 SEO helpers emit paginated canonicals, GSC tag, robots extra rules, and single head JSON-LD script', async () => {
  const { renderSeoHeadTags } = await import('./seo.ts');
  const meta = resolvePageSeoMeta(
    { kind: 'blog' },
    DEFAULT_SITE_CONFIG,
    [],
    [],
    [],
    {
      id: 'global',
      brandName: 'Folio & Form',
      tagline: 'Independent Publication',
      description: 'Desc',
      accentColor: '#1B3B6F',
      editorialEmail: 'ed@folio.example',
      heroHeadline: 'Hero',
      heroSubheadline: 'Sub',
      seoTitleSuffix: 'Folio Studio',
      googleSiteVerification: 'gsc-verify-token-123',
      updatedAt: '',
    },
    2,
  );
  assert.equal(meta.title, 'Latest Articles — Page 2 — Folio Studio');
  assert.equal(meta.canonicalPath, '/blog/?page=2');

  const headHtml = renderSeoHeadTags(meta, 'https://folioandform.press', {
    '@context': 'https://schema.org',
    '@graph': [{ '@type': 'Organization', name: 'Folio & Form' }],
  });
  assert.ok(headHtml.includes('<link rel="canonical" href="https://folioandform.press/blog/?page=2" />'));
  assert.ok(headHtml.includes('<meta name="google-site-verification" content="gsc-verify-token-123" />'));
  assert.equal(headHtml.match(/folio-structured-data/g)?.length, 1);

  const robots = buildRobotsTxt('https://folioandform.press', 'Disallow: /search');
  assert.ok(robots.includes('Disallow: /search'));
  assert.ok(robots.includes('Sitemap: https://folioandform.press/sitemap.xml'));
});

test('Schema.org JSON-LD builder generates accurate BreadcrumbList, BlogPosting, HowTo, conditional FAQPage, CreativeWork, and null for admin/404', async () => {
  const { buildBreadcrumbsForRoute, buildJsonLdGraphForRoute } = await import('./schema.ts');
  const categories = flattenTaxonomyToCategoryRecords();

  const sampleArticle = {
    id: 'art-how-to',
    title: 'Grid Systems for Editorial Magazines',
    slug: 'grid-systems-editorial',
    subtitle: 'Modular typography in practice',
    excerpt: 'How baseline grids organize complex studio layouts.',
    bodyHtml: '<h2>Set Modular Margins</h2><p>Measure margins.</p><h2>Define Baseline Leads</h2><p>Align type.</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-grid?w=1400',
    coverImageAlt: 'Grid layout notebook on studio desk',
    coverImageWidth: 1400,
    coverImageHeight: 788,
    categorySlug: 'tutorials-guides',
    subcategorySlug: 'graphic-design-tutorials',
    tags: ['grids', 'typography'],
    focusKeyword: 'editorial grid systems',
    authorId: 'u1',
    authorName: 'Clara Vance',
    authorProfile: 'Editorial Typographer',
    status: 'published' as const,
    isFeatured: true,
    isEditorPick: false,
    readingTimeMinutes: 6,
    seoTitle: 'Editorial Grid Systems Guide',
    seoDescription: 'Step-by-step guide to baseline grids.',
    schemaType: 'HowTo' as const,
    faqItems: [{ question: 'What is a baseline grid?', answer: 'A horizontal rhythm unit aligning text.' }],
    sourceReferences: [
      { label: 'Swiss Style Principles', publisher: 'Design Archive', url: 'https://example.org/swiss' },
    ],
    publishedAt: '2026-06-01T10:00:00.000Z',
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-05T10:00:00.000Z',
  };

  const payload = {
    configured: true,
    databaseStatus: 'connected' as const,
    siteSettings: null,
    categories,
    articles: [sampleArticle],
    resources: [],
    approvedAffiliates: [],
  };

  const crumbs = buildBreadcrumbsForRoute(
    { kind: 'article', slug: 'grid-systems-editorial' },
    payload.articles,
    payload.resources,
    payload.categories,
  );
  assert.equal(crumbs.length, 4);
  assert.equal(crumbs[0].path, '/');
  assert.equal(crumbs[3].path, '/blog/grid-systems-editorial/');

  const graphDoc = buildJsonLdGraphForRoute(
    { kind: 'article', slug: 'grid-systems-editorial' },
    DEFAULT_SITE_CONFIG,
    payload,
    'https://folioandform.press',
  );
  assert.ok(graphDoc !== null);
  const graph = graphDoc['@graph'] as Array<Record<string, unknown>>;
  assert.ok(graph.some((n) => n['@type'] === 'Organization'));
  assert.ok(graph.some((n) => n['@type'] === 'WebSite'));
  assert.ok(graph.some((n) => n['@type'] === 'BreadcrumbList'));
  assert.ok(graph.some((n) => n['@type'] === 'HowTo'));
  assert.ok(graph.some((n) => n['@type'] === 'BlogPosting'));
  assert.ok(graph.some((n) => n['@type'] === 'FAQPage'));

  // Zero fake ratings or prices
  const serialized = JSON.stringify(graphDoc);
  assert.ok(!serialized.includes('aggregateRating'));

  assert.equal(
    buildJsonLdGraphForRoute({ kind: 'admin', section: 'overview' }, DEFAULT_SITE_CONFIG, payload, 'https://folioandform.press'),
    null,
  );
  assert.equal(
    buildJsonLdGraphForRoute({ kind: 'not_found', path: '/nope' }, DEFAULT_SITE_CONFIG, payload, 'https://folioandform.press'),
    null,
  );
});

test('Internal linking & Content Health engine detects orphans, broken links, missing alt text, and duplicate Pinterest image', async () => {
  const { auditContentHealth, suggestRelatedArticles } = await import('./internalLinks.ts');
  const categories = flattenTaxonomyToCategoryRecords();

  const pubA = {
    id: 'a1',
    title: 'Type Pairing Notes',
    slug: 'type-pairing-notes',
    subtitle: '',
    excerpt: 'Guide to serif & sans pairing.',
    bodyHtml: '<p>See our <a href="/blog/missing-article">broken link</a>.</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-a',
    coverImageAlt: '',
    pinterestImageUrl: 'https://images.unsplash.com/photo-a',
    categorySlug: 'inspiration',
    subcategorySlug: 'typography-inspiration',
    tags: ['typography'],
    focusKeyword: 'typography',
    authorId: 'u1',
    authorName: 'Editor',
    status: 'published' as const,
    isFeatured: false,
    isEditorPick: false,
    readingTimeMinutes: 4,
    seoTitle: '',
    seoDescription: '',
    publishedAt: '2026-06-01T00:00:00.000Z',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  };

  const pubB = {
    ...pubA,
    id: 'a2',
    title: 'Swiss Grid Hierarchy',
    slug: 'swiss-grid-hierarchy',
    bodyHtml: '<p>Clean link to <a href="/inspiration">Inspiration</a>.</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-b',
    coverImageAlt: 'Printed Swiss grid poster on studio wall',
    pinterestImageUrl: 'https://images.unsplash.com/photo-pin-b',
    pinterestTitle: 'Swiss Grid Guide',
    pinterestDescription: 'Pin description',
    pinterestKeywords: ['swiss grid'],
    seoTitle: 'Swiss Grid Hierarchy',
    seoDescription: 'Balanced layout proportions.',
    quickAnswer: 'Start with a 12-column grid.',
    relatedArticleSlugs: [],
  };

  const report = auditContentHealth([pubA, pubB], [], categories);
  assert.equal(report.summary.totalArticles, 2);
  assert.equal(report.summary.publishedArticles, 2);
  assert.equal(report.summary.brokenLinksCount, 1);
  assert.equal(report.summary.orphanPublishedCount, 2);
  assert.equal(report.summary.pinterestReadyCount, 1);

  const suggestions = suggestRelatedArticles(pubA, [pubA, pubB], 3);
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].slug, 'swiss-grid-hierarchy');
});

test('Analytics helpers validate GA4 measurement IDs strictly and detect Pinterest traffic', async () => {
  const { extractPinterestAttribution, isValidGa4MeasurementId, resolveMeasurementId } = await import(
    './analytics.ts'
  );
  assert.equal(isValidGa4MeasurementId('G-1234ABCD'), true);
  assert.equal(isValidGa4MeasurementId('UA-12345-1'), false);
  assert.equal(isValidGa4MeasurementId(''), false);

  assert.equal(resolveMeasurementId(null), null);
  assert.equal(
    resolveMeasurementId({
      id: 'global',
      brandName: 'Folio & Form',
      tagline: '',
      description: '',
      accentColor: '#1B3B6F',
      editorialEmail: '',
      heroHeadline: '',
      heroSubheadline: '',
      gaMeasurementId: 'G-TEST9988',
      updatedAt: '',
    }),
    'G-TEST9988',
  );

  const pinAttr = extractPinterestAttribution('?utm_source=pinterest&utm_medium=social', '');
  assert.equal(pinAttr.isPinterestTraffic, true);
  assert.equal(pinAttr.utmSource, 'pinterest');

  const organicAttr = extractPinterestAttribution('', 'https://www.google.com/');
  assert.equal(organicAttr.isPinterestTraffic, false);
});

test('sanitizeRichHtml and extractTocAndDecorateHtml preserve pre-existing heading IDs', async () => {
  const { extractTocAndDecorateHtml } = await import('./editorial.ts');
  const raw =
    '<h2 id="how-to-choose">How to Choose Fonts</h2><p>Compare glyphs and contrast.</p><h3 id="pairing-rules">Pairing Rules</h3><script>evil()</script>';
  const cleaned = sanitizeRichHtml(raw);
  assert.ok(cleaned.includes('<h2 id="how-to-choose">How to Choose Fonts</h2>'));
  assert.ok(cleaned.includes('<h3 id="pairing-rules">Pairing Rules</h3>'));
  assert.ok(!cleaned.includes('<script'));

  const { htmlWithAnchors, toc } = extractTocAndDecorateHtml(cleaned);
  assert.equal(toc.length, 2);
  assert.deepEqual(toc[0], { id: 'how-to-choose', text: 'How to Choose Fonts', level: 2 });
  assert.deepEqual(toc[1], { id: 'pairing-rules', text: 'Pairing Rules', level: 3 });
  assert.ok(htmlWithAnchors.includes('<h2 id="how-to-choose">How to Choose Fonts</h2>'));
});

test('isSafePublicHttpsUrl blocks localhost, private IPs, metadata endpoints, and http while allowing public HTTPS', async () => {
  const { isSafePublicHttpsUrl } = await import('./bulkImport.ts');

  assert.equal(isSafePublicHttpsUrl('https://fonts.google.com/specimen/Inter').ok, true);
  assert.equal(isSafePublicHttpsUrl('http://fonts.google.com/specimen/Inter').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://localhost/admin').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://127.0.0.1/').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://10.0.0.5/').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://192.168.1.1/').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://172.16.0.1/').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://[::1]/').ok, false);
  assert.equal(isSafePublicHttpsUrl('https://[::ffff:127.0.0.1]/').ok, false);
});

test('validateAndNormalizeBulkImportPayload validates real JSON structure, maps resources, rejects unknown fields & CJ Affiliate', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const { validateAndNormalizeBulkImportPayload } = await import('./bulkImport.ts');
  const categories = flattenTaxonomyToCategoryRecords();

  const rawJson = JSON.parse(
    readFileSync(
      resolve(process.cwd(), 'public/assets/aistudio/folio-form-articles-batch-01_c122747a.json'),
      'utf8',
    ),
  );

  const parsed = validateAndNormalizeBulkImportPayload(rawJson, categories);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.articles.length, 1);

  const art = parsed.articles[0];
  assert.equal(art.status, 'in_review');
  assert.equal(art.schemaType, 'BlogPosting');
  assert.equal(art.categorySlug, 'free-resources');
  assert.equal(art.subcategorySlug, 'free-fonts');
  assert.equal(art.affiliateDrafts.length, 2);
  assert.equal(art.affiliateDrafts[0].platform, 'Envato');
  assert.equal(art.affiliateDrafts[0].affiliateUrl, '');
  assert.equal(art.affiliateDrafts[0].approvalStatus, 'pending');
  assert.ok(art.urlsToCheck.length >= 25);
  assert.ok(art.unsplashSearchTerms?.hero?.length);
  assert.ok(art.unsplashSearchTerms?.supporting?.length);
  assert.ok(art.unsplashSearchTerms?.pinterest?.length);
  assert.ok(art.unmappedFields.some((u) => u.field === 'imageNotes'));
  assert.ok(art.unmappedFields.some((u) => u.field === 'adminNotes'));

  // Resource mapping + strict unknown field rejection + CJ Affiliate rejection
  const customBatch = {
    articles: [],
    resources: [
      {
        title: 'Editorial Baseline Grid Calculator Kit',
        slug: 'editorial-baseline-grid-kit',
        category: 'free-resources',
        description: 'A clean modular grid checklist and scale guide for editorial layout systems.',
        'resource type': 'Guide & Checklist',
        'free or premium': 'free',
        'external destination URL': 'https://type-scale.com/',
        tags: ['grids', 'typography'],
        'related article slugs': ['25-beautiful-free-fonts-for-creative-projects'],
        seoTitle: 'Baseline Grid Kit',
        seoDescription: 'Modular editorial grid guide.',
        'affiliate relationship': {
          platform: 'Adobe',
          merchantName: 'Adobe',
          productName: 'Adobe Creative Cloud',
          affiliateUrl: '',
        },
      },
    ],
  };

  const resParsed = validateAndNormalizeBulkImportPayload(customBatch, categories);
  assert.equal(resParsed.errors.length, 0);
  assert.equal(resParsed.resources.length, 1);
  assert.equal(resParsed.resources[0].status, 'draft');
  assert.equal(resParsed.resources[0].pricingTier, 'free');
  assert.equal(resParsed.resources[0].affiliateDraft?.approvalStatus, 'pending');

  const badBatch = validateAndNormalizeBulkImportPayload(
    {
      articles: [
        {
          title: 'Invalid Test',
          slug: 'invalid-test',
          excerpt: 'Valid length excerpt here',
          bodyHtml: '<p>Valid length body html here</p>',
          categorySlug: 'free-resources',
          authorName: 'Editor',
          unexpectedField: 'nope',
        },
      ],
    },
    categories,
  );
  assert.ok(badBatch.errors.some((e) => e.message.includes('unknown field')));

  const cjBatch = validateAndNormalizeBulkImportPayload(
    {
      articles: [
        {
          title: 'CJ Rejected Test',
          slug: 'cj-rejected-test',
          excerpt: 'Valid length excerpt here',
          bodyHtml: '<p>Valid length body html here</p>',
          categorySlug: 'free-resources',
          authorName: 'Editor',
          affiliateRecommendations: [
            {
              platform: 'CJ Affiliate',
              merchant: 'Some Brand',
              productName: 'Some Offer',
            },
          ],
        },
      ],
    },
    categories,
  );
  assert.ok(cjBatch.errors.some((e) => e.message.includes('unsupported')));
});

test('validateArticlePublishEligibility enforces approved hero + alt, zero broken URLs, and valid approved affiliates', async () => {
  const { validateArticlePublishEligibility } = await import('./bulkImport.ts');

  const baseArticle = {
    id: 'art-1',
    title: 'Font Guide',
    coverImageUrl: 'https://images.unsplash.com/photo-1?w=1400',
    coverImageAlt: 'Editorial font specimens arranged cleanly on a desk',
    flaggedBrokenUrls: [],
    affiliateIds: ['aff-1'],
  };

  const approvedHero = [
    { articleId: 'art-1', slot: 'hero' as const, approvalStatus: 'approved' as const, altText: 'Hero alt' },
  ];
  const pendingHero = [
    { articleId: 'art-1', slot: 'hero' as const, approvalStatus: 'pending' as const, altText: 'Hero alt' },
  ];
  const validAff = [
    {
      id: 'aff-1',
      merchantName: 'Envato',
      productName: 'Envato Elements',
      affiliateUrl: 'https://elements.envato.com/?ref=studio',
      approvalStatus: 'approved' as const,
    },
  ];
  const badApprovedAff = [
    {
      id: 'aff-1',
      merchantName: 'Envato',
      productName: 'Envato Elements',
      affiliateUrl: '',
      approvalStatus: 'approved' as const,
    },
  ];

  // Happy path
  assert.equal(validateArticlePublishEligibility(baseArticle, approvedHero, validAff).eligible, true);

  // Fails if hero is only pending or alt missing
  assert.equal(validateArticlePublishEligibility(baseArticle, pendingHero, validAff).eligible, false);
  assert.equal(
    validateArticlePublishEligibility({ ...baseArticle, coverImageAlt: '' }, approvedHero, validAff).eligible,
    false,
  );

  // Fails if flagged broken URL exists
  assert.equal(
    validateArticlePublishEligibility(
      {
        ...baseArticle,
        flaggedBrokenUrls: [{ url: 'https://fonts.google.com/specimen/Nope', status: 404, checkedAt: '2026-11-20T00:00:00Z' }],
      },
      approvedHero,
      validAff,
    ).eligible,
    false,
  );

  // Fails if linked affiliate is approved with empty/placeholder URL
  assert.equal(validateArticlePublishEligibility(baseArticle, approvedHero, badApprovedAff).eligible, false);
});

test('autoApproveMedia cleans alt text, skips empty/font/brand/tool descriptions, prefers topic match, and keeps Pinterest distinct from hero', async () => {
  const {
    evaluateAndFormatUnsplashAltText,
    selectBestPendingMediaForArticle,
  } = await import('./autoApproveMedia.ts');

  // Empty or placeholder descriptions must be skipped
  assert.equal(evaluateAndFormatUnsplashAltText('').usable, false);
  assert.equal(evaluateAndFormatUnsplashAltText('   ').usable, false);
  assert.equal(evaluateAndFormatUnsplashAltText('Editorial studio photograph').usable, false);

  // Specific font / software / tool names must be skipped
  assert.equal(evaluateAndFormatUnsplashAltText('Poster printed in Helvetica typeface').usable, false);
  assert.equal(evaluateAndFormatUnsplashAltText('Designer editing layout in Figma on screen').usable, false);
  assert.equal(evaluateAndFormatUnsplashAltText('Adobe Photoshop open on a monitor').usable, false);

  // Hardware brand nouns generalize cleanly to plain visual description without naming product/brand
  const cleanedMac = evaluateAndFormatUnsplashAltText('silver MacBook Pro next to notebook on wooden desk');
  assert.equal(cleanedMac.usable, true);
  if (cleanedMac.usable) {
    assert.ok(!/macbook/i.test(cleanedMac.altText));
    assert.ok(cleanedMac.altText.includes('laptop'));
  }

  const makeMedia = (
    id: string,
    slot: 'hero' | 'supporting' | 'pinterest',
    unsplashPhotoId: string,
    altText: string,
    width = 1600,
    height = 1000,
  ) => ({
    id,
    articleId: 'art-fonts',
    slot,
    unsplashPhotoId,
    imageUrl: `https://images.unsplash.com/photo-${unsplashPhotoId}`,
    downloadLocation: `https://api.unsplash.com/photos/${unsplashPhotoId}/download`,
    photographerName: 'Studio Author',
    photographerUrl: 'https://unsplash.com/@author',
    unsplashPhotoUrl: `https://unsplash.com/photos/${unsplashPhotoId}`,
    altText,
    width,
    height,
    aspectRatio: slot === 'pinterest' ? '2:3' : '16:9',
    approvalStatus: 'pending' as const,
    downloadTriggered: false,
    createdBy: 'admin',
    createdAt: '',
    updatedAt: '',
  });

  const result = selectBestPendingMediaForArticle(
    {
      id: 'art-fonts',
      title: '25 Beautiful Free Fonts for Creative Projects',
      focusKeyword: 'typography serif lettering editorial',
      tags: ['fonts', 'typography', 'editorial'],
      secondaryKeywords: ['type specimens', 'book design'],
      categorySlug: 'free-resources',
      subcategorySlug: 'free-fonts',
      unsplashSearchTerms: {
        hero: ['typography book editorial studio'],
        supporting: ['letterpress type specimen paper'],
        pinterest: ['minimal typography poster vertical'],
      },
      coverImageUrl: '',
    },
    [
      makeMedia('h1', 'hero', 'h1-empty', ''),
      makeMedia('h2', 'hero', 'h2-generic', 'coffee cup on white table'),
      makeMedia('h3', 'hero', 'h3-topic', 'open editorial book showing typography and serif lettering on studio desk'),
      makeMedia('p1', 'pinterest', 'h3-topic', 'minimal typography editorial lettering poster vertical specimen', 1000, 1500),
      makeMedia('p2', 'pinterest', 'p2-distinct', 'vertical paper notebook with hand lettering on linen', 1000, 1500),
      makeMedia('s1', 'supporting', 's1-brand', 'Designer using Adobe Illustrator on tablet'),
      makeMedia('s2', 'supporting', 's2-good', 'metal letterpress blocks arranged neatly in wooden tray'),
      makeMedia('s3', 'supporting', 's3-good', 'printed editorial layout pages spread on warm desk'),
      makeMedia('s4', 'supporting', 's4-good', 'pen sketching clean serif letterforms on grid paper'),
      makeMedia('s5', 'supporting', 's5-extra', 'stack of art magazines beside soft window light'),
    ],
  );

  assert.equal(result.chosenHero?.media.unsplashPhotoId, 'h3-topic');
  assert.equal(result.chosenPinterest?.media.unsplashPhotoId, 'p2-distinct');
  assert.notEqual(
    result.chosenPinterest?.media.unsplashPhotoId,
    result.chosenHero?.media.unsplashPhotoId,
  );
  assert.equal(result.chosenSupporting.length, 3);
  assert.ok(result.skipped.some((s) => s.unsplashPhotoId === 'h1-empty'));
  assert.ok(result.skipped.some((s) => s.unsplashPhotoId === 's1-brand'));
  assert.ok(result.skipped.some((s) => s.unsplashPhotoId === 'h3-topic' && s.slot === 'pinterest'));
});

test('staticSiteGenerator strips non-published content & invalid affiliates, plans paginated routes, excludes /admin, and builds _redirects & _headers', async () => {
  const {
    buildCloudflareHeadersFile,
    buildCloudflareRedirectsFile,
    planStaticPublicRoutes,
    resolveStaticBaseUrl,
    routePathToOutputFile,
    sanitizePublicStaticPayload,
  } = await import('./staticSiteGenerator.ts');

  const categories = flattenTaxonomyToCategoryRecords();
  const baseArticle = {
    title: 'Sample Editorial',
    slug: 'sample-editorial',
    subtitle: '',
    excerpt: 'Short note',
    bodyHtml: '<p>Body</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-1',
    coverImageAlt: 'Studio notebook on wooden desk',
    categorySlug: 'inspiration',
    subcategorySlug: 'typography-inspiration',
    tags: ['type'],
    authorId: 'u1',
    authorName: 'Editor',
    isFeatured: false,
    isEditorPick: false,
    readingTimeMinutes: 4,
    seoTitle: '',
    seoDescription: '',
    publishedAt: '2026-06-01T00:00:00.000Z',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  };

  // 11 published articles -> /blog gets 2 pages, inspiration & typography-inspiration each get 2 pages
  const publishedArticles = Array.from({ length: 11 }, (_, idx) => ({
    ...baseArticle,
    id: `pub-${idx + 1}`,
    title: `Published Essay ${idx + 1}`,
    slug: `published-essay-${idx + 1}`,
    status: 'published' as const,
    editorialReviewNotes: 'Internal editor note that must be stripped',
  }));

  const rawPayload = {
    configured: true,
    databaseStatus: 'connected' as const,
    siteSettings: {
      id: 'global',
      brandName: 'Folio & Form',
      tagline: 'Editorial',
      description: 'Desc',
      accentColor: '#1B3B6F',
      editorialEmail: 'ed@folio.example',
      heroHeadline: 'Hero',
      heroSubheadline: 'Sub',
      canonicalBaseUrl: 'https://folioandform.press/',
      updatedAt: '',
    },
    categories,
    articles: [
      ...publishedArticles,
      { ...baseArticle, id: 'd1', slug: 'secret-draft-slug', title: 'Draft', status: 'draft' as const },
      { ...baseArticle, id: 'r1', slug: 'secret-review-slug', title: 'Review', status: 'in_review' as const },
      { ...baseArticle, id: 'a1', slug: 'secret-archived-slug', title: 'Archived', status: 'archived' as const },
    ],
    resources: [
      {
        id: 'res-pub',
        title: 'Public Font',
        slug: 'public-font',
        summary: 'Open license font.',
        descriptionHtml: '<p>Info</p>',
        categorySlug: 'free-resources' as const,
        subcategorySlug: 'free-fonts',
        pricingTier: 'free' as const,
        licenseSummary: 'SIL OFL',
        externalUrl: 'https://fonts.google.com',
        coverImageUrl: '',
        coverImageAlt: 'Specimen sheet',
        status: 'published' as const,
        isFeatured: false,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'res-draft',
        title: 'Hidden Draft Resource',
        slug: 'hidden-draft-resource',
        summary: 'Draft',
        descriptionHtml: '',
        categorySlug: 'free-resources' as const,
        subcategorySlug: null,
        pricingTier: 'free' as const,
        licenseSummary: 'MIT',
        externalUrl: 'https://example.org',
        coverImageUrl: '',
        coverImageAlt: '',
        status: 'draft' as const,
        isFeatured: false,
        createdAt: '',
        updatedAt: '',
      },
    ],
    approvedAffiliates: [
      {
        id: 'aff-valid',
        platform: 'Envato' as const,
        merchantName: 'Envato',
        productName: 'Elements',
        productCategory: 'Assets',
        affiliateUrl: 'https://1.envato.market/folio',
        description: 'Assets',
        ctaText: 'Explore',
        placement: 'in-article' as const,
        disclosureText: 'Affiliate link',
      },
      {
        id: 'aff-empty',
        platform: 'Adobe' as const,
        merchantName: 'Adobe',
        productName: 'CC',
        productCategory: 'Suite',
        affiliateUrl: '',
        description: '',
        ctaText: 'Try',
        placement: 'in-article' as const,
        disclosureText: 'Affiliate link',
      },
    ],
  };

  const sanitized = sanitizePublicStaticPayload(rawPayload);
  assert.equal(sanitized.articles.length, 11);
  assert.equal(sanitized.articles[0].editorialReviewNotes, undefined);
  assert.equal(sanitized.resources.length, 1);
  assert.equal(sanitized.resources[0].slug, 'public-font');
  assert.equal(sanitized.approvedAffiliates?.length, 1);
  assert.equal(sanitized.approvedAffiliates?.[0]?.id, 'aff-valid');

  const resolvedBase = resolveStaticBaseUrl(sanitized.siteSettings, {});
  assert.equal(resolvedBase.baseUrl, 'https://folioandform.press');
  assert.equal(resolvedBase.source, 'siteSettings');

  const routes = planStaticPublicRoutes(sanitized);
  const paths = routes.map((r) => r.path);
  assert.ok(paths.includes('/'));
  assert.ok(paths.includes('/blog/'));
  assert.ok(paths.includes('/blog/page/2/'));
  assert.ok(paths.includes('/inspiration/page/2/'));
  assert.ok(paths.includes('/inspiration/typography-inspiration/page/2/'));
  assert.ok(paths.includes('/blog/published-essay-1/'));
  assert.ok(paths.includes('/resources/'));
  assert.ok(paths.includes('/resources/public-font/'));
  assert.ok(paths.includes('/about/'));
  assert.ok(paths.includes('/privacy-policy/'));
  assert.ok(paths.includes('/affiliate-disclosure/'));
  assert.ok(paths.includes('/404.html'));
  assert.ok(!paths.some((p) => p.includes('admin')));
  assert.ok(!paths.some((p) => p.includes('secret-draft-slug')));
  assert.ok(!paths.some((p) => p.includes('secret-review-slug')));
  assert.ok(!paths.some((p) => p.includes('hidden-draft-resource')));

  assert.equal(routePathToOutputFile('/'), 'index.html');
  assert.equal(routePathToOutputFile('/404.html'), '404.html');
  assert.equal(routePathToOutputFile('/blog/page/2/'), 'blog/page/2/index.html');

  const pathMeta = resolvePageSeoMeta(
    { kind: 'blog' },
    DEFAULT_SITE_CONFIG,
    sanitized.articles,
    sanitized.resources,
    sanitized.categories,
    sanitized.siteSettings,
    2,
    'path',
  );
  assert.equal(pathMeta.canonicalPath, '/blog/page/2/');

  const redirectsText = buildCloudflareRedirectsFile([
    { id: 'r1', fromPath: '/blog/old-post', toPath: '/blog/new-post', statusCode: 301, active: true },
    { id: 'r2', fromPath: '/admin/hack', toPath: '/blog', statusCode: 301, active: true },
    { id: 'r3', fromPath: '/blog/inactive', toPath: '/blog/other', statusCode: 301, active: false },
  ]);
  assert.ok(redirectsText.includes('/blog/old-post /blog/new-post 301'));
  assert.ok(!redirectsText.includes('/admin'));
  assert.ok(!redirectsText.includes('inactive'));

  const headersText = buildCloudflareHeadersFile();
  assert.ok(headersText.includes('X-Content-Type-Options: nosniff'));
  assert.ok(headersText.includes('/assets/*'));
  assert.ok(headersText.includes('X-Robots-Tag: noindex, follow'));
  assert.ok(headersText.includes('/sitemap.xml\n  Content-Type: application/xml; charset=utf-8\n  ! Cache-Control\n  Cache-Control: public, max-age=0, must-revalidate'));
  assert.ok(headersText.includes('/sitemap-1.xml\n  Content-Type: application/xml; charset=utf-8\n  ! Cache-Control\n  Cache-Control: public, max-age=0, must-revalidate'));
  assert.ok(headersText.includes('/robots.txt\n  Content-Type: text/plain; charset=utf-8\n  ! Cache-Control\n  Cache-Control: public, max-age=0, must-revalidate'));
});

test('resolveStaticBaseUrl ignores CF_PAGES_URL, omits fake canonical/Sitemap when unset, and empty categories/resources get noindex, follow', async () => {
  const { resolveStaticBaseUrl } = await import('./staticSiteGenerator.ts');
  const { renderSeoHeadTags } = await import('./seo.ts');

  const cfOnly = resolveStaticBaseUrl(null, {
    CF_PAGES_URL: 'https://11e6a234.folio-form.pages.dev',
  });
  assert.equal(cfOnly.baseUrl, '');
  assert.equal(cfOnly.source, 'none');

  const siteUrlEnv = resolveStaticBaseUrl(null, {
    SITE_URL: 'https://example-studio.org/',
    CF_PAGES_URL: 'https://11e6a234.folio-form.pages.dev',
  });
  assert.equal(siteUrlEnv.baseUrl, 'https://example-studio.org');
  assert.equal(siteUrlEnv.source, 'env');

  const noBaseHead = renderSeoHeadTags(
    {
      title: 'Home',
      description: 'Desc',
      robots: 'index, follow',
      canonicalPath: '/',
      ogType: 'website',
      siteName: 'Folio & Form',
      httpStatus: 200,
    },
    '',
    null,
  );
  assert.ok(!noBaseHead.includes('rel="canonical"'));
  assert.ok(!noBaseHead.includes('og:url'));

  const robotsNoBase = buildRobotsTxt('');
  assert.ok(!robotsNoBase.includes('Sitemap:'));

  const emptyCatMeta = resolvePageSeoMeta(
    { kind: 'category', categorySlug: 'inspiration' },
    DEFAULT_SITE_CONFIG,
    [],
    [],
    [],
  );
  assert.equal(emptyCatMeta.robots, 'noindex, follow');

  const populatedCatMeta = resolvePageSeoMeta(
    { kind: 'subcategory', categorySlug: 'free-resources', subcategorySlug: 'free-fonts' },
    DEFAULT_SITE_CONFIG,
    [
      {
        id: 'a1',
        title: 'Free Fonts',
        slug: 'free-fonts-guide',
        subtitle: '',
        excerpt: 'Excerpt',
        bodyHtml: '<p>Body</p>',
        coverImageUrl: '',
        coverImageAlt: '',
        categorySlug: 'free-resources',
        subcategorySlug: 'free-fonts',
        tags: [],
        authorId: 'u1',
        authorName: 'Editor',
        status: 'published',
        isFeatured: false,
        isEditorPick: false,
        readingTimeMinutes: 3,
        seoTitle: '',
        seoDescription: '',
        publishedAt: '2026-06-01T00:00:00.000Z',
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
    ],
    [],
    [],
  );
  assert.equal(populatedCatMeta.robots, 'index, follow');

  const emptyResMeta = resolvePageSeoMeta(
    { kind: 'resources_index' },
    DEFAULT_SITE_CONFIG,
    [],
    [],
    [],
  );
  assert.equal(emptyResMeta.robots, 'noindex, follow');
});

test('buildSiteConfigFromSettings rejects generic social domains and leaves email blank unless configured', async () => {
  const { buildSiteConfigFromSettings, isRealSocialProfileUrl } = await import('./staticSiteGenerator.ts');

  assert.equal(isRealSocialProfileUrl('https://instagram.com'), false);
  assert.equal(isRealSocialProfileUrl('https://pinterest.com/'), false);
  assert.equal(isRealSocialProfileUrl('https://behance.net'), false);
  assert.equal(isRealSocialProfileUrl('https://instagram.com/folioandform'), true);

  const defaultBuilt = buildSiteConfigFromSettings(null);
  assert.equal(defaultBuilt.editorialEmail, '');
  assert.equal(defaultBuilt.socialLinks.instagram, '');
  assert.equal(defaultBuilt.socialLinks.pinterest, '');
  assert.equal(defaultBuilt.socialLinks.behance, '');

  const configuredBuilt = buildSiteConfigFromSettings({
    id: 'global',
    brandName: 'Folio & Form',
    tagline: 'Editorial',
    description: 'Desc',
    accentColor: '#1B3B6F',
    editorialEmail: 'desk@example-studio.org',
    instagramUrl: 'https://instagram.com',
    pinterestUrl: 'https://pinterest.com/folioandform',
    behanceUrl: 'https://behance.net/folioandform',
    heroHeadline: 'Hero',
    heroSubheadline: 'Sub',
    updatedAt: '',
  });
  assert.equal(configuredBuilt.editorialEmail, 'desk@example-studio.org');
  assert.equal(configuredBuilt.socialLinks.instagram, '');
  assert.equal(configuredBuilt.socialLinks.pinterest, 'https://pinterest.com/folioandform');
  assert.equal(configuredBuilt.socialLinks.behance, 'https://behance.net/folioandform');
});

test('mergeApprovedSupportingMedia & planInlineSupportingPlates place supporting plates after H2 sections and never insert Pinterest images', async () => {
  const { mergeApprovedSupportingMedia, planInlineSupportingPlates } = await import('./editorial.ts');

  const article = {
    id: 'art-1',
    title: 'Font Guide',
    slug: 'font-guide',
    subtitle: '',
    excerpt: 'Excerpt',
    bodyHtml: '',
    coverImageUrl: 'https://images.unsplash.com/hero-1?w=1200',
    coverImageAlt: 'Hero alt',
    pinterestImageUrl: 'https://images.unsplash.com/pin-1?w=800',
    categorySlug: 'free-resources',
    subcategorySlug: 'free-fonts',
    tags: [],
    authorId: 'u1',
    authorName: 'Editor',
    status: 'published' as const,
    isFeatured: false,
    isEditorPick: false,
    readingTimeMinutes: 5,
    seoTitle: '',
    seoDescription: '',
    publishedAt: '2026-06-01T00:00:00.000Z',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  };

  const merged = mergeApprovedSupportingMedia(article, [
    {
      id: 'm-pin',
      articleId: 'art-1',
      slot: 'pinterest',
      unsplashPhotoId: 'pin-1',
      imageUrl: 'https://images.unsplash.com/pin-1',
      downloadLocation: '',
      photographerName: 'Pin Photog',
      photographerUrl: 'https://unsplash.com/@pin',
      unsplashPhotoUrl: 'https://unsplash.com/photos/pin-1',
      altText: 'Vertical pin image',
      width: 1000,
      height: 1500,
      aspectRatio: '2:3',
      approvalStatus: 'approved',
      downloadTriggered: true,
      createdBy: 'admin',
      createdAt: '2026-06-01T00:00:00Z',
      updatedAt: '',
    },
    {
      id: 'm-sup-1',
      articleId: 'art-1',
      slot: 'supporting',
      unsplashPhotoId: 'sup-1',
      imageUrl: 'https://images.unsplash.com/sup-1',
      downloadLocation: '',
      photographerName: 'Photog One',
      photographerUrl: 'https://unsplash.com/@one',
      unsplashPhotoUrl: 'https://unsplash.com/photos/sup-1',
      altText: 'Printed book page close-up',
      width: 1600,
      height: 1067,
      aspectRatio: '4:3',
      approvalStatus: 'approved',
      downloadTriggered: true,
      createdBy: 'admin',
      createdAt: '2026-06-01T00:00:01Z',
      updatedAt: '',
    },
    {
      id: 'm-sup-2',
      articleId: 'art-1',
      slot: 'supporting',
      unsplashPhotoId: 'sup-2',
      imageUrl: 'https://images.unsplash.com/sup-2',
      downloadLocation: '',
      photographerName: 'Photog Two',
      photographerUrl: 'https://unsplash.com/@two',
      unsplashPhotoUrl: 'https://unsplash.com/photos/sup-2',
      altText: 'Typography grid sketchbook on desk',
      width: 1600,
      height: 1067,
      aspectRatio: '4:3',
      approvalStatus: 'approved',
      downloadTriggered: true,
      createdBy: 'admin',
      createdAt: '2026-06-01T00:00:02Z',
      updatedAt: '',
    },
  ]);

  assert.equal(merged.length, 2);
  assert.ok(merged.every((m) => !m.url.includes('pin-1')));

  const html =
    '<p>Intro paragraph.</p><h2 id="s1">Section 1</h2><p>Body 1</p><h2 id="s2">Section 2</h2><p>Body 2</p><h2 id="s3">Section 3</h2><p>Body 3</p><h2 id="s4">Section 4</h2><p>Body 4</p>';
  const planned = planInlineSupportingPlates(html, merged, [
    article.coverImageUrl,
    article.pinterestImageUrl,
  ]);
  assert.equal(planned.introHtml, '<p>Intro paragraph.</p>');
  assert.equal(planned.sections.length, 4);
  assert.equal(planned.remainingImages.length, 0);
  const placed = planned.sections.filter((s) => s.plate !== null).map((s) => s.plate?.url);
  assert.deepEqual(placed, ['https://images.unsplash.com/sup-1', 'https://images.unsplash.com/sup-2']);
});

test('normalizeCategoryDescription rewrites legacy exaggerated/internal category copy cleanly', async () => {
  const { normalizeCategoryDescription } = await import('./categoriesTaxonomy.ts');
  const legacy = normalizeCategoryDescription(
    'Carefully vetted open-license fonts, studio mockups, clean SVG assets, and practical templates for everyday craft.',
  );
  assert.ok(!/vetted/i.test(legacy));
  const hw = normalizeCategoryDescription(
    'Tactile hardware reviews and workspace recommendations covering pen displays, cameras, audio, and studio ergonomics.',
  );
  assert.ok(!/tactile hardware reviews/i.test(hw));
});

test('SEO helpers emit og:image, width/height/alt, and twitter:image across public pages and size Unsplash hero images to 1200x630', async () => {
  const { renderSeoHeadTags } = await import('./seo.ts');
  const baseUrl = 'https://folio-form.pages.dev';

  const homeMeta = resolvePageSeoMeta({ kind: 'home' }, DEFAULT_SITE_CONFIG, [], [], []);
  const homeHead = renderSeoHeadTags(homeMeta, baseUrl, null);
  assert.ok(homeHead.includes('<meta property="og:image" content="https://folio-form.pages.dev/og-default.jpg" />'));
  assert.ok(homeHead.includes('<meta property="og:image:width" content="1200" />'));
  assert.ok(homeHead.includes('<meta property="og:image:height" content="630" />'));
  assert.ok(homeHead.includes('<meta property="og:image:alt" content="'));
  assert.ok(homeHead.includes('<meta name="twitter:image" content="https://folio-form.pages.dev/og-default.jpg" />'));

  const articleWithHero = {
    id: 'art-og-1',
    title: 'Design Tools Guide',
    slug: 'design-tools-guide',
    subtitle: '',
    excerpt: 'Summary',
    bodyHtml: '<p>Body</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?ixid=M3wx&ixlib=rb-4.1.0&auto=format&fit=crop&q=80&w=1400&ar=16%3A9',
    coverImageAlt: 'Laptop on top of brown table',
    categorySlug: 'design-tools',
    subcategorySlug: null,
    tags: [],
    authorId: 'u1',
    authorName: 'Editor',
    status: 'published' as const,
    isFeatured: false,
    isEditorPick: false,
    readingTimeMinutes: 4,
    seoTitle: '',
    seoDescription: '',
    publishedAt: '2026-12-01T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const articleMeta = resolvePageSeoMeta(
    { kind: 'article', slug: 'design-tools-guide' },
    DEFAULT_SITE_CONFIG,
    [articleWithHero],
    [],
    [],
  );
  const articleHead = renderSeoHeadTags(articleMeta, baseUrl, null);
  assert.ok(articleMeta.ogImage?.includes('auto=format'));
  assert.ok(articleMeta.ogImage?.includes('fit=crop'));
  assert.ok(articleMeta.ogImage?.includes('w=1200'));
  assert.ok(articleMeta.ogImage?.includes('h=630'));
  assert.ok(!articleMeta.ogImage?.includes('ar=16%3A9'));
  const { escapeAttr } = await import('./sanitize.ts');
  assert.ok(articleHead.includes(`<meta property="og:image:width" content="1200" />`));
  assert.ok(articleHead.includes(`<meta property="og:image:height" content="630" />`));
  assert.ok(articleHead.includes(`<meta property="og:image:alt" content="Laptop on top of brown table" />`));
  assert.ok(articleHead.includes(`<meta name="twitter:image" content="${escapeAttr(articleMeta.ogImage || '')}" />`));

  const articleNoHeroMeta = resolvePageSeoMeta(
    { kind: 'article', slug: 'no-hero' },
    DEFAULT_SITE_CONFIG,
    [{ ...articleWithHero, id: 'art-og-2', slug: 'no-hero', coverImageUrl: '', coverImageAlt: '' }],
    [],
    [],
  );
  const noHeroHead = renderSeoHeadTags(articleNoHeroMeta, baseUrl, null);
  assert.ok(noHeroHead.includes('<meta property="og:image" content="https://folio-form.pages.dev/og-default.jpg" />'));
});

test('HTML entry templates place GTM-MGVJLJ2C immediately after <head>, defer public third-party scripts until interactive, and analytics avoids injecting a second Google tag', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const { initializeAnalyticsIfPermitted } = await import('./analytics.ts');

  const spaHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');
  const spaHead = spaHtml.match(/<head>\s*([\s\S]*?)<\/head>/i)?.[1].trimStart() || '';
  assert.ok(
    spaHead.startsWith('<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-MGVJLJ2C"></script>'),
    'index.html must place GTM-MGVJLJ2C immediately after <head>',
  );
  assert.equal((spaHtml.match(/googletagmanager\.com/g) || []).length, 1);

  const pubHtml = readFileSync(resolve(process.cwd(), 'index.public.html'), 'utf-8');
  const pubHead = pubHtml.match(/<head>\s*([\s\S]*?)<\/head>/i)?.[1].trimStart() || '';
  assert.ok(pubHead.startsWith('<script>'), 'index.public.html must start <head> with the GTM bootstrap & deferred loader script');
  assert.ok(
    pubHead.includes('https://www.googletagmanager.com/gtm.js?id=GTM-MGVJLJ2C'),
    'index.public.html must load GTM-MGVJLJ2C in the head bootstrap loader',
  );
  assert.ok(pubHead.includes("gtag('js', new Date());"), 'index.public.html must include gtag bootstrap');
  assert.ok(pubHead.includes('__ffOnInteractiveThirdParty'), 'index.public.html must expose interactive deferral queue');
  assert.equal((pubHtml.match(/googletagmanager\.com/g) || []).length, 1);
  assert.ok(
    !pubHtml.includes('<script async src="https://www.googletagmanager.com'),
    'index.public.html must not block first paint with an upfront GTM tag',
  );
  assert.ok(
    !pubHtml.includes('<script data-cfasync="false" src="https://bauval.org'),
    'index.public.html must defer bauval.org social bar until interactive',
  );

  // Verify analytics initializer does not inject a second script when a Google tag is already present
  const appended: Array<{ id?: string; src?: string }> = [];
  const origWindow = (globalThis as { window?: unknown }).window;
  const origDocument = (globalThis as { document?: unknown }).document;
  try {
    const fakeGtagCalls: unknown[][] = [];
    const fakeGtag = (...args: unknown[]) => {
      fakeGtagCalls.push(args);
    };
    (globalThis as unknown as { window: Record<string, unknown> }).window = {
      location: { pathname: '/' },
      localStorage: { getItem: () => 'granted' },
      dataLayer: [],
      gtag: fakeGtag,
    };
    (globalThis as unknown as { document: Record<string, unknown> }).document = {
      querySelector: (sel: string) => (sel.includes('googletagmanager.com') ? {} : null),
      getElementById: () => null,
      createElement: () => ({}),
      head: {
        appendChild: (node: { id?: string; src?: string }) => appended.push(node),
      },
    };
    const initialized = initializeAnalyticsIfPermitted({
      id: 'global',
      brandName: 'Folio & Form',
      tagline: '',
      description: '',
      accentColor: '#1B3B6F',
      editorialEmail: '',
      heroHeadline: '',
      heroSubheadline: '',
      gaMeasurementId: 'G-TEST9988',
      analyticsConsentRequired: true,
      updatedAt: '',
    });
    assert.equal(initialized, true);
    assert.equal(appended.length, 0);
    assert.equal(fakeGtagCalls.length, 1);
    assert.equal(fakeGtagCalls[0][0], 'config');
    assert.equal(fakeGtagCalls[0][1], 'G-TEST9988');
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
    (globalThis as { document?: unknown }).document = origDocument;
  }
});

test('publicAffiliates projection exports only the 9 sanitized fields, blocks unapproved/http/placeholder items, maps for build:public, and renders rel="sponsored noopener noreferrer" with disclosure', async () => {
  const { toPublicAffiliateProjection, isValidRealHttpsAffiliateUrl } = await import('./editorial.ts');
  const { mapPublicAffiliateDoc } = await import('./firestorePublic.ts');
  const { sanitizePublicStaticPayload } = await import('./staticSiteGenerator.ts');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ArticleDetailPage } = await import('../pages/ArticleDetailPage.tsx');

  // Strict real https validation
  assert.equal(isValidRealHttpsAffiliateUrl('https://partner.envato.com/folio'), true);
  assert.equal(isValidRealHttpsAffiliateUrl('http://partner.envato.com/folio'), false);
  assert.equal(isValidRealHttpsAffiliateUrl('https://example.com/aff'), false);
  assert.equal(isValidRealHttpsAffiliateUrl('https://adobe.com/[INSERT_LINK]'), false);
  assert.equal(isValidRealHttpsAffiliateUrl(''), false);

  // Unapproved affiliate must produce null projection
  assert.equal(
    toPublicAffiliateProjection(
      {
        id: 'aff-pending',
        platform: 'Envato',
        merchantName: 'Envato',
        productName: 'Envato Elements',
        productCategory: 'Assets',
        standardUrl: 'https://elements.envato.com',
        affiliateUrl: 'https://1.envato.market/folio',
        description: 'Unlimited design templates',
        ctaText: 'Explore Elements',
        placement: 'in-article',
        disclosureText: 'Affiliate partner link.',
        approvalStatus: 'pending',
        lastVerifiedDate: '2026-12-01',
        notes: 'INTERNAL PARTNER COMMISSION TERMS',
      },
      ['art-1'],
    ),
    null,
  );

  // Approved affiliate projection contains strictly the 9 allowed fields
  const projection = toPublicAffiliateProjection(
    {
      id: 'aff-approved',
      platform: 'Envato',
      merchantName: 'Envato',
      productName: 'Envato Elements',
      productCategory: 'Assets',
      standardUrl: 'https://elements.envato.com',
      affiliateUrl: 'https://1.envato.market/folio',
      description: 'Unlimited fonts and templates.',
      ctaText: 'Explore Elements',
      placement: 'in-article',
      disclosureText: 'Partner disclosure: we may earn a commission.',
      approvalStatus: 'approved',
      lastVerifiedDate: '2026-12-01',
      notes: 'PRIVATE NOTES MUST NOT LEAK',
    },
    ['art-pub-1', 'art-pub-1', 'bad/id'],
  );
  assert.ok(projection !== null);
  assert.deepEqual(Object.keys(projection).sort(), [
    'affiliateUrl',
    'ctaText',
    'description',
    'disclosure',
    'linkedArticleIds',
    'merchant',
    'placement',
    'platform',
    'productName',
  ]);
  assert.deepEqual(projection.linkedArticleIds, ['art-pub-1']);
  assert.equal('notes' in projection, false);

  // mapPublicAffiliateDoc maps valid publicAffiliates docs and rejects invalid/http/unapproved
  const mappedValid = mapPublicAffiliateDoc('aff-approved', projection);
  assert.ok(mappedValid !== null);
  assert.equal(mappedValid.merchantName, 'Envato');
  assert.equal(mappedValid.disclosureText, 'Partner disclosure: we may earn a commission.');
  assert.deepEqual(mappedValid.linkedArticleIds, ['art-pub-1']);

  assert.equal(
    mapPublicAffiliateDoc('aff-http', { ...projection, affiliateUrl: 'http://1.envato.market/folio' }),
    null,
  );
  assert.equal(
    mapPublicAffiliateDoc('aff-unapproved', { ...projection, approvalStatus: 'paused' }),
    null,
  );

  // sanitizePublicStaticPayload strips invalid/unapproved entries
  const sanitized = sanitizePublicStaticPayload({
    configured: true,
    databaseStatus: 'connected',
    siteSettings: null,
    categories: flattenTaxonomyToCategoryRecords(),
    articles: [
      {
        id: 'art-pub-1',
        title: 'Best Free Fonts',
        slug: 'best-free-fonts',
        subtitle: '',
        excerpt: 'Curated typography guide.',
        bodyHtml: '<h2>Typography</h2><p>Read more about open fonts.</p>',
        coverImageUrl: 'https://images.unsplash.com/photo-1?w=1200',
        coverImageAlt: 'Editorial book page',
        categorySlug: 'free-resources',
        subcategorySlug: 'free-fonts',
        tags: ['fonts'],
        authorId: 'u1',
        authorName: 'Editorial Desk',
        status: 'published',
        isFeatured: false,
        isEditorPick: false,
        readingTimeMinutes: 3,
        seoTitle: 'Best Free Fonts',
        seoDescription: 'Curated typography guide.',
        affiliateIds: ['aff-approved'],
        publishedAt: '2026-12-01T00:00:00.000Z',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    resources: [],
    approvedAffiliates: [
      mappedValid,
      {
        ...mappedValid,
        id: 'aff-bad-url',
        affiliateUrl: 'http://insecure.example.org/link',
      },
    ],
  });

  assert.equal(sanitized.approvedAffiliates?.length, 1);
  assert.equal(sanitized.approvedAffiliates?.[0]?.id, 'aff-approved');

  // ArticleDetailPage SSR renders approved affiliate card with rel="sponsored noopener noreferrer" and disclosure
  const html = renderToStaticMarkup(
    React.createElement(ArticleDetailPage, {
      slug: 'best-free-fonts',
      payload: sanitized,
      onNavigate: () => {},
    }),
  );
  assert.ok(html.includes('href="https://1.envato.market/folio"'));
  assert.ok(html.includes('rel="sponsored noopener noreferrer"'));
  assert.ok(html.includes('Partner disclosure: we may earn a commission.'));
  assert.ok(!html.includes('insecure.example.org'));
});

test('Public SEO & UI audit fixes: home title, hero preload, generic alt normalization, heading hierarchy, single TOC, and empty nav hiding', async () => {
  const { renderSeoHeadTags } = await import('./seo.ts');
  const { buildPublicNavSummary, normalizePublicImageAlt } = await import('./editorial.ts');
  const { planStaticPublicRoutes } = await import('./staticSiteGenerator.ts');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SiteHeader } = await import('../components/SiteHeader.tsx');
  const { SiteFooter } = await import('../components/SiteFooter.tsx');
  const { HomePage } = await import('../pages/HomePage.tsx');
  const { BlogListPage } = await import('../pages/BlogListPage.tsx');
  const { ArticleDetailPage } = await import('../pages/ArticleDetailPage.tsx');

  // 1. Home title & hero preload fetchpriority="high"
  const homeMeta = resolvePageSeoMeta({ kind: 'home' }, DEFAULT_SITE_CONFIG, [], [], []);
  assert.equal(homeMeta.title, 'Folio & Form: Design Resources, Tools & Tutorials');
  const homeHead = renderSeoHeadTags(homeMeta, 'https://folio-form.pages.dev', null);
  assert.ok(homeHead.includes('rel="preload" as="image"'));
  assert.ok(homeHead.includes('fetchpriority="high"'));
  assert.ok(homeHead.includes('editorial_studio_hero_1794931012686.webp'));

  // 2. Single-word generic alt normalization
  assert.equal(normalizePublicImageAlt('text'), 'Creative design workspace');
  assert.equal(normalizePublicImageAlt('image', 'Graphic designer color palette'), 'Graphic designer color palette');
  assert.equal(normalizePublicImageAlt('Open notebook on studio desk'), 'Open notebook on studio desk');

  // 3. Empty-department & empty-resource navigation filtering
  const categories = flattenTaxonomyToCategoryRecords();
  const payload = {
    configured: true,
    databaseStatus: 'connected' as const,
    siteSettings: null,
    categories,
    articles: [
      {
        id: 'a-font',
        title: '25 Free Fonts',
        slug: '25-free-fonts',
        subtitle: '',
        excerpt: 'Curated typography picks.',
        bodyHtml: '<h2>Serif Typefaces</h2><p>Read <a href="/blog/next-guide">next guide</a>.</p><h2>Sans Typefaces</h2><p>Body text.</p>',
        coverImageUrl: 'https://images.unsplash.com/photo-1?w=1200',
        coverImageAlt: 'Open editorial book on wooden table',
        supportingImages: [
          {
            url: 'https://images.unsplash.com/photo-2?w=1000',
            alt: 'text',
          },
        ],
        categorySlug: 'free-resources' as const,
        subcategorySlug: 'free-fonts',
        tags: ['fonts'],
        authorId: 'u1',
        authorName: 'Editorial Desk',
        status: 'published' as const,
        isFeatured: true,
        isEditorPick: false,
        readingTimeMinutes: 4,
        seoTitle: '',
        seoDescription: '',
        publishedAt: '2026-12-01T00:00:00.000Z',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    resources: [],
    approvedAffiliates: [],
  };

  const navSummary = buildPublicNavSummary(payload);
  assert.deepEqual(navSummary.populatedCategorySlugs, ['free-resources']);
  assert.equal(navSummary.hasPublishedResources, false);

  const headerHtml = renderToStaticMarkup(
    React.createElement(SiteHeader, {
      site: DEFAULT_SITE_CONFIG,
      currentPath: '/',
      navSummary,
      onNavigate: () => {},
    }),
  );
  assert.ok(!headerHtml.includes('Premium Picks'));
  assert.ok(!headerHtml.includes('/premium-resources/'));
  assert.ok(headerHtml.includes('Latest'));
  assert.ok(headerHtml.includes('/free-resources/'));
  assert.ok(!headerHtml.includes('/inspiration/'));

  const footerHtml = renderToStaticMarkup(
    React.createElement(SiteFooter, {
      site: DEFAULT_SITE_CONFIG,
      navSummary,
      onNavigate: () => {},
    }),
  );
  assert.ok(!footerHtml.includes('Resource Library'));
  assert.ok(!footerHtml.includes('/resources/'));
  assert.ok(!footerHtml.includes('/creator-tools/'));

  const homeHtml = renderToStaticMarkup(
    React.createElement(HomePage, {
      site: DEFAULT_SITE_CONFIG,
      payload,
      onNavigate: () => {},
    }),
  );
  assert.ok(homeHtml.includes('Free Resources'));
  assert.ok(!homeHtml.includes('Premium Resources'));
  assert.ok(!homeHtml.includes('Creator Tools'));

  // Empty pages stay reachable in planStaticPublicRoutes with noindex, follow
  const plannedPaths = planStaticPublicRoutes(payload).map((r) => r.path);
  assert.ok(plannedPaths.includes('/premium-resources/'));
  assert.ok(plannedPaths.includes('/creator-tools/'));
  assert.ok(plannedPaths.includes('/resources/'));

  // 4. /blog heading hierarchy: <h1> followed by <h2> cards, zero <h3> before <h2>
  const blogHtml = renderToStaticMarkup(
    React.createElement(BlogListPage, {
      payload,
      currentPage: 1,
      paginationMode: 'path',
      onNavigate: () => {},
    }),
  );
  const headingTags = Array.from(blogHtml.matchAll(/<(h[1-6])\b/gi)).map((m) => m[1].toLowerCase());
  assert.equal(headingTags[0], 'h1');
  assert.equal(headingTags[1], 'h2');

  // 5. ArticleDetailPage renders TOC nav ONLY ONCE, fixes "text" alt, normalizes body link trailing slash, and hides "Open Resource Library"
  const articleHtml = renderToStaticMarkup(
    React.createElement(ArticleDetailPage, {
      slug: '25-free-fonts',
      payload,
      onNavigate: () => {},
    }),
  );
  assert.equal((articleHtml.match(/aria-label="Table of contents"/g) || []).length, 1);
  assert.ok(articleHtml.includes('alt="Creative design workspace"'));
  assert.ok(!articleHtml.includes('alt="text"'));
  assert.ok(articleHtml.includes('href="/blog/next-guide/"'));
  assert.ok(!articleHtml.includes('Open Resource Library'));
});

test('Public copy & deduplication fixes: AI-generated Plate labels, HomePage highlight thresholds, consecutive Roman numerals, truthful descriptions, and Editorial Independence text', async () => {
  const { normalizeCategoryDescription } = await import('./categoriesTaxonomy.ts');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { HomePage } = await import('../pages/HomePage.tsx');
  const { CategoryPage } = await import('../pages/CategoryPage.tsx');

  // 1. Plate 01, 02, 03 accurately labeled as AI-generated illustrations with no real-studio/light/calibration claims
  for (const plate of [
    DEFAULT_SITE_CONFIG.plates.heroStudio,
    DEFAULT_SITE_CONFIG.plates.printSpecimens,
    DEFAULT_SITE_CONFIG.plates.creatorDesk,
  ]) {
    assert.ok(plate.alt.includes('AI-generated illustration'));
    assert.ok(plate.caption.includes('AI-generated illustration'));
    assert.ok(!/natural morning light|calibrated/i.test(plate.alt));
    assert.ok(!/natural morning light|calibrated/i.test(plate.caption));
  }

  // 2. Normalized category descriptions replace unpublished-content promises cleanly
  assert.ok(!/pen displays, cameras, audio/i.test(normalizeCategoryDescription(
    'Guides and workspace recommendations covering pen displays, cameras, audio, and studio ergonomics.',
  )));
  assert.ok(!/print pre-press/i.test(normalizeCategoryDescription(
    'Grids, kerning, print pre-press, and editorial hierarchy.',
  )));
  assert.ok(!/pricing retainers/i.test(normalizeCategoryDescription(
    'Pricing retainers, licensing art, and studio operations.',
  )));

  const makeArticle = (
    id: string,
    title: string,
    categorySlug: 'inspiration' | 'free-resources' | 'design-tools' | 'tutorials-guides',
    subcategorySlug: string,
    publishedAt: string,
  ) => ({
    id,
    title,
    slug: id,
    subtitle: '',
    excerpt: `${title} summary`,
    bodyHtml: '<h2>Overview</h2><p>Practical craft guide.</p>',
    coverImageUrl: 'https://images.unsplash.com/photo-1?w=1200',
    coverImageAlt: 'Design workspace desk',
    categorySlug,
    subcategorySlug,
    tags: ['design'],
    authorId: 'u1',
    authorName: 'Editorial Desk',
    status: 'published' as const,
    isFeatured: false,
    isEditorPick: false,
    readingTimeMinutes: 4,
    seoTitle: '',
    seoDescription: '',
    publishedAt,
    createdAt: publishedAt,
    updatedAt: publishedAt,
  });

  // 3. With 5 articles across 4 populated departments, all 5 are in Featured + Latest -> Highlights sections stay hidden, numerals are I..IV
  const fiveArticlesPayload = {
    configured: true,
    databaseStatus: 'connected' as const,
    siteSettings: null,
    categories: flattenTaxonomyToCategoryRecords(),
    articles: [
      makeArticle('a1', 'Best Free Design Software', 'design-tools', 'graphic-design-software', '2026-12-05T00:00:00Z'),
      makeArticle('a2', '20 Hand-Drawn Logo Ideas', 'inspiration', 'logo-design-ideas', '2026-12-04T00:00:00Z'),
      makeArticle('a3', 'Designer Portfolio Guide', 'tutorials-guides', 'creative-business-guides', '2026-12-03T00:00:00Z'),
      makeArticle('a4', 'How to Pair Fonts', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-02T00:00:00Z'),
      makeArticle('a5', '25 Free Fonts', 'free-resources', 'free-fonts', '2026-12-01T00:00:00Z'),
    ],
    resources: [],
    approvedAffiliates: [],
  };

  const home5 = renderToStaticMarkup(
    React.createElement(HomePage, {
      site: DEFAULT_SITE_CONFIG,
      payload: fiveArticlesPayload,
      onNavigate: () => {},
    }),
  );

  assert.ok(!home5.includes('Design Inspiration Highlights'));
  assert.ok(!home5.includes('Design &amp; Creator Tool Recommendations'));
  assert.ok(home5.includes('Department I ·'));
  assert.ok(home5.includes('Department II ·'));
  assert.ok(home5.includes('Department III ·'));
  assert.ok(home5.includes('Department IV ·'));
  assert.ok(!home5.includes('Department V ·'));
  assert.ok(!home5.includes('Department VI ·'));
  assert.ok(!/Pricing licensing rights|print pre-press|pen displays, cameras, audio/i.test(home5));
  assert.ok(
    home5.includes(
      'Every typeface, software tool and resource we feature is chosen for practical use, with licensing notes where relevant and transparent affiliate disclosure.',
    ),
  );

  const catDesignToolsHtml = renderToStaticMarkup(
    React.createElement(CategoryPage, {
      categorySlug: 'design-tools',
      payload: fiveArticlesPayload,
      onNavigate: () => {},
    }),
  );
  assert.ok(catDesignToolsHtml.includes('Department III · Software &amp; Platforms'));

  const catUnpopulatedHtml = renderToStaticMarkup(
    React.createElement(CategoryPage, {
      categorySlug: 'creator-tools',
      payload: fiveArticlesPayload,
      onNavigate: () => {},
    }),
  );
  assert.ok(catUnpopulatedHtml.includes('Editorial Department · Studio Hardware &amp; Gear'));

  // 4. When >= 2 non-duplicate articles remain in Inspiration and Design Tools beyond Featured + 6 Latest, Highlights sections appear
  const elevenArticlesPayload = {
    ...fiveArticlesPayload,
    articles: [
      makeArticle('top-1', 'Top Featured', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-11T00:00:00Z'),
      makeArticle('top-2', 'Latest 1', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-10T00:00:00Z'),
      makeArticle('top-3', 'Latest 2', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-09T00:00:00Z'),
      makeArticle('top-4', 'Latest 3', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-08T00:00:00Z'),
      makeArticle('top-5', 'Latest 4', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-07T00:00:00Z'),
      makeArticle('top-6', 'Latest 5', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-06T00:00:00Z'),
      makeArticle('top-7', 'Latest 6', 'tutorials-guides', 'graphic-design-tutorials', '2026-12-05T00:00:00Z'),
      makeArticle('extra-insp-1', 'Extra Inspiration 1', 'inspiration', 'logo-design-ideas', '2026-12-04T00:00:00Z'),
      makeArticle('extra-insp-2', 'Extra Inspiration 2', 'inspiration', 'logo-design-ideas', '2026-12-03T00:00:00Z'),
      makeArticle('extra-tool-1', 'Extra Tool 1', 'design-tools', 'graphic-design-software', '2026-12-02T00:00:00Z'),
      makeArticle('extra-tool-2', 'Extra Tool 2', 'design-tools', 'graphic-design-software', '2026-12-01T00:00:00Z'),
    ],
  };

  const home11 = renderToStaticMarkup(
    React.createElement(HomePage, {
      site: DEFAULT_SITE_CONFIG,
      payload: elevenArticlesPayload,
      onNavigate: () => {},
    }),
  );
  assert.ok(home11.includes('Design Inspiration Highlights'));
  assert.ok(home11.includes('Design &amp; Creator Tool Recommendations'));
});

test('SiteFooter and AboutPage render editorialEmail as plain text with mailto link only when configured', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SiteFooter } = await import('../components/SiteFooter.tsx');
  const { AboutPage } = await import('../pages/EditorialInfoPages.tsx');

  const withEmailSite = {
    ...DEFAULT_SITE_CONFIG,
    editorialEmail: 'support.folioform@gmail.com',
  };

  const footerWithEmail = renderToStaticMarkup(
    React.createElement(SiteFooter, {
      site: withEmailSite,
      onNavigate: () => {},
    }),
  );
  assert.ok(footerWithEmail.includes('href="mailto:support.folioform@gmail.com"'));
  assert.ok(footerWithEmail.includes('>support.folioform@gmail.com</a>'));
  assert.ok(footerWithEmail.includes('Correspondence'));

  const aboutWithEmail = renderToStaticMarkup(
    React.createElement(AboutPage, {
      site: withEmailSite,
      onNavigate: () => {},
    }),
  );
  assert.ok(aboutWithEmail.includes('href="mailto:support.folioform@gmail.com"'));
  assert.ok(aboutWithEmail.includes('>support.folioform@gmail.com</a>'));
  assert.ok(aboutWithEmail.includes('Editorial Contact'));

  for (const emptyEmail of ['', '   ']) {
    const withoutEmailSite = {
      ...DEFAULT_SITE_CONFIG,
      editorialEmail: emptyEmail,
    };

    const footerEmpty = renderToStaticMarkup(
      React.createElement(SiteFooter, {
        site: withoutEmailSite,
        onNavigate: () => {},
      }),
    );
    assert.ok(!footerEmpty.includes('mailto:'));
    assert.ok(!footerEmpty.includes('Correspondence'));

    const aboutEmpty = renderToStaticMarkup(
      React.createElement(AboutPage, {
        site: withoutEmailSite,
        onNavigate: () => {},
      }),
    );
    assert.ok(!aboutEmpty.includes('mailto:'));
    assert.ok(!aboutEmpty.includes('Editorial Contact'));
  }
});

test('SEO head emits exact Pinterest p:domain_verify meta tag on home page only when token is saved', async () => {
  const { renderSeoHeadTags } = await import('./seo.ts');
  const { mapSiteSettingsDoc } = await import('./firestorePublic.ts');

  const mappedSettings = mapSiteSettingsDoc('global', {
    brandName: 'Folio & Form',
    tagline: 'Independent Publication',
    description: 'Desc',
    accentColor: '#1B3B6F',
    editorialEmail: '',
    heroHeadline: 'Hero',
    heroSubheadline: 'Sub',
    pinterestDomainVerify: 'f7f661f246a753114ef1aa8632722bed',
  });
  assert.equal(mappedSettings.pinterestDomainVerify, 'f7f661f246a753114ef1aa8632722bed');

  const homeMeta = resolvePageSeoMeta(
    { kind: 'home' },
    DEFAULT_SITE_CONFIG,
    [],
    [],
    [],
    mappedSettings,
  );
  const homeHead = renderSeoHeadTags(homeMeta, 'https://folio-form.pages.dev', null);
  assert.ok(homeHead.includes('<meta name="p:domain_verify" content="f7f661f246a753114ef1aa8632722bed"/>'));

  const blogMeta = resolvePageSeoMeta(
    { kind: 'blog' },
    DEFAULT_SITE_CONFIG,
    [],
    [],
    [],
    mappedSettings,
  );
  const blogHead = renderSeoHeadTags(blogMeta, 'https://folio-form.pages.dev', null);
  assert.ok(!blogHead.includes('p:domain_verify'));

  for (const blankVal of ['', '   ']) {
    const emptyMeta = resolvePageSeoMeta(
      { kind: 'home' },
      DEFAULT_SITE_CONFIG,
      [],
      [],
      [],
      { ...mappedSettings, pinterestDomainVerify: blankVal },
    );
    const emptyHead = renderSeoHeadTags(emptyMeta, 'https://folio-form.pages.dev', null);
    assert.ok(!emptyHead.includes('p:domain_verify'));
  }
});



