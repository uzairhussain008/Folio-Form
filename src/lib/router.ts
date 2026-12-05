import type { CategoryRecord } from './contentTypes.ts';
import { findTaxonomyCategory, findTaxonomySubcategory } from './categoriesTaxonomy.ts';

export type MatchedRoute =
  | { kind: 'home' }
  | { kind: 'blog' }
  | { kind: 'article'; slug: string }
  | { kind: 'resources_index' }
  | { kind: 'category'; categorySlug: string }
  | { kind: 'subcategory'; categorySlug: string; subcategorySlug: string }
  | { kind: 'resource'; slug: string }
  | { kind: 'about' }
  | { kind: 'privacy' }
  | { kind: 'affiliate_disclosure' }
  | {
      kind: 'admin';
      section:
        | 'overview'
        | 'articles'
        | 'article_new'
        | 'article_edit'
        | 'categories'
        | 'resources'
        | 'affiliates'
        | 'media'
        | 'health'
        | 'seo'
        | 'settings';
      itemId?: string;
    }
  | { kind: 'not_found'; path: string };

export const MAIN_CATEGORY_SLUGS = new Set([
  'inspiration',
  'free-resources',
  'premium-resources',
  'design-tools',
  'creator-tools',
  'tutorials-guides',
]);

export function normalizePathname(rawUrl: string): string {
  const withoutQuery = rawUrl.split('?')[0].split('#')[0] || '/';
  if (withoutQuery === '/') return '/';
  return withoutQuery.replace(/\/+$/, '') || '/';
}

export function toTrailingSlashUrlPath(rawPath: string): string {
  const input = (rawPath || '').trim();
  if (!input) return '/';
  if (!input.startsWith('/') || input.startsWith('//')) return input;

  const hashIdx = input.indexOf('#');
  const beforeHash = hashIdx === -1 ? input : input.slice(0, hashIdx);
  const hashPart = hashIdx === -1 ? '' : input.slice(hashIdx);

  const qIdx = beforeHash.indexOf('?');
  const rawPathname = qIdx === -1 ? beforeHash : beforeHash.slice(0, qIdx);
  const queryPart = qIdx === -1 ? '' : beforeHash.slice(qIdx);

  const cleanedPath = rawPathname.replace(/\/+$/, '') || '/';
  const lastSegment = cleanedPath.split('/').pop() || '';
  const isFilePath = cleanedPath !== '/' && lastSegment.includes('.');
  const formattedPath =
    cleanedPath === '/' || isFilePath ? cleanedPath : `${cleanedPath}/`;

  return `${formattedPath}${queryPart}${hashPart}`;
}

export function parsePageNumberFromSearch(rawSearchOrUrl: string): number {
  try {
    const queryPart = rawSearchOrUrl.includes('?')
      ? rawSearchOrUrl.slice(rawSearchOrUrl.indexOf('?') + 1).split('#')[0]
      : rawSearchOrUrl.replace(/^\?/, '').split('#')[0];
    const params = new URLSearchParams(queryPart);
    const parsed = Number(params.get('page') || '1');
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 500) {
      return parsed;
    }
  } catch {
    // Fallback cleanly
  }
  return 1;
}

export function matchRoute(rawUrl: string, dynamicCategories: CategoryRecord[] = []): MatchedRoute {
  const pathname = normalizePathname(rawUrl);
  if (pathname === '/') return { kind: 'home' };
  if (pathname === '/blog') return { kind: 'blog' };
  if (pathname === '/resources') return { kind: 'resources_index' };
  if (pathname === '/about') return { kind: 'about' };
  if (pathname === '/privacy-policy') return { kind: 'privacy' };
  if (pathname === '/affiliate-disclosure') return { kind: 'affiliate_disclosure' };

  const segments = pathname.slice(1).split('/').filter(Boolean);

  if (segments[0] === 'admin') {
    if (segments.length === 1) return { kind: 'admin', section: 'overview' };
    if (segments[1] === 'articles') {
      if (segments.length === 2) return { kind: 'admin', section: 'articles' };
      if (segments[2] === 'new') return { kind: 'admin', section: 'article_new' };
      return { kind: 'admin', section: 'article_edit', itemId: segments[2] };
    }
    if (segments[1] === 'categories') return { kind: 'admin', section: 'categories' };
    if (segments[1] === 'resources') return { kind: 'admin', section: 'resources' };
    if (segments[1] === 'affiliates') return { kind: 'admin', section: 'affiliates' };
    if (segments[1] === 'media') return { kind: 'admin', section: 'media' };
    if (segments[1] === 'health') return { kind: 'admin', section: 'health' };
    if (segments[1] === 'seo') return { kind: 'admin', section: 'seo' };
    if (segments[1] === 'settings') return { kind: 'admin', section: 'settings' };
    return { kind: 'not_found', path: pathname };
  }

  if (segments[0] === 'blog' && segments.length === 2) {
    return { kind: 'article', slug: decodeURIComponent(segments[1]) };
  }

  if (segments[0] === 'resources' && segments.length === 2) {
    return { kind: 'resource', slug: decodeURIComponent(segments[1]) };
  }

  if (segments[0] === 'category' && segments.length === 2) {
    const catSlug = decodeURIComponent(segments[1]);
    if (isKnownMainCategory(catSlug, dynamicCategories)) {
      return { kind: 'category', categorySlug: catSlug };
    }
    return { kind: 'not_found', path: pathname };
  }

  if (segments.length === 1) {
    const catSlug = decodeURIComponent(segments[0]);
    if (isKnownMainCategory(catSlug, dynamicCategories)) {
      return { kind: 'category', categorySlug: catSlug };
    }
    return { kind: 'not_found', path: pathname };
  }

  if (segments.length === 2) {
    const catSlug = decodeURIComponent(segments[0]);
    const subSlug = decodeURIComponent(segments[1]);
    if (isKnownSubcategory(catSlug, subSlug, dynamicCategories)) {
      return { kind: 'subcategory', categorySlug: catSlug, subcategorySlug: subSlug };
    }
    return { kind: 'not_found', path: pathname };
  }

  return { kind: 'not_found', path: pathname };
}

function isKnownMainCategory(slug: string, dynamicCategories: CategoryRecord[]): boolean {
  if (MAIN_CATEGORY_SLUGS.has(slug) || Boolean(findTaxonomyCategory(slug))) {
    return true;
  }
  return dynamicCategories.some((c) => c.slug === slug && c.parentId === null);
}

function isKnownSubcategory(
  categorySlug: string,
  subcategorySlug: string,
  dynamicCategories: CategoryRecord[],
): boolean {
  if (findTaxonomySubcategory(categorySlug, subcategorySlug)) {
    return true;
  }
  return dynamicCategories.some((c) => c.slug === subcategorySlug && c.parentSlug === categorySlug);
}
