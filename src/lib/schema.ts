import type {
  ArticleRecord,
  CategoryRecord,
  PublicSitePayload,
  ResourceRecord,
} from './contentTypes.ts';
import type { SiteConfig } from '../config/site.ts';
import { toTrailingSlashUrlPath, type MatchedRoute } from './router.ts';
import { findTaxonomyCategory, findTaxonomySubcategory } from './categoriesTaxonomy.ts';
import { extractTocAndDecorateHtml, normalizePublicImageAlt } from './editorial.ts';
import { isSafeUrl } from './sanitize.ts';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export function buildBreadcrumbsForRoute(
  route: MatchedRoute,
  articles: ArticleRecord[] = [],
  resources: ResourceRecord[] = [],
  categories: CategoryRecord[] = [],
): BreadcrumbItem[] {
  const root: BreadcrumbItem = { name: 'Home', path: '/' };

  switch (route.kind) {
    case 'home':
    case 'admin':
    case 'not_found':
      return [];
    case 'blog':
      return [root, { name: 'Latest Articles', path: '/blog/' }];
    case 'resources_index':
      return [root, { name: 'Resource Library', path: '/resources/' }];
    case 'about':
      return [root, { name: 'About', path: '/about/' }];
    case 'privacy':
      return [root, { name: 'Privacy Policy', path: '/privacy-policy/' }];
    case 'affiliate_disclosure':
      return [root, { name: 'Affiliate Disclosure', path: '/affiliate-disclosure/' }];
    case 'category': {
      const dbCat = categories.find((c) => c.slug === route.categorySlug && c.parentId === null);
      const tax = findTaxonomyCategory(route.categorySlug);
      const name = dbCat?.name || tax?.name || route.categorySlug;
      return [root, { name, path: toTrailingSlashUrlPath(`/${route.categorySlug}`) }];
    }
    case 'subcategory': {
      const dbCat = categories.find((c) => c.slug === route.categorySlug && c.parentId === null);
      const dbSub = categories.find(
        (c) => c.slug === route.subcategorySlug && c.parentSlug === route.categorySlug,
      );
      const tax = findTaxonomySubcategory(route.categorySlug, route.subcategorySlug);
      const parentName = dbCat?.name || tax?.main.name || route.categorySlug;
      const subName = dbSub?.name || tax?.sub.name || route.subcategorySlug;
      return [
        root,
        { name: parentName, path: toTrailingSlashUrlPath(`/${route.categorySlug}`) },
        {
          name: subName,
          path: toTrailingSlashUrlPath(`/${route.categorySlug}/${route.subcategorySlug}`),
        },
      ];
    }
    case 'article': {
      const article = articles.find((a) => a.slug === route.slug && a.status === 'published');
      if (!article) return [root, { name: 'Latest Articles', path: '/blog/' }];
      const dbCat = categories.find((c) => c.slug === article.categorySlug && c.parentId === null);
      const tax = findTaxonomyCategory(article.categorySlug);
      const catName = dbCat?.name || tax?.name || article.categorySlug;
      const items: BreadcrumbItem[] = [
        root,
        { name: catName, path: toTrailingSlashUrlPath(`/${article.categorySlug}`) },
      ];
      if (article.subcategorySlug) {
        const dbSub = categories.find(
          (c) => c.slug === article.subcategorySlug && c.parentSlug === article.categorySlug,
        );
        const taxSub = findTaxonomySubcategory(article.categorySlug, article.subcategorySlug);
        const subName = dbSub?.name || taxSub?.sub.name || article.subcategorySlug;
        items.push({
          name: subName,
          path: toTrailingSlashUrlPath(`/${article.categorySlug}/${article.subcategorySlug}`),
        });
      }
      items.push({ name: article.title, path: toTrailingSlashUrlPath(`/blog/${article.slug}`) });
      return items;
    }
    case 'resource': {
      const resource = resources.find((r) => r.slug === route.slug && r.status === 'published');
      if (!resource) return [root, { name: 'Resource Library', path: '/resources/' }];
      return [
        root,
        { name: 'Resource Library', path: '/resources/' },
        { name: resource.title, path: toTrailingSlashUrlPath(`/resources/${resource.slug}`) },
      ];
    }
  }
}

export function buildJsonLdGraphForRoute(
  route: MatchedRoute,
  site: SiteConfig,
  payload: PublicSitePayload,
  baseUrl: string,
): Record<string, unknown> | null {
  if (route.kind === 'admin' || route.kind === 'not_found') {
    return null;
  }

  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
  const orgId = cleanBase ? `${cleanBase}/#organization` : '#organization';
  const websiteId = cleanBase ? `${cleanBase}/#website` : '#website';

  const orgNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': orgId,
    name: site.brandName,
    url: cleanBase ? `${cleanBase}/` : '/',
    description: site.description,
    ...(site.editorialEmail ? { email: site.editorialEmail } : {}),
  };

  const websiteNode: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': websiteId,
    name: site.brandName,
    url: cleanBase ? `${cleanBase}/` : '/',
    description: site.description,
    publisher: { '@id': orgId },
    inLanguage: 'en-US',
  };

  const graph: Array<Record<string, unknown>> = [orgNode, websiteNode];

  const breadcrumbs = buildBreadcrumbsForRoute(
    route,
    payload.articles,
    payload.resources,
    payload.categories,
  );
  if (breadcrumbs.length > 0) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: `${cleanBase}${crumb.path}`,
      })),
    });
  }

  if (route.kind === 'article') {
    const article = payload.articles.find(
      (a) => a.slug === route.slug && a.status === 'published',
    );
    if (!article) {
      return null;
    }

    const articleUrl = `${cleanBase}${toTrailingSlashUrlPath(`/blog/${article.slug}`)}`;
    const faqList = (article.faqItems || []).filter((f) => f.question && f.answer);

    const imageObject =
      article.coverImageUrl && isSafeUrl(article.coverImageUrl)
        ? {
            '@type': 'ImageObject',
            url: article.coverImageUrl,
            ...(article.coverImageWidth && article.coverImageWidth > 0
              ? { width: article.coverImageWidth }
              : {}),
            ...(article.coverImageHeight && article.coverImageHeight > 0
              ? { height: article.coverImageHeight }
              : {}),
            ...(article.coverImageAlt
              ? { caption: normalizePublicImageAlt(article.coverImageAlt) }
              : {}),
          }
        : undefined;

    const citations = (article.sourceReferences || [])
      .filter((s) => s.label && isSafeUrl(s.url))
      .map((s) => ({
        '@type': 'CreativeWork',
        name: s.label,
        url: s.url,
        ...(s.publisher ? { publisher: { '@type': 'Organization', name: s.publisher } } : {}),
      }));

    // Avoid emitting FAQPage twice: primary article node uses BlogPosting/Article/HowTo/Review,
    // and separate FAQPage node is emitted ONLY when FAQ Q&A entries exist.
    const primaryArticleType =
      article.schemaType === 'HowTo'
        ? 'HowTo'
        : article.schemaType === 'Review'
          ? 'Review'
          : 'BlogPosting';

    const keywords = Array.from(
      new Set([
        ...(article.focusKeyword ? [article.focusKeyword] : []),
        ...(article.secondaryKeywords || []),
        ...article.tags,
      ]),
    ).filter(Boolean);

    const authorNode: Record<string, unknown> = {
      '@type': 'Person',
      name: article.authorName,
      ...(article.authorProfile ? { description: article.authorProfile } : {}),
    };

    if (primaryArticleType === 'HowTo') {
      const { toc } = extractTocAndDecorateHtml(article.bodyHtml);
      const steps = toc
        .filter((h) => h.level === 2)
        .map((h, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          name: h.text,
          url: `${articleUrl}#${h.id}`,
        }));

      graph.push({
        '@type': 'HowTo',
        '@id': `${articleUrl}#howto`,
        name: article.seoTitle || article.title,
        description: article.seoDescription || article.excerpt,
        ...(imageObject ? { image: imageObject } : {}),
        ...(steps.length > 0 ? { step: steps } : {}),
      });
    }

    const blogPostNode: Record<string, unknown> = {
      '@type': primaryArticleType === 'Review' ? 'Article' : 'BlogPosting',
      '@id': `${articleUrl}#article`,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': articleUrl,
      },
      headline: article.seoTitle || article.title,
      description: article.seoDescription || article.excerpt,
      author: authorNode,
      publisher: { '@id': orgId },
      articleSection: article.categorySlug.replace(/-/g, ' '),
      inLanguage: 'en-US',
      ...(article.publishedAt ? { datePublished: article.publishedAt } : {}),
      ...(article.updatedAt || article.publishedAt
        ? { dateModified: article.updatedAt || article.publishedAt }
        : {}),
      ...(imageObject ? { image: imageObject } : {}),
      ...(keywords.length > 0 ? { keywords: keywords.join(', ') } : {}),
      ...(citations.length > 0 ? { citation: citations } : {}),
    };

    graph.push(blogPostNode);

    if (faqList.length > 0) {
      graph.push({
        '@type': 'FAQPage',
        '@id': `${articleUrl}#faq`,
        mainEntity: faqList.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      });
    }
  } else if (route.kind === 'resource') {
    const resource = payload.resources.find(
      (r) => r.slug === route.slug && r.status === 'published',
    );
    if (!resource) {
      return null;
    }

    const resUrl = `${cleanBase}${toTrailingSlashUrlPath(`/resources/${resource.slug}`)}`;
    graph.push({
      '@type': 'CreativeWork',
      '@id': `${resUrl}#resource`,
      name: resource.seoTitle || resource.title,
      description: resource.seoDescription || resource.summary,
      url: resUrl,
      isAccessibleForFree: resource.pricingTier === 'free',
      publisher: { '@id': orgId },
      ...(resource.coverImageUrl && isSafeUrl(resource.coverImageUrl)
        ? {
            image: {
              '@type': 'ImageObject',
              url: resource.coverImageUrl,
              ...(resource.coverImageAlt
                ? { caption: normalizePublicImageAlt(resource.coverImageAlt) }
                : {}),
            },
          }
        : {}),
      ...(resource.tags && resource.tags.length > 0
        ? { keywords: resource.tags.join(', ') }
        : {}),
    });
  } else if (
    route.kind === 'blog' ||
    route.kind === 'resources_index' ||
    route.kind === 'category' ||
    route.kind === 'subcategory'
  ) {
    const pagePath = toTrailingSlashUrlPath(
      route.kind === 'blog'
        ? '/blog'
        : route.kind === 'resources_index'
          ? '/resources'
          : route.kind === 'category'
            ? `/${route.categorySlug}`
            : `/${route.categorySlug}/${route.subcategorySlug}`,
    );

    graph.push({
      '@type': 'CollectionPage',
      '@id': `${cleanBase}${pagePath}#webpage`,
      url: `${cleanBase}${pagePath}`,
      isPartOf: { '@id': websiteId },
      inLanguage: 'en-US',
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
