import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { OrderIssue } from '../shared/schemas.ts';

interface IssueBannerProps {
  issues: OrderIssue[];
  onResolveIssue?: (issueId: string) => void;
}

export function IssueBanner({ issues, onResolveIssue }: IssueBannerProps) {
  const unresolved = issues.filter((i) => !i.resolved);
  if (unresolved.length === 0) {
    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-brand/25 bg-brand-light/70 px-4 py-3 text-sm text-brand">
        <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="font-medium">No unresolved issues. Ready to confirm!</span>
      </div>
    );
  }

  const criticalCount = unresolved.filter((i) => i.severity === 'critical').length;

  return (
    <section
      aria-label="Order warnings and missing details"
      className={`rounded-2xl border p-4 space-y-3 ${
        criticalCount > 0
          ? 'border-red-300 bg-danger-bg/60'
          : 'border-warn-accent bg-warn-bg/80'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {criticalCount > 0 ? (
          <AlertCircle className="h-5 w-5 shrink-0 text-danger-text mt-0.5" aria-hidden="true" />
        ) : (
          <AlertTriangle className="h-5 w-5 shrink-0 text-warn-text mt-0.5" aria-hidden="true" />
        )}
        <div>
          <h2
            className={`text-sm font-bold ${
              criticalCount > 0 ? 'text-danger-text' : 'text-warn-text'
            }`}
          >
            {criticalCount > 0
              ? `${criticalCount} critical detail${criticalCount > 1 ? 's' : ''} must be resolved before confirming`
              : `${unresolved.length} optional detail${unresolved.length > 1 ? 's' : ''} to double-check`}
          </h2>
        </div>
      </div>

      <ul className="space-y-2">
        {unresolved.map((issue) => {
          const isCritical = issue.severity === 'critical';
          return (
            <li
              key={issue.id}
              className={`rounded-xl border bg-white/90 px-3.5 py-2.5 text-sm ${
                isCritical ? 'border-red-200' : 'border-amber-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                        isCritical
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {isCritical ? 'Required' : 'Check'}
                    </span>
                    <span className="font-medium text-stone-900">{issue.description}</span>
                  </div>
                  {issue.source_excerpt && (
                    <p className="text-xs text-stone-600 italic">
                      Customer wrote: &ldquo;{issue.source_excerpt}&rdquo;
                    </p>
                  )}
                </div>

                {issue.origin === 'ai' && onResolveIssue && (
                  <button
                    type="button"
                    onClick={() => onResolveIssue(issue.id)}
                    className="self-start sm:self-center shrink-0 min-h-[36px] rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    Mark resolved
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
