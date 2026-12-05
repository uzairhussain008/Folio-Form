import type { ArticleRecord } from '../lib/contentTypes.ts';
import { normalizePublicImageAlt } from '../lib/editorial.ts';
import { toTrailingSlashUrlPath } from '../lib/router.ts';
import { EditorialPlate } from './EditorialPlate.tsx';

interface ArticleEntryCardProps {
  article: ArticleRecord;
  variant?: 'lead' | 'standard' | 'compact';
  headingLevel?: 'h2' | 'h3';
  indexNumber?: number;
  onNavigate: (path: string) => void;
}

export function ArticleEntryCard({
  article,
  variant = 'standard',
  headingLevel = 'h3',
  indexNumber,
  onNavigate,
}: ArticleEntryCardProps) {
  const href = toTrailingSlashUrlPath(`/blog/${article.slug}`);
  const formattedDate = article.publishedAt
    ? new Date(article.publishedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Draft';

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(href);
  };

  const CardHeading = headingLevel === 'h2' ? 'h2' : 'h3';
  const resolvedAlt = article.coverImageAlt
    ? normalizePublicImageAlt(article.coverImageAlt)
    : article.title;

  if (variant === 'compact') {
    return (
      <article className="py-5 border-b border-[#E3DDD3] flex items-baseline gap-5 group">
        {typeof indexNumber === 'number' && (
          <span className="font-mono text-xs text-[#625D56] tabular-nums shrink-0">
            {String(indexNumber).padStart(2, '0')}.
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#625D56] mb-1.5">
            <span className="uppercase tracking-wider font-medium text-[#1B3B6F]">
              {article.categorySlug.replace(/-/g, ' ')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formattedDate}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readingTimeMinutes} min read</span>
          </div>
          <CardHeading className="font-serif text-lg sm:text-xl font-medium text-[#1A1917] group-hover:text-[#1B3B6F] transition-colors">
            <a href={href} onClick={handleClick}>
              {article.title}
            </a>
          </CardHeading>
        </div>
      </article>
    );
  }

  if (variant === 'lead') {
    return (
      <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-10">
        <div className="lg:col-span-7">
          <EditorialPlate
            src={article.coverImageUrl}
            alt={resolvedAlt}
            aspectClass="aspect-[16/10] lg:h-full"
            aspectRatio="16:9"
            width={article.coverImageWidth}
            height={article.coverImageHeight}
            creditName={article.coverImageCreditName}
            creditUrl={article.coverImageCreditUrl}
            unsplashUrl={article.coverImageUnsplashUrl}
          />
        </div>
        <div className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#625D56] mb-4">
              <span className="uppercase tracking-widest font-semibold text-[#1B3B6F]">
                Featured Essay
              </span>
              <span aria-hidden="true">·</span>
              <span>{article.categorySlug.replace(/-/g, ' ')}</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium text-[#1A1917] leading-tight mb-4">
              <a
                href={href}
                onClick={handleClick}
                className="hover:text-[#1B3B6F] transition-colors"
              >
                {article.title}
              </a>
            </h2>
            {article.subtitle && (
              <p className="text-base text-[#1A1917]/80 font-serif italic mb-3">
                {article.subtitle}
              </p>
            )}
            <p className="text-sm text-[#625D56] leading-relaxed">{article.excerpt}</p>
          </div>
          <div className="pt-6 mt-6 border-t border-[#E3DDD3] flex items-center justify-between gap-4 text-xs text-[#625D56]">
            <span>
              By {article.authorName} · {formattedDate} · {article.readingTimeMinutes} min read
            </span>
            <a
              href={href}
              onClick={handleClick}
              className="font-semibold text-[#1B3B6F] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Read Essay →
            </a>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col">
      <EditorialPlate
        src={article.coverImageUrl}
        alt={resolvedAlt}
        aspectClass="aspect-[4/3]"
        aspectRatio="4:3"
        width={article.coverImageWidth}
        height={article.coverImageHeight}
        creditName={article.coverImageCreditName}
        creditUrl={article.coverImageCreditUrl}
        unsplashUrl={article.coverImageUnsplashUrl}
        href={href}
        onNavigate={onNavigate}
        wrapperClassName="mb-4"
      />
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#625D56] mb-2">
        <span className="uppercase tracking-wider font-medium text-[#1B3B6F]">
          {article.categorySlug.replace(/-/g, ' ')}
        </span>
        <span aria-hidden="true">·</span>
        <span>{formattedDate}</span>
        <span aria-hidden="true">·</span>
        <span>{article.readingTimeMinutes} min read</span>
      </div>
      <CardHeading className="font-serif text-xl font-medium text-[#1A1917] leading-snug mb-2 group-hover:text-[#1B3B6F] transition-colors">
        <a href={href} onClick={handleClick}>
          {article.title}
        </a>
      </CardHeading>
      <p className="text-sm text-[#625D56] leading-relaxed line-clamp-3">{article.excerpt}</p>
    </article>
  );
}
