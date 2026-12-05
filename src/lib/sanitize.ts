import { toTrailingSlashUrlPath } from './router.ts';

const ALLOWED_TAGS = new Set([
  'p',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'code',
  'pre',
  'a',
  'figure',
  'figcaption',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'details',
  'summary',
  'br',
  'hr',
]);

export function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

export function sanitizePlainText(input: string, maxLength = 500): string {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeRichHtml(html: string): string {
  if (!html) return '';

  // Remove dangerous executable blocks completely
  let cleaned = html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Strip disallowed tags while keeping safe inner text, and filter attributes on allowed tags
  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (match, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (match.startsWith('</')) {
      return `</${tag}>`;
    }

    if (tag === 'a') {
      const hrefMatch = rawAttrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const targetMatch = rawAttrs.match(/target\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const relMatch = rawAttrs.match(/rel\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const rawHref = (hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '').trim();
      const normalizedHref =
        isSafeUrl(rawHref) && rawHref.startsWith('/') && !rawHref.startsWith('//')
          ? toTrailingSlashUrlPath(rawHref)
          : rawHref;
      const safeHref = isSafeUrl(normalizedHref) ? escapeAttr(normalizedHref) : '#';
      const isBlank = (targetMatch?.[1] || targetMatch?.[2] || '').toLowerCase() === '_blank';
      const rawRel = (relMatch?.[1] || relMatch?.[2] || '').toLowerCase();
      const hasSponsored = rawRel.includes('sponsored');
      const relValue = hasSponsored ? 'sponsored noopener noreferrer' : 'noopener noreferrer';
      return isBlank
        ? `<a href="${safeHref}" target="_blank" rel="${relValue}">`
        : `<a href="${safeHref}" rel="${relValue}">`;
    }

    if (tag === 'img') {
      const srcMatch = rawAttrs.match(/src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const altMatch = rawAttrs.match(/alt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const widthMatch = rawAttrs.match(/\bwidth\s*=\s*(?:"(\d{1,5})"|'(\d{1,5})'|(\d{1,5}))/i);
      const heightMatch = rawAttrs.match(/\bheight\s*=\s*(?:"(\d{1,5})"|'(\d{1,5})'|(\d{1,5}))/i);
      const rawSrc = (srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || '').trim();
      const safeAlt = escapeAttr(altMatch?.[1] || altMatch?.[2] || '');
      if (!isSafeUrl(rawSrc)) {
        return '';
      }
      const wVal = widthMatch?.[1] || widthMatch?.[2] || widthMatch?.[3];
      const hVal = heightMatch?.[1] || heightMatch?.[2] || heightMatch?.[3];
      const dimAttrs =
        wVal && hVal ? ` width="${escapeAttr(wVal)}" height="${escapeAttr(hVal)}"` : '';
      return `<img src="${escapeAttr(rawSrc)}" alt="${safeAlt}"${dimAttrs} loading="lazy" decoding="async" referrerpolicy="no-referrer" />`;
    }

    if (tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const idMatch = rawAttrs.match(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawId = (idMatch?.[1] || idMatch?.[2] || idMatch?.[3] || '').trim();
      if (rawId && /^[a-zA-Z][a-zA-Z0-9_-]{0,119}$/.test(rawId)) {
        return `<${tag} id="${escapeAttr(rawId)}">`;
      }
      return `<${tag}>`;
    }

    return tag === 'br' || tag === 'hr' ? `<${tag} />` : `<${tag}>`;
  });

  return cleaned.trim();
}

export function isSafeUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('#') && /^#[a-zA-Z0-9_-]+$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function estimateReadingTimeMinutes(htmlOrText: string): number {
  const plain = htmlOrText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return 1;
  const words = plain.split(' ').length;
  return Math.max(1, Math.ceil(words / 220));
}
