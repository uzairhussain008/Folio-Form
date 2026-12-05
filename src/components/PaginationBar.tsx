import { toTrailingSlashUrlPath } from '../lib/router.ts';

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  basePath: string;
  paginationMode?: 'query' | 'path';
  onNavigate: (path: string) => void;
}

export function PaginationBar({
  currentPage,
  totalItems,
  pageSize,
  basePath,
  paginationMode = 'query',
  onNavigate,
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;

  const safeCurrent = Math.min(Math.max(1, currentPage), totalPages);
  const normalizedBase = toTrailingSlashUrlPath(basePath);

  const buildPageHref = (pageNum: number): string => {
    if (pageNum <= 1) return normalizedBase;
    return paginationMode === 'path'
      ? toTrailingSlashUrlPath(`${normalizedBase}page/${pageNum}`)
      : `${normalizedBase}?page=${pageNum}`;
  };

  const handlePageLink = (e: React.MouseEvent<HTMLAnchorElement>, pageNum: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(buildPageHref(pageNum));
  };

  const pageNumbers: number[] = [];
  for (let i = 1; i <= totalPages; i += 1) {
    if (
      i === 1 ||
      i === totalPages ||
      (i >= safeCurrent - 1 && i <= safeCurrent + 1)
    ) {
      pageNumbers.push(i);
    }
  }

  return (
    <nav
      aria-label="Pagination"
      className="mt-12 pt-8 border-t border-[#E3DDD3] flex flex-wrap items-center justify-between gap-4 text-xs"
    >
      <p className="text-[#625D56] tabular-nums">
        Page {safeCurrent} of {totalPages} ({totalItems} published entries)
      </p>

      <div className="flex items-center gap-1.5">
        {safeCurrent > 1 ? (
          <a
            href={buildPageHref(safeCurrent - 1)}
            onClick={(e) => handlePageLink(e, safeCurrent - 1)}
            rel="prev"
            className="px-3.5 py-2 border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917] transition-colors"
          >
            Previous
          </a>
        ) : (
          <span className="px-3.5 py-2 border border-[#E3DDD3]/60 text-[#625D56]/50">
            Previous
          </span>
        )}

        {pageNumbers.map((num, idx) => {
          const prevNum = pageNumbers[idx - 1];
          const showEllipsis = idx > 0 && prevNum && num - prevNum > 1;
          return (
            <span key={num} className="inline-flex items-center gap-1.5">
              {showEllipsis && (
                <span aria-hidden="true" className="px-1.5 text-[#625D56]">
                  …
                </span>
              )}
              <a
                href={buildPageHref(num)}
                onClick={(e) => handlePageLink(e, num)}
                aria-current={num === safeCurrent ? 'page' : undefined}
                className={`px-3 py-2 border tabular-nums transition-colors ${
                  num === safeCurrent
                    ? 'border-[#1B3B6F] bg-[#1B3B6F] text-[#FBF9F5] font-semibold'
                    : 'border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917]'
                }`}
              >
                {num}
              </a>
            </span>
          );
        })}

        {safeCurrent < totalPages ? (
          <a
            href={buildPageHref(safeCurrent + 1)}
            onClick={(e) => handlePageLink(e, safeCurrent + 1)}
            rel="next"
            className="px-3.5 py-2 border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917] hover:border-[#1A1917] transition-colors"
          >
            Next
          </a>
        ) : (
          <span className="px-3.5 py-2 border border-[#E3DDD3]/60 text-[#625D56]/50">
            Next
          </span>
        )}
      </div>
    </nav>
  );
}
