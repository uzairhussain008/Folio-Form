import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Link2 } from 'lucide-react';
import type {
  ArticleRecord,
  CategoryRecord,
  ResourceRecord,
} from '../../lib/contentTypes.ts';
import { auditContentHealth } from '../../lib/internalLinks.ts';

interface AdminContentHealthProps {
  articles: ArticleRecord[];
  resources: ResourceRecord[];
  categories: CategoryRecord[];
  onOpenArticle: (articleId: string) => void;
}

export function AdminContentHealth({
  articles,
  resources,
  categories,
  onOpenArticle,
}: AdminContentHealthProps) {
  const report = useMemo(
    () => auditContentHealth(articles, resources, categories),
    [articles, resources, categories],
  );

  return (
    <div className="space-y-8">
      <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-[#625D56] mb-1">
            Internal Linking, SEO &amp; Pinterest Audit
          </p>
          <h1 className="font-serif text-2xl font-medium text-[#1A1917]">
            Content Health &amp; Crawl Integrity
          </h1>
          <p className="text-sm text-[#625D56] mt-1">
            Real-time diagnostic across Firestore articles, resources, and categories detecting orphaned essays, broken internal links, missing metadata, alt text, and 2:3 Pinterest readiness.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E3DDD3] border-t border-[#E3DDD3] pt-5">
          {[
            { label: 'Total Articles', value: report.summary.totalArticles },
            { label: 'Broken Internal Links', value: report.summary.brokenLinksCount },
            { label: 'Orphan Published Articles', value: report.summary.orphanPublishedCount },
            {
              label: 'Pinterest 2:3 Ready',
              value: `${report.summary.pinterestReadyCount}/${report.summary.totalArticles}`,
            },
          ].map((stat, idx) => (
            <div key={stat.label} className={`py-2 ${idx > 0 ? 'sm:pl-5' : ''} pr-3`}>
              <p className="text-xs text-[#625D56] mb-1">{stat.label}</p>
              <p className="font-mono text-2xl font-medium text-[#1A1917] tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Broken Internal Links */}
      <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between gap-4 border-b border-[#E3DDD3] pb-4">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#1B3B6F]" aria-hidden="true" />
            <h2 className="font-serif text-xl font-medium text-[#1A1917]">
              Broken or Unpublished Internal Links ({report.brokenInternalLinks.length})
            </h2>
          </div>
        </div>

        {report.brokenInternalLinks.length === 0 ? (
          <p className="text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            Zero broken internal links detected across article bodies, related articles, or resource references.
          </p>
        ) : (
          <div className="divide-y divide-[#E3DDD3]">
            {report.brokenInternalLinks.map((issue, idx) => (
              <div
                key={`${issue.articleId}-${issue.href}-${idx}`}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <p className="font-medium text-[#1A1917]">
                    {issue.articleTitle}{' '}
                    <span className="font-mono text-[#625D56]">({issue.source})</span>
                  </p>
                  <p className="text-red-800">
                    Link <code className="font-mono">{issue.href}</code> — {issue.reason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenArticle(issue.articleId)}
                  className="inline-flex items-center gap-1 font-semibold text-[#1B3B6F] hover:underline shrink-0 self-start sm:self-center"
                >
                  Fix in Editor
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Orphaned Published Articles */}
      <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-xl font-medium text-[#1A1917] border-b border-[#E3DDD3] pb-4">
          Orphaned Published Articles ({report.orphanArticles.length})
        </h2>
        {report.orphanArticles.length === 0 ? (
          <p className="text-xs text-[#625D56]">
            {report.summary.publishedArticles === 0
              ? 'No published articles yet. Publish reviewed drafts to check inbound cross-links.'
              : 'All published articles receive inbound links or homepage curation.'}
          </p>
        ) : (
          <div className="divide-y divide-[#E3DDD3]">
            {report.orphanArticles.map((art) => (
              <div
                key={art.id}
                className="py-3 flex items-center justify-between gap-4 text-xs"
              >
                <div>
                  <p className="font-medium text-[#1A1917]">{art.title}</p>
                  <p className="text-[#625D56] font-mono">
                    /blog/{art.slug} · 0 inbound links from sibling articles or resources
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenArticle(art.id)}
                  className="font-semibold text-[#1B3B6F] hover:underline shrink-0"
                >
                  Open Editor
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Per-Article Readiness Audit Matrix */}
      <section className="border border-[#E3DDD3] bg-[#FFFFFF] p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-xl font-medium text-[#1A1917] border-b border-[#E3DDD3] pb-4">
          Per-Article SEO, AEO, Media &amp; Pinterest Audit
        </h2>

        {report.articleAudits.length === 0 ? (
          <p className="text-sm text-[#625D56]">
            No articles found in Firestore yet. Seed launch drafts or create a new article to inspect content health.
          </p>
        ) : (
          <div className="divide-y divide-[#E3DDD3]">
            {report.articleAudits.map((audit) => (
              <div key={audit.articleId} className="py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-lg font-medium text-[#1A1917]">
                      {audit.title}
                    </h3>
                    <p className="text-xs font-mono text-[#625D56]">
                      {audit.status} · /{audit.categorySlug} · inbound: {audit.inboundLinksCount} · outbound:{' '}
                      {audit.outboundLinksCount} · Pinterest:{' '}
                      {audit.pinterestReady ? 'Ready (2:3)' : 'Incomplete'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenArticle(audit.articleId)}
                    className="px-3 py-1.5 text-xs font-semibold border border-[#E3DDD3] bg-[#FBF9F5] text-[#1B3B6F] hover:border-[#1B3B6F]"
                  >
                    Inspect &amp; Edit
                  </button>
                </div>

                {audit.issues.length === 0 && audit.warnings.length === 0 ? (
                  <p className="text-xs text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    All SEO, AEO, internal link, alt text, and Pinterest checks pass.
                  </p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {audit.issues.map((iss, i) => (
                      <li key={`i-${i}`} className="text-red-800 flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{iss}</span>
                      </li>
                    ))}
                    {audit.warnings.map((warn, i) => (
                      <li key={`w-${i}`} className="text-[#625D56] pl-5">
                        • {warn}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
