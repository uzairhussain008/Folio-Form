interface EmptyEditorialStateProps {
  sectionLabel: string;
  heading: string;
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
  description,
  databaseStatus,
  showDatabaseNotice = false,
  actionLabel,
  actionHref,
  onNavigate,
}: EmptyEditorialStateProps) {
  return (
    <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-8 sm:p-10">
      <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-2">
        {sectionLabel}
      </p>
      <h3 className="font-serif text-xl sm:text-2xl font-medium text-[#1A1917] mb-3">
        {heading}
      </h3>
      <p className="text-sm text-[#625D56] leading-relaxed max-w-2xl">
        {description}
      </p>
      {showDatabaseNotice && databaseStatus === 'not_provisioned' && (
        <p className="text-xs text-[#1B3B6F] font-medium mt-4">
          Database status: Cloud Firestore is awaiting Terms of Service confirmation and provisioning. No placeholder articles are shown.
        </p>
      )}
      {actionLabel && actionHref && onNavigate && (
        <div className="mt-5">
          <a
            href={actionHref}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(actionHref);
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
