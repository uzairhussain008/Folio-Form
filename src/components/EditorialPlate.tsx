import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getLocalWebpPlateInfo, normalizePublicImageAlt } from '../lib/editorial.ts';
import { toTrailingSlashUrlPath } from '../lib/router.ts';
import {
  addUnsplashUtmParams,
  buildUnsplashImageUrl,
  buildUnsplashSrcSet,
  isUnsplashImageUrl,
} from '../lib/unsplash.ts';

interface EditorialPlateProps {
  src: string;
  alt: string;
  caption?: string;
  aspectClass?: string;
  imgClassName?: string;
  priority?: boolean;
  width?: number;
  height?: number;
  aspectRatio?: '16:9' | '2:3' | '4:3';
  creditName?: string;
  creditUrl?: string;
  unsplashUrl?: string;
  href?: string;
  onNavigate?: (path: string) => void;
  wrapperClassName?: string;
}

export function EditorialPlate({
  src,
  alt,
  caption,
  aspectClass = 'aspect-[4/3]',
  imgClassName = 'w-full h-full object-cover',
  priority = false,
  width,
  height,
  aspectRatio,
  creditName,
  creditUrl,
  unsplashUrl,
  href,
  onNavigate,
  wrapperClassName,
}: EditorialPlateProps) {
  const [failed, setFailed] = useState(false);

  const isUnsplash = isUnsplashImageUrl(src);
  const localWebp = !isUnsplash ? getLocalWebpPlateInfo(src) : undefined;
  const resolvedSrc = isUnsplash
    ? buildUnsplashImageUrl(src, {
        width: priority ? 1400 : 900,
        aspectRatio,
        quality: 80,
      })
    : src;
  const resolvedSrcSet = isUnsplash
    ? buildUnsplashSrcSet(src, {
        widths: aspectRatio === '2:3' ? [400, 720, 1000] : [480, 800, 1200, 1600],
        aspectRatio,
        quality: 80,
      })
    : localWebp?.srcSet;
  const resolvedSizes = isUnsplash
    ? '(max-width: 768px) 100vw, 1200px'
    : localWebp
      ? priority && aspectClass.includes('lg:h-full')
        ? '(max-width: 1024px) 100vw, 50vw'
        : '(max-width: 768px) 100vw, 600px'
      : undefined;

  const fallbackWidth =
    width && width > 0
      ? width
      : localWebp?.width || (aspectRatio === '2:3' ? 800 : 1200);
  const fallbackHeight =
    height && height > 0
      ? height
      : localWebp?.height ||
        (aspectRatio === '2:3' ? 1200 : aspectRatio === '16:9' ? 675 : 900);

  const resolvedAlt = normalizePublicImageAlt(alt);
  const resolvedHref =
    href && href.startsWith('/') && !href.startsWith('//')
      ? toTrailingSlashUrlPath(href)
      : href;

  const handleImageClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!resolvedHref) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (onNavigate) {
      e.preventDefault();
      onNavigate(resolvedHref);
    }
  };

  const imageFrame = (
    <div
      className={`relative overflow-hidden bg-[#F2EEE6] border border-[#E3DDD3] ${aspectClass}`}
    >
      {!failed && src ? (
        <img
          src={resolvedSrc}
          srcSet={resolvedSrcSet}
          sizes={resolvedSizes}
          alt={resolvedAlt}
          width={fallbackWidth}
          height={fallbackHeight}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          onError={() => setFailed(true)}
          className={imgClassName}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F2EEE6] to-[#E8E2D6] text-[#625D56]">
          <ImageOff className="w-6 h-6 mb-2 opacity-60" aria-hidden="true" />
          <span className="text-xs font-medium tracking-wide">{resolvedAlt}</span>
        </div>
      )}
    </div>
  );

  return (
    <figure className={wrapperClassName ? `m-0 ${wrapperClassName}` : 'm-0'}>
      {resolvedHref ? (
        <a href={resolvedHref} onClick={handleImageClick} className="block">
          {imageFrame}
        </a>
      ) : (
        imageFrame
      )}
      {(caption || creditName) && (
        <figcaption className="mt-2.5 text-xs text-[#625D56] leading-relaxed space-y-1">
          {caption && <span className="block font-serif italic">{caption}</span>}
          {creditName && (
            <span className="block text-[11px] text-[#625D56]/90">
              Photo by{' '}
              <a
                href={addUnsplashUtmParams(creditUrl || 'https://unsplash.com')}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-[#E3DDD3] hover:text-[#1A1917]"
              >
                {creditName}
              </a>{' '}
              on{' '}
              <a
                href={addUnsplashUtmParams(unsplashUrl || 'https://unsplash.com')}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-[#E3DDD3] hover:text-[#1A1917]"
              >
                Unsplash
              </a>
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
