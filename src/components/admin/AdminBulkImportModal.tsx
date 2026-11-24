import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Image as ImageIcon,
  Link2,
  Upload,
  X,
} from 'lucide-react';
import type { BulkImportExecutionReport } from '../../lib/bulkImport.ts';
import { runAdminBulkImport } from '../../lib/firestoreAdminActions.ts';

interface AdminBulkImportModalProps {
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function AdminBulkImportModal({
  onClose,
  onImported,
}: AdminBulkImportModalProps) {
  const [jsonText, setJsonText] = useState('');
  const [fileName, setFileName] = useState('');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [report, setReport] = useState<BulkImportExecutionReport | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setReport(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      setJsonText(text);
    } catch {
      setErrorMsg('Unable to read the selected JSON file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setReport(null);

    if (!jsonText.trim()) {
      setErrorMsg('Select a JSON batch file or paste JSON content before running the import.');
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setErrorMsg(
        `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse JSON.'}`,
      );
      return;
    }

    setRunning(true);
    try {
      const result = await runAdminBulkImport(parsed);
      setReport(result);
      await onImported();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Import Editorial JSON"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div className="bg-[#FBF9F5] border border-[#E3DDD3] max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#E3DDD3] pb-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#625D56]">
              Admin-Only Ingestion Pipeline
            </p>
            <h2 className="font-serif text-2xl font-medium text-[#1A1917] mt-1">
              Bulk Import Articles &amp; Resources JSON
            </h2>
            <p className="text-xs text-[#625D56] mt-1 leading-relaxed">
              Imported articles start strictly as <code className="font-mono">in_review</code> and resources as <code className="font-mono">draft</code>. Duplicate slugs are skipped, external HTTPS URLs are audited server-side, and Unsplash candidates are queued as <code className="font-mono">pending</code> without triggering downloads.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close bulk import modal"
            onClick={onClose}
            className="p-2 text-[#1A1917] hover:bg-[#F2EEE6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="border border-red-300 bg-red-50 p-4 text-xs text-red-900">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="border border-dashed border-[#D3CBBF] bg-[#FFFFFF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#1A1917] inline-flex items-center gap-1.5">
                <FileUp className="w-4 h-4 text-[#1B3B6F]" aria-hidden="true" />
                {fileName ? `Selected: ${fileName}` : 'Choose a .json batch file'}
              </p>
              <p className="text-[11px] text-[#625D56]">
                Expects an <code className="font-mono">articles</code> array and/or optional <code className="font-mono">resources</code> array.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#1B3B6F] bg-[#FBF9F5] text-[#1B3B6F] hover:bg-[#1B3B6F] hover:text-[#FBF9F5] cursor-pointer shrink-0 transition-colors">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload JSON File
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label htmlFor="bulk-json-input" className="block text-xs font-medium text-[#1A1917] mb-1">
              Batch JSON Payload
            </label>
            <textarea
              id="bulk-json-input"
              rows={8}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder='{"articles": [...], "resources": [...]}'
              className="w-full px-3.5 py-2.5 text-xs font-mono border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium border border-[#E3DDD3] bg-[#FFFFFF] text-[#1A1917]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold bg-[#1B3B6F] text-[#FBF9F5] hover:bg-[#132A52] disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {running ? 'Importing, Checking URLs & Fetching Candidates…' : 'Run Bulk Import'}
            </button>
          </div>
        </form>

        {report && (
          <div className="border-t border-[#E3DDD3] pt-6 space-y-5">
            <h3 className="font-serif text-xl font-medium text-[#1A1917]">
              Import Execution Report
            </h3>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-3">
                <p className="text-[11px] text-[#625D56]">Articles Imported (in_review)</p>
                <p className="font-mono text-xl font-medium text-[#1A1917]">
                  {report.createdArticles.length}
                </p>
              </div>
              <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-3">
                <p className="text-[11px] text-[#625D56]">Resources Imported (draft)</p>
                <p className="font-mono text-xl font-medium text-[#1A1917]">
                  {report.createdResources.length}
                </p>
              </div>
              <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-3">
                <p className="text-[11px] text-[#625D56]">URL Checks Passed</p>
                <p className="font-mono text-xl font-medium text-[#1A1917]">
                  {report.urlChecks.passedCount}/{report.urlChecks.totalChecked}
                </p>
              </div>
              <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-3">
                <p className="text-[11px] text-[#625D56]">Unsplash API Used / Left</p>
                <p className="font-mono text-xl font-medium text-[#1A1917]">
                  {report.imageAutoPick.requestsUsed} / {report.imageAutoPick.rateLimitRemaining ?? '—'}
                </p>
              </div>
            </div>

            {report.createdArticles.length > 0 && (
              <div className="border border-emerald-300 bg-emerald-50/60 p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-emerald-950 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Created Articles (Status: in_review)
                </p>
                <ul className="list-disc pl-5 space-y-1 text-emerald-900">
                  {report.createdArticles.map((a) => (
                    <li key={a.id}>
                      <strong>{a.title}</strong> (<code className="font-mono">/blog/{a.slug}</code>) ·{' '}
                      {a.affiliateIds.length} pending affiliate record(s) linked
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {report.skippedDuplicates.length > 0 && (
              <div className="border border-amber-300 bg-amber-50 p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-amber-950">
                  Skipped Duplicate Slugs ({report.skippedDuplicates.length})
                </p>
                <ul className="list-disc pl-5 space-y-1 text-amber-900">
                  {report.skippedDuplicates.map((d, idx) => (
                    <li key={`${d.slug}-${idx}`}>
                      [{d.itemType}] <code className="font-mono">{d.slug}</code> — {d.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {report.errors.length > 0 && (
              <div className="border border-red-300 bg-red-50 p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-red-950">
                  Validation Errors ({report.errors.length})
                </p>
                <ul className="list-disc pl-5 space-y-1 text-red-900">
                  {report.errors.map((err, idx) => (
                    <li key={idx}>
                      [{err.itemType}
                      {err.slug ? `:${err.slug}` : ''}] {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {report.unmappedFields.length > 0 && (
              <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-[#1A1917]">
                  Unmapped / Overridden Fields ({report.unmappedFields.length})
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[#625D56]">
                  {report.unmappedFields.map((u, idx) => (
                    <li key={idx}>
                      <code className="font-mono text-[#1A1917]">
                        {u.scope}.{u.field}
                      </code>{' '}
                      — {u.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#1A1917] inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#1B3B6F]" aria-hidden="true" />
                Server URL Audit: {report.urlChecks.passedCount} passed ·{' '}
                {report.urlChecks.failedUrls.length} non-200
              </p>
              {report.urlChecks.failedUrls.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1 font-mono text-[11px] text-amber-900">
                  {report.urlChecks.failedUrls.map((u, idx) => (
                    <li key={`${u.url}-${idx}`}>
                      [{u.slug}] {u.url} —{' '}
                      {u.status !== null ? `HTTP ${u.status}` : u.error || 'Failed'}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#625D56]">Every external HTTPS URL returned HTTP 200.</p>
              )}
            </div>

            <div className="border border-[#E3DDD3] bg-[#FFFFFF] p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#1A1917] inline-flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#1B3B6F]" aria-hidden="true" />
                Unsplash Auto-Pick (Pending Candidates Only)
              </p>
              {report.imageAutoPick.rateLimitReached && (
                <p className="text-amber-900 inline-flex items-center gap-1 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  Unsplash hourly rate limit reached during auto-pick.
                </p>
              )}
              {report.imageAutoPick.articles.map((item) => (
                <div
                  key={item.articleId}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3DDD3] pt-2 text-[11px]"
                >
                  <span className="font-mono text-[#1A1917]">{item.slug}</span>
                  <span className="text-[#625D56]">
                    Hero: {item.heroPending} pending · Supporting: {item.supportingPending} pending · Pinterest: {item.pinterestPending} pending
                    {item.error ? ` (${item.error})` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
