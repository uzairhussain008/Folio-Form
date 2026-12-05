import { toTrailingSlashUrlPath } from '../lib/router.ts';

interface EmptyEditorialStateProps {
  sectionLabel: string;
  heading: string;
  headingLevel?: 'h2' | 'h3';
  description: string;
  databaseStatus: 'connected' | 'not_provisioned' | 'error';
  showDatabaseNotice?: boolean;
  actionLabel?: string;
  actionHref?: string;
  onNavigate?: (path: string) => void;
}

export function EmptyEditorialState({
  sectionLabel,
  heading,
  headingLevel = 'h3',
  description,
  databaseStatus,
  showDatabaseNotice = false,
  actionLabel,
  actionHref,
  onNavigate,
}: EmptyEditorialStateProps) {
  const HeadingTag = headingLevel === 'h2' ? 'h2' : 'h3';
  const normalizedActionHref = actionHref ? toTrailingSlashUrlPath(actionHref) : undefined;

  return (
    <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-8 sm:p-10">
      <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-2">
        {sectionLabel}
      </p>
      <HeadingTag className="font-serif text-xl sm:text-2xl font-medium text-[#1A1917] mb-3">
        {heading}
      </HeadingTag>
      <p className="text-sm text-[#625D56] leading-relaxed max-w-2xl">
        {description}
      </p>
      {showDatabaseNotice && databaseStatus === 'not_provisioned' && (
        <p className="text-xs text-[#1B3B6F] font-medium mt-4">
          Database status: Content archive is awaiting setup. No placeholder articles are shown.
        </p>
      )}
      {actionLabel && normalizedActionHref && onNavigate && (
        <div className="mt-5">
          <a
            href={normalizedActionHref}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(normalizedActionHref);
            }}
            className="inline-flex items-center text-xs font-semibold text-[#1B3B6F] hover:underline underline-offset-4"
          >
            {actionLabel} →
          </a>
        </div>
      )}
    </div>
  );
}
