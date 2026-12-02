export const UNSPLASH_UTM_APP_NAME = 'Folio and Form';

export function isUnsplashImageUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === 'images.unsplash.com' || parsed.hostname.endsWith('.unsplash.com');
  } catch {
    return false;
  }
}

export function addUnsplashUtmParams(rawUrl: string): string {
  if (!rawUrl) return `https://unsplash.com/?utm_source=${encodeURIComponent(UNSPLASH_UTM_APP_NAME)}&utm_medium=referral`;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === 'unsplash.com' || parsed.hostname.endsWith('.unsplash.com')) {
      parsed.searchParams.set('utm_source', UNSPLASH_UTM_APP_NAME);
      parsed.searchParams.set('utm_medium', 'referral');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function buildUnsplashImageUrl(
  rawUrl: string,
  options: {
    width: number;
    height?: number;
    aspectRatio?: '16:9' | '2:3' | '4:3';
    quality?: number;
  },
): string {
  if (!rawUrl || !isUnsplashImageUrl(rawUrl)) {
    return rawUrl;
  }
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.set('auto', 'format');
    parsed.searchParams.set('fit', 'crop');
    parsed.searchParams.set('q', String(options.quality ?? 80));
    parsed.searchParams.set('w', String(options.width));
    if (options.height) {
      parsed.searchParams.set('h', String(options.height));
      parsed.searchParams.delete('ar');
    } else if (options.aspectRatio) {
      parsed.searchParams.set('ar', options.aspectRatio);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function buildUnsplashSrcSet(
  rawUrl: string,
  options?: {
    widths?: number[];
    aspectRatio?: '16:9' | '2:3' | '4:3';
    quality?: number;
  },
): string | undefined {
  if (!rawUrl || !isUnsplashImageUrl(rawUrl)) {
    return undefined;
  }
  const widths = options?.widths || [480, 800, 1200, 1600];
  return widths
    .map(
      (w) =>
        `${buildUnsplashImageUrl(rawUrl, {
          width: w,
          aspectRatio: options?.aspectRatio,
          quality: options?.quality ?? 80,
        })} ${w}w`,
    )
    .join(', ');
}

export function computeAspectRatioLabel(width: number, height: number): string {
  if (!width || !height) return '16:9';
  const ratio = width / height;
  if (ratio >= 1.55) return '16:9';
  if (ratio <= 0.8) return '2:3';
  if (ratio >= 1.2) return '4:3';
  return '1:1';
}

export function normalizeUnsplashSearchQuery(topic: string, keywords: string[]): string {
  const cleanTopic = topic.trim();
  const cleanKeywords = keywords
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 4);
  const combined = [cleanTopic, ...cleanKeywords].filter(Boolean).join(' ');
  return combined.replace(/\s+/g, ' ').trim().slice(0, 140);
}
