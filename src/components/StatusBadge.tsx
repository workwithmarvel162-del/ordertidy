import { STATUS_LABELS } from '../domain/formatters.ts';
import type { OrderStatus } from '../shared/schemas.ts';

const STATUS_STYLES: Record<OrderStatus, { pill: string; dot: string }> = {
  draft: {
    pill: 'bg-amber-50 text-amber-900 ring-amber-600/20',
    dot: 'bg-amber-500',
  },
  confirmed: {
    pill: 'bg-brand-light text-brand ring-brand/20',
    dot: 'bg-brand',
  },
  in_progress: {
    pill: 'bg-sky-50 text-sky-800 ring-sky-600/20',
    dot: 'bg-sky-500',
  },
  ready: {
    pill: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    dot: 'bg-emerald-500',
  },
  completed: {
    pill: 'bg-stone-100 text-stone-600 ring-stone-500/20',
    dot: 'bg-stone-400',
  },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const styles = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}
